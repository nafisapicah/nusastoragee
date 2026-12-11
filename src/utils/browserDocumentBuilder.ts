import type {FileFormat} from '../types/storage';

function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inferFormatFromName(fileName: string): FileFormat {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.docx')) return 'DOCX';
  if (lower.endsWith('.xlsx')) return 'XLSX';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'JPG';
  return 'PDF';
}

function crc32Bytes(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildBrowserZip(entries: {name: string; content: Uint8Array}[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = encoder.encode(entry.name);
    const dataBuf = entry.content;
    const crc = crc32Bytes(dataBuf);

    const localHeader = new Uint8Array(30);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBuf.length, true);
    lv.setUint32(22, dataBuf.length, true);
    lv.setUint16(26, nameBuf.length, true);
    lv.setUint16(28, 0, true);

    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = new Uint8Array(46);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBuf.length, true);
    cv.setUint32(24, dataBuf.length, true);
    cv.setUint16(28, nameBuf.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const allParts = [...localParts, ...centralParts, eocd];
  const totalLen = allParts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of allParts) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

function buildPdfBlob(fileName: string): Blob {
  const encoder = new TextEncoder();
  const displayTitle = fileName.replace(/\.[^.]+$/, '').replace(/_/g, ' ');
  const streamLines = [
    'BT',
    '/F1 18 Tf',
    '54 740 Td',
    `(${escapePdfText('NusaStorage - Academic Cloud Document')}) Tj`,
    '/F1 13 Tf',
    '0 -32 Td',
    `(${escapePdfText(displayTitle)}) Tj`,
    '/F1 10 Tf',
    '0 -22 Td',
    `(${escapePdfText(`File Name: ${fileName}`)}) Tj`,
    '0 -18 Td',
    `(${escapePdfText('Status: Verified Academic Cloud Archive (2026)')}) Tj`,
    'ET',
  ].join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${encoder.encode(streamLines).length} >>\nstream\n${streamLines}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(encoder.encode(pdf).length);
    pdf += obj;
  }
  const xrefPos = encoder.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return new Blob([pdf], {type: 'application/pdf'});
}

function buildDocxBlob(fileName: string): Blob {
  const encoder = new TextEncoder();
  const title = fileName.replace(/\.[^.]+$/, '').replace(/_/g, ' ');
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>${escapeXml(title)}</w:t></w:r></w:p>
    <w:p><w:r><w:t>${escapeXml(`Document: ${fileName}`)}</w:t></w:r></w:p>
    <w:p><w:r><w:t>NusaStorage Academic Cloud Archive (2026)</w:t></w:r></w:p>
  </w:body>
</w:document>`;

  const bytes = buildBrowserZip([
    {name: '[Content_Types].xml', content: encoder.encode(contentTypes)},
    {name: '_rels/.rels', content: encoder.encode(rels)},
    {name: 'word/document.xml', content: encoder.encode(docXml)},
  ]);
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

function buildXlsxBlob(fileName: string): Blob {
  const encoder = new TextEncoder();
  const title = fileName.replace(/\.[^.]+$/, '').replace(/_/g, ' ');
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;
  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`;
  const wbXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="NusaStorage" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;
  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>${escapeXml(title)}</t></is></c></row>
    <row r="2"><c r="A2" t="inlineStr"><is><t>File</t></is></c><c r="B2" t="inlineStr"><is><t>${escapeXml(fileName)}</t></is></c></row>
    <row r="3"><c r="A3" t="inlineStr"><is><t>Source</t></is></c><c r="B3" t="inlineStr"><is><t>NusaStorage Cloud Vault (2026)</t></is></c></row>
  </sheetData>
</worksheet>`;

  const bytes = buildBrowserZip([
    {name: '[Content_Types].xml', content: encoder.encode(contentTypes)},
    {name: '_rels/.rels', content: encoder.encode(rels)},
    {name: 'xl/_rels/workbook.xml.rels', content: encoder.encode(wbRels)},
    {name: 'xl/workbook.xml', content: encoder.encode(wbXml)},
    {name: 'xl/worksheets/sheet1.xml', content: encoder.encode(sheetXml)},
  ]);
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

async function buildJpgBlob(fileName: string): Promise<Blob> {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 960, 540);
      grad.addColorStop(0, '#EFF6FF');
      grad.addColorStop(0.5, '#F5F3FF');
      grad.addColorStop(1, '#ECFDF5');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 960, 540);

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(60, 60, 840, 420);
      ctx.strokeStyle = '#BFDBFE';
      ctx.lineWidth = 3;
      ctx.strokeRect(60, 60, 840, 420);

      ctx.fillStyle = '#2563EB';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('NusaStorage · Academic Cloud Archive', 100, 125);

      ctx.fillStyle = '#172554';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(fileName.replace(/\.[^.]+$/, '').replace(/_/g, ' ').slice(0, 46), 100, 195);

      ctx.fillStyle = '#64748B';
      ctx.font = '18px monospace';
      ctx.fillText(`Object: ${fileName}`, 100, 250);
      ctx.fillText('Verified Visual Document Preview (2026)', 100, 290);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.92)
      );
      if (blob) return blob;
    }
  }
  const binaryStr = atob(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='
  );
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return new Blob([bytes], {type: 'image/jpeg'});
}

export async function buildBrowserAcademicBlob(fileName: string): Promise<Blob> {
  const format = inferFormatFromName(fileName);
  switch (format) {
    case 'PDF':
      return buildPdfBlob(fileName);
    case 'DOCX':
      return buildDocxBlob(fileName);
    case 'XLSX':
      return buildXlsxBlob(fileName);
    case 'JPG':
      return buildJpgBlob(fileName);
  }
}
