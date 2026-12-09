'use strict';
// Minimal CSV writer for the admin export.
// Cells that start with = + - @ would be run as formulas by Excel ("CSV injection"),
// so those get a leading apostrophe. Numbers are written as they are.
function cell(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** columns: [{ header, value: (row) => any }] */
function toCsv(columns, rows) {
  const lines = [columns.map((c) => cell(c.header)).join(',')];
  for (const row of rows) lines.push(columns.map((c) => cell(c.value(row))).join(','));
  return `\ufeff${lines.join('\r\n')}\r\n`; // BOM so Excel reads UTF-8 (₹, Indian names) correctly
}

module.exports = { toCsv };
