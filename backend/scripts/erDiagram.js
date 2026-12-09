'use strict';
// Builds docs/ER_DIAGRAM.md (a Mermaid diagram that GitHub draws) from the REAL database schema,
// so the picture cannot disagree with schema.sql.   npm run docs:er
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { Client } = require('pg');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const TYPE = { 'character varying': 'varchar', 'timestamp with time zone': 'timestamptz', 'time without time zone': 'time', integer: 'int', 'double precision': 'float' };
const clean = (t) => (TYPE[t] || t).replace(/\s+/g, '_');

async function main() {
  const db = new Client({ connectionString: process.env.DATABASE_URL, options: '-c timezone=Asia/Kolkata' });
  await db.connect();
  const cols = (await db.query(`
    SELECT table_name, column_name, data_type, udt_name, is_nullable
    FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`)).rows;
  const keys = (await db.query(`
    SELECT tc.table_name, kcu.column_name, tc.constraint_type
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
    WHERE tc.table_schema = 'public' AND tc.constraint_type IN ('PRIMARY KEY', 'UNIQUE', 'FOREIGN KEY')`)).rows;
  const fks = (await db.query(`
    SELECT c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent,
           (SELECT array_agg(a.attname::text) FROM pg_attribute a WHERE a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)) AS cols,
           (SELECT bool_or(NOT a.attnotnull) FROM pg_attribute a WHERE a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)) AS optional,
           -- one-to-one when some plain UNIQUE index uses only columns of this foreign key
           EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = c.conrelid AND i.indisunique AND i.indpred IS NULL
                   AND i.indkey::int2[] <@ c.conkey) AS one_to_one
    FROM pg_constraint c WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace`)).rows;
  await db.end();

  const tables = [...new Set(cols.map((c) => c.table_name))];
  const marks = (t, col) => {
    const m = new Set(keys.filter((k) => k.table_name === t && k.column_name === col).map((k) => ({ 'PRIMARY KEY': 'PK', 'FOREIGN KEY': 'FK', UNIQUE: 'UK' }[k.constraint_type])));
    return [...m].join(', ');
  };
  const entity = (t) => `  ${t} {\n${cols.filter((c) => c.table_name === t).map((c) => {
    const type = clean(c.data_type === 'USER-DEFINED' ? c.udt_name : c.data_type);
    const mk = marks(t, c.column_name);
    return `    ${type} ${c.column_name}${mk ? ` ${mk}` : ''}`;
  }).join('\n')}\n  }`;
  // left side: does a child need a parent (||) or may the link be empty (|o)?  right side: many (o{) or at most one (o|)
  const rel = (f) => `  ${f.parent} ${f.optional ? '|o' : '||'}--${f.one_to_one ? 'o|' : 'o{'} ${f.child} : "${f.cols.join('+')}"`;

  const md = `# MediCare database: ER diagram

Generated from the live schema by \`npm run docs:er\` (backend/). GitHub draws the diagram below.
PK = primary key, FK = foreign key, UK = unique.

\`\`\`mermaid
erDiagram
${tables.map(entity).join('\n')}
${fks.map(rel).join('\n')}
\`\`\`

## Reading the diagram

* \`users\` is the one login table. A user with role DOCTOR has exactly one row in \`doctors\`, a PATIENT one row in \`patients\` (1 to 1).
* \`appointments\` links a patient to a doctor for a date and a slot. The partial unique index
  \`ux_appointments_doctor_slot (doctor_id, appointment_date, slot_time) WHERE status <> 'CANCELLED'\` is what makes double-booking impossible at database level.
  A second index (\`ux_appointments_patient_slot\`) stops one patient holding two active appointments at the same time.
* A \`prescriptions\` row belongs to exactly one appointment (unique \`appointment_id\`) and its doctor and patient must match that appointment (composite foreign key).
* \`orders\` and \`order_items\` keep the **price paid** (\`unit_price\`), so later price changes do not rewrite history. \`medicines.stock\` has a CHECK (stock >= 0).
* \`lab_bookings\` can record which doctor ordered the test; \`reviews\` allows one review per completed appointment.
* \`symptom_map\` maps a symptom word to a specialization so "fever" finds a General Physician.
`;
  fs.writeFileSync(path.join(__dirname, '..', '..', 'docs', 'ER_DIAGRAM.md'), md);
  console.log(`Wrote docs/ER_DIAGRAM.md (${tables.length} tables, ${fks.length} relationships)`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
