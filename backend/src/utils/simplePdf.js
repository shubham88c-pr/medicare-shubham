'use strict';
// A tiny one-page PDF writer, enough for the simulated lab report. No library needed.
// Only the standard Helvetica fonts are used, which cover Latin-1 text; anything else becomes "?".
const A4 = { w: 595, h: 842 };

const esc = (s) => String(s).replace(/[^\x20-\x7e]/g, '?').replace(/([\\()])/g, '\\$1');

/**
 * lines: [{ text, size?, bold?, gap? }]. Each line is placed below the previous one.
 * Returns a Buffer holding a valid PDF 1.4 document.
 */
function buildPdf(lines) {
  let y = A4.h - 70;
  const ops = [];
  for (const line of lines) {
    const size = line.size || 12;
    y -= (line.gap ?? 0) + size * 1.5;
    ops.push(`BT /${line.bold ? 'F2' : 'F1'} ${size} Tf 60 ${y.toFixed(1)} Td (${esc(line.text)}) Tj ET`);
  }
  const content = ops.join('\n');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>`,
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];

  let out = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefAt = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

module.exports = { buildPdf };
