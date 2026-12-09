'use strict';
// Builds docs/API.md and docs/MediCare.postman_collection.json from docs/api-spec.js.
//   npm run docs:api
const fs = require('fs');
const path = require('path');
const { sections } = require('../../docs/api-spec');

const docsDir = path.join(__dirname, '..', '..', 'docs');
const ROLE_LABEL = { PATIENT: 'Patient', DOCTOR: 'Doctor', PHARMACIST: 'Pharmacist', ADMIN: 'Admin' };
const ALL_ROLES = Object.keys(ROLE_LABEL);

const rolesOf = (e) => (e.roles === 'PUBLIC' ? [] : e.roles === 'ANY' ? ALL_ROLES : e.roles);
const rolesText = (e) => (e.roles === 'PUBLIC' ? 'Public (no token)' : e.roles === 'ANY' ? 'Any signed-in user' : e.roles.map((r) => ROLE_LABEL[r]).join(', '));
const json = (v) => JSON.stringify(v, null, 2);

function endpointMd(e) {
  const out = [`### \`${e.method} ${e.path}\``, '', `**Who:** ${rolesText(e)}`, '', e.summary, ''];
  if (e.notes) out.push(e.notes, '');
  if (e.query) {
    out.push('**Query parameters**', '', '| Name | Example |', '|---|---|');
    for (const [k, v] of Object.entries(e.query)) out.push(`| \`${k}\` | \`${v}\` |`);
    out.push('');
  }
  if (e.body) out.push('**Request body**', '', '```json', json(e.body), '```', '');
  out.push(`**Success:** ${e.response}`);
  if (e.errors) out.push('', `**Errors:** ${e.errors}`);
  out.push('');
  return out.join('\n');
}

function buildMarkdown() {
  const all = sections.flatMap((s) => s.endpoints);
  const matrix = [
    '| Endpoint | Public | Patient | Doctor | Pharmacist | Admin |', '|---|:-:|:-:|:-:|:-:|:-:|',
    ...all.map((e) => `| \`${e.method} ${e.path}\` | ${e.roles === 'PUBLIC' ? '✓' : ''} | ${ALL_ROLES.map((r) => (rolesOf(e).includes(r) ? '✓' : '')).join(' | ')} |`),
  ];
  return `# MediCare API reference

Base URL: \`http://localhost:5000/api/v1\` · ${all.length} endpoints · JSON unless stated.

> Generated from [\`api-spec.js\`](./api-spec.js) by \`npm run docs:api\`. The test suite (\`backend/tests/docs.test.js\`)
> checks this list against the real routes and checks the role rules below against the running API, so it cannot drift.
> A ready-to-import Postman collection is in [\`MediCare.postman_collection.json\`](./MediCare.postman_collection.json).

## Conventions

**Authentication.** \`POST /auth/login\` returns a JWT. Send it as \`Authorization: Bearer <token>\` on every protected call.
There is no logout endpoint: tokens are stateless and expire (\`JWT_EXPIRES_IN\`), so "logout" is the client discarding the token.
A user who is deactivated is rejected on their very next request.

**Status codes.** \`200\` ok · \`201\` created · \`204\` no content · \`400\` validation or business rule · \`401\` missing/invalid/expired token ·
\`403\` signed in but role not allowed · \`404\` not found (also used for other people's records, so nothing leaks) · \`409\` conflict (slot taken, duplicate, wrong state) · \`429\` too many login attempts · \`500\` unexpected.

**Errors** always have the same shape:

\`\`\`json
{
  "message": "Only 3 left in stock for Cetirizine 10mg",
  "status": 400,
  "timestamp": "2026-12-08T09:30:00.000Z",
  "errors": [{ "field": "items.0.quantity", "message": "Only 3 left in stock for Cetirizine 10mg" }]
}
\`\`\`

\`errors\` (field-level detail) is present for validation and stock problems.

**Pagination.** List endpoints take \`page\` (from 1) and \`limit\` and return \`{ data: [...], pagination: { page, limit, total, totalPages } }\`.

**Dates and times.** Dates are \`YYYY-MM-DD\`, times are \`HH:MM\` (24 hour) in the clinic's timezone (\`GET /meta\`). Money is in rupees.

**Search** is case-insensitive and partial; \`%\` and \`_\` typed by a user are treated as plain characters.

## Who can call what

${matrix.join('\n')}

${sections.map((s) => `## ${s.name}\n\n${s.endpoints.map(endpointMd).join('\n')}`).join('\n')}`;
}

