type Cell = string | number;
const xmlHeader = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const encoder = new TextEncoder();
const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
const officeRelationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const escapeXml = (value: string) => Array.from(value, (char) => (
  char < ' ' && char !== '\n' && char !== '\r' && char !== '\t' ? '' : char
)).join('')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function crc32(bytes: Uint8Array) {
  let sum = 0xffffffff;
  for (const byte of bytes) {
    sum ^= byte;
    for (let bit = 0; bit < 8; bit++) sum = (sum >>> 1) ^ ((sum & 1) ? 0xedb88320 : 0);
  }
  return (sum ^ 0xffffffff) >>> 0;
}

// XLSX is an Open XML ZIP archive. Stored entries keep these small reports dependency-free.
function zip(files: Record<string, string>) {
  const parts: ArrayBuffer[] = [];
  const directory: ArrayBuffer[] = [];
  let offset = 0;
  for (const [path, xml] of Object.entries(files)) {
    const name = encoder.encode(path);
    const bytes = encoder.encode(xmlHeader + xml);
    const checksum = crc32(bytes);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(12, 33, true);
    local.setUint32(14, checksum, true);
    local.setUint32(18, bytes.length, true);
    local.setUint32(22, bytes.length, true);
    local.setUint16(26, name.length, true);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(14, 33, true);
    entry.setUint32(16, checksum, true);
    entry.setUint32(20, bytes.length, true);
    entry.setUint32(24, bytes.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    parts.push(local.buffer, name.buffer, bytes.buffer);
    directory.push(entry.buffer, name.buffer);
    offset += local.byteLength + name.length + bytes.length;
  }
  const footer = new DataView(new ArrayBuffer(22));
  footer.setUint32(0, 0x06054b50, true);
  footer.setUint16(8, directory.length / 2, true);
  footer.setUint16(10, directory.length / 2, true);
  footer.setUint32(12, directory.reduce((sum, part) => sum + part.byteLength, 0), true);
  footer.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, footer.buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function downloadExcel(filename: string, rows: Cell[][], sheetName = 'Finance') {
  const columnCount = Math.max(1, ...rows.map((row) => row.length));
  let lastColumn = '';
  for (let n = columnCount; n > 0; n = Math.floor((n - 1) / 26)) lastColumn = String.fromCharCode(65 + (n - 1) % 26) + lastColumn;
  const name = escapeXml(sheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Records').replace(/"/g, '&quot;');
  const sheet = rows.map((row) => '<row>' + row.map((cell) =>
    typeof cell === 'number' && Number.isFinite(cell)
      ? `<c><v>${cell}</v></c>`
      : `<c t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(cell))}</t></is></c>`,
  ).join('') + '</row>').join('');
  const file = zip({
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': `<Relationships xmlns="${relationships}"><Relationship Id="rId1" Type="${officeRelationships}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${spreadsheet}" xmlns:r="${officeRelationships}"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${relationships}"><Relationship Id="rId1" Type="${officeRelationships}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${spreadsheet}"><cols><col min="1" max="${columnCount}" width="24" customWidth="1"/></cols><sheetData>${sheet}</sheetData><autoFilter ref="A1:${lastColumn}${Math.max(1, rows.length)}"/></worksheet>`,
  });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename + '.xlsx';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