function buildPostman() {
  const toRequest = (e) => {
    const pathParts = e.path.split('/').filter(Boolean);
    const variables = pathParts.filter((p) => p.startsWith(':')).map((p) => ({ key: p.slice(1), value: p === ':type' ? 'patients' : '1' }));
    const required = new Set(e.path.endsWith('/slots') ? ['date'] : e.path === '/admin/search' ? ['q'] : []);
    const request = {
      method: e.method,
      header: e.body ? [{ key: 'Content-Type', value: 'application/json' }] : [],
      url: {
        raw: `{{baseUrl}}${e.path}`,
        host: ['{{baseUrl}}'],
        path: pathParts,
        query: Object.entries(e.query || {}).map(([key, value]) => ({ key, value: String(value), disabled: !required.has(key) })),
        variable: variables,
      },
      description: `${e.summary}\n\nWho: ${rolesText(e)}`,
    };
    if (e.body) request.body = { mode: 'raw', raw: json(e.body), options: { raw: { language: 'json' } } };
    if (e.roles === 'PUBLIC') request.auth = { type: 'noauth' };
    return { name: `${e.method} ${e.path}`, request };
  };

  const loginAs = (label, email, password, role) => ({
    name: `Login as ${label}`,
    event: [{
      listen: 'test',
      script: { type: 'text/javascript', exec: ["pm.test('signed in', () => pm.response.to.have.status(200));", "pm.collectionVariables.set('token', pm.response.json().token);"] },
    }],
    request: {
      method: 'POST', auth: { type: 'noauth' }, header: [{ key: 'Content-Type', value: 'application/json' }],
      url: { raw: '{{baseUrl}}/auth/login', host: ['{{baseUrl}}'], path: ['auth', 'login'] },
      body: { mode: 'raw', raw: json({ email, password, role }), options: { raw: { language: 'json' } } },
      description: 'Run this first. It stores the token in the collection variable {{token}} used by every other request.',
    },
  });

  return {
    info: {
      name: 'MediCare API',
      description: 'Run one of the "Login as ..." requests first; it saves the JWT in {{token}}. Change {{baseUrl}} if your backend runs elsewhere.',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{token}}', type: 'string' }] },
    variable: [{ key: 'baseUrl', value: 'http://localhost:5000/api/v1' }, { key: 'token', value: '' }],
    item: [
      {
        name: '0. Sign in (pick a role)',
        item: [
          loginAs('Patient (Priya)', 'priya@medicare.in', 'patient123', 'PATIENT'),
          loginAs('Doctor (Dr. Rao)', 'dr.rao@medicare.in', 'doctor123', 'DOCTOR'),
          loginAs('Pharmacist', 'pharma@medicare.in', 'pharma123', 'PHARMACIST'),
          loginAs('Admin', 'admin@medicare.in', 'admin123', 'ADMIN'),
        ],
      },
      ...sections.map((s) => ({ name: s.name, item: s.endpoints.map(toRequest) })),
    ],
  };
}

fs.writeFileSync(path.join(docsDir, 'API.md'), `${buildMarkdown().trim()}\n`);
fs.writeFileSync(path.join(docsDir, 'MediCare.postman_collection.json'), `${JSON.stringify(buildPostman(), null, 2)}\n`);
console.log(`Wrote docs/API.md and docs/MediCare.postman_collection.json (${sections.flatMap((s) => s.endpoints).length} endpoints)`);
