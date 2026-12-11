import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export interface SeedFileSpec {
  bucketName: string;
  folderName: string;
  fileName: string;
  format: 'PDF' | 'DOCX' | 'XLSX' | 'JPG';
  mimeType: string;
  title: string;
  subtitle: string;
}

export const ACADEMIC_SEED_FILES: SeedFileSpec[] = [
  // bucket-akademik (8 files across all 4 folders)
  {
    bucketName: 'bucket-akademik',
    folderName: 'Data_Mahasiswa',
    fileName: 'Daftar_Mahasiswa_Aktif_2026.xlsx',
    format: 'XLSX',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    title: 'Daftar Mahasiswa Aktif Teknik Informatika 2026',
    subtitle: 'Rekap data mahasiswa aktif program studi S1 Teknik Informatika.',
  },
  {
    bucketName: 'bucket-akademik',
    folderName: 'Data_Mahasiswa',
    fileName: 'Rekap_Registrasi_NIM_2026.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Rekapitulasi Registrasi NIM Semester Genap 2026',
    subtitle: 'Verifikasi status registrasi akademik dan biodata mahasiswa.',
  },
  {
    bucketName: 'bucket-akademik',
    folderName: 'Data_Nilai',
    fileName: 'Rekap_Nilai_Cloud_Computing_2026.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Rekap Nilai Mata Kuliah Komputasi Awan 2026',
    subtitle: 'Evaluasi nilai tugas, UTS, dan proyek akhir UAS NusaStorage.',
  },
  {
    bucketName: 'bucket-akademik',
    folderName: 'Data_Nilai',
    fileName: 'Statistik_IPK_Semester_7.xlsx',
    format: 'XLSX',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    title: 'Statistik Indeks Prestasi Kumulatif Semester VII',
    subtitle: 'Distribusi nilai mutu dan rata-rata IPK kelas Komputasi Awan.',
  },
  {
    bucketName: 'bucket-akademik',
    folderName: 'Kartu_Rencana_Studi',
    fileName: 'KRS_Semester_7_Cloud_Computing.docx',
    format: 'DOCX',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    title: 'Kartu Rencana Studi Semester VII',
    subtitle: 'Dokumen KRS resmi mahasiswa semester akhir tahun akademik 2026.',
  },
  {
    bucketName: 'bucket-akademik',
    folderName: 'Kartu_Rencana_Studi',
    fileName: 'Jadwal_Kuliah_Terverifikasi.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Jadwal Kuliah & Praktikum Cloud Computing',
    subtitle: 'Jadwal perkuliahan terverifikasi oleh dosen pembimbing akademik.',
  },
  {
    bucketName: 'bucket-akademik',
    folderName: 'Transkrip_Nilai',
    fileName: 'Transkrip_Akademik_Terverifikasi.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Transkrip Nilai Akademik Sementara',
    subtitle: 'Rekam capaian indeks prestasi kumulatif terverifikasi.',
  },
  {
    bucketName: 'bucket-akademik',
    folderName: 'Transkrip_Nilai',
    fileName: 'Ringkasan_SKS_Lulus.xlsx',
    format: 'XLSX',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    title: 'Ringkasan Perolehan SKS Kelulusan',
    subtitle: 'Rekapitulasi SKS wajib, pilihan, dan tugas akhir.',
  },

  // bucket-dosen (6 files across all 3 folders)
  {
    bucketName: 'bucket-dosen',
    folderName: 'Data_Dosen',
    fileName: 'Profil_Dosen_Pengampu_TI.docx',
    format: 'DOCX',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    title: 'Direktori Dosen Pengampu Cloud Computing',
    subtitle: 'Daftar NIDN, bidang riset, dan jadwal bimbingan akademik.',
  },
  {
    bucketName: 'bucket-dosen',
    folderName: 'Data_Dosen',
    fileName: 'Jadwal_Konsultasi_Dosen_2026.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Jadwal Konsultasi & Bimbingan Proyek UAS',
    subtitle: 'Jam konsultasi mingguan dosen pengampu mata kuliah Komputasi Awan.',
  },
  {
    bucketName: 'bucket-dosen',
    folderName: 'RPS',
    fileName: 'RPS_Komputasi_Awan_2026.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Rencana Pembelajaran Semester — Komputasi Awan',
    subtitle: 'Silabus 14 pertemuan arsitektur cloud, object storage, dan deployment.',
  },
  {
    bucketName: 'bucket-dosen',
    folderName: 'RPS',
    fileName: 'Silabus_Mingguan_Cloud_Computing.docx',
    format: 'DOCX',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    title: 'Silabus Rinci & Capaian Pembelajaran Lulusan',
    subtitle: 'Pemetaan topik mingguan cloud architecture dan keamanan SaaS.',
  },
  {
    bucketName: 'bucket-dosen',
    folderName: 'Materi_Pengajaran',
    fileName: 'Panduan_Praktikum_Cloud_Storage.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Panduan Praktikum Manajemen Bucket & Cloud Storage',
    subtitle: 'Modul praktikum implementasi Firestore, Firebase Auth, dan Object Storage.',
  },
  {
    bucketName: 'bucket-dosen',
    folderName: 'Materi_Pengajaran',
    fileName: 'Rubrik_Penilaian_Proyek_UAS.xlsx',
    format: 'XLSX',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    title: 'Rubrik Penilaian Proyek Cloud Storage UAS',
    subtitle: 'Komponen penilaian arsitektur cloud, keamanan akses, dan UI/UX.',
  },

  // bucket-materi (6 files across all 3 folders)
  {
    bucketName: 'bucket-materi',
    folderName: 'Materi_Kuliah',
    fileName: 'Modul_01_Arsitektur_Cloud_Computing.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Modul 01: Arsitektur Cloud Computing & SaaS',
    subtitle: 'Konsep IaaS, PaaS, SaaS, skalabilitas horizontal, dan multi-tenancy.',
  },
  {
    bucketName: 'bucket-materi',
    folderName: 'Materi_Kuliah',
    fileName: 'Ringkasan_Virtualisasi_Container.docx',
    format: 'DOCX',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    title: 'Ringkasan Virtualisasi, Docker & Cloud Run',
    subtitle: 'Catatan kuliah orkestrasi container dan deployment serverless.',
  },
  {
    bucketName: 'bucket-materi',
    folderName: 'Modul_Pembelajaran',
    fileName: 'Latihan_Object_Storage_Bucket.xlsx',
    format: 'XLSX',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    title: 'Lembar Kerja Analisis Kapasitas Object Storage',
    subtitle: 'Perhitungan estimasi throughput, kuota bucket, dan replikasi objek.',
  },
  {
    bucketName: 'bucket-materi',
    folderName: 'Modul_Pembelajaran',
    fileName: 'Studi_Kasus_Firestore_Auth.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Studi Kasus Keamanan Firestore & Authentication',
    subtitle: 'Desain security rules berbasis kepemilikan dan peran pengguna.',
  },
  {
    bucketName: 'bucket-materi',
    folderName: 'Presentasi',
    fileName: 'Diagram_Arsitektur_NusaStorage.jpg',
    format: 'JPG',
    mimeType: 'image/jpeg',
    title: 'Visualisasi 3D Arsitektur NusaStorage',
    subtitle: 'Diagram infrastruktur cloud object storage untuk presentasi UAS.',
  },
  {
    bucketName: 'bucket-materi',
    folderName: 'Presentasi',
    fileName: 'Slide_Presentasi_UAS_NusaStorage.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Deck Presentasi Proyek Cloud Computing NusaStorage',
    subtitle: 'Ringkasan arsitektur full-stack, fitur bucket, dan demo cloud deployment.',
  },

  // bucket-administrasi (6 files across all 3 folders)
  {
    bucketName: 'bucket-administrasi',
    folderName: 'Surat_Menyurat',
    fileName: 'Surat_Tugas_Proyek_UAS_2026.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Surat Tugas Pengembangan Sistem Cloud NusaStorage',
    subtitle: 'Dokumen administrasi penugasan proyek ujian akhir semester.',
  },
  {
    bucketName: 'bucket-administrasi',
    folderName: 'Surat_Menyurat',
    fileName: 'Memo_Koordinasi_Lab_Komputer.docx',
    format: 'DOCX',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    title: 'Memo Koordinasi Penggunaan Lab Cloud Computing',
    subtitle: 'Surat pemberitahuan jadwal pengujian sistem cloud semester genap.',
  },
  {
    bucketName: 'bucket-administrasi',
    folderName: 'Dokumen_Administrasi',
    fileName: 'Formulir_Pendaftaran_Sidang_UAS.docx',
    format: 'DOCX',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    title: 'Formulir Verifikasi Ujian Akhir Semester',
    subtitle: 'Checklist kelengkapan komponen bucket, folder, upload, search, dan deploy.',
  },
  {
    bucketName: 'bucket-administrasi',
    folderName: 'Dokumen_Administrasi',
    fileName: 'Kartu_Peserta_Ujian_Cloud.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Kartu Peserta Evaluasi Proyek Cloud Computing',
    subtitle: 'Dokumen verifikasi peserta ujian akhir semester berbasis aplikasi.',
  },
  {
    bucketName: 'bucket-administrasi',
    folderName: 'Laporan',
    fileName: 'Laporan_Penggunaan_Storage_Kampus.xlsx',
    format: 'XLSX',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    title: 'Laporan Audit Kapasitas Cloud Storage Akademik',
    subtitle: 'Rekapitulasi distribusi storage antar bucket akademik dan administrasi.',
  },
  {
    bucketName: 'bucket-administrasi',
    folderName: 'Laporan',
    fileName: 'Laporan_Keamanan_Firebase_Rules.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Laporan Audit Keamanan Cloud Firestore & Storage',
    subtitle: 'Dokumentasi verifikasi token JWT, path confinement, dan access control.',
  },

  // bucket-arsip (6 files across all 3 folders)
  {
    bucketName: 'bucket-arsip',
    folderName: 'Arsip_Akademik',
    fileName: 'Arsip_Kurikulum_Teknik_Informatika.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Arsip Kurikulum Nasional Teknik Informatika',
    subtitle: 'Dokumen arsip struktur mata kuliah wajib dan peminatan cloud.',
  },
  {
    bucketName: 'bucket-arsip',
    folderName: 'Arsip_Akademik',
    fileName: 'Arsip_Pedoman_Akademik_2025.docx',
    format: 'DOCX',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    title: 'Pedoman Penyelenggaraan Akademik Tahun 2025',
    subtitle: 'Arsip peraturan akademik dan standar dokumentasi digital.',
  },
  {
    bucketName: 'bucket-arsip',
    folderName: 'Arsip_Semester',
    fileName: 'Rekap_Kelulusan_Semester_2025.xlsx',
    format: 'XLSX',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    title: 'Arsip Data Kelulusan Tahun Akademik 2025',
    subtitle: 'Statistik kelulusan dan distribusi predikat akademik.',
  },
  {
    bucketName: 'bucket-arsip',
    folderName: 'Arsip_Semester',
    fileName: 'Berita_Acara_Yudisium_2025.pdf',
    format: 'PDF',
    mimeType: 'application/pdf',
    title: 'Berita Acara Yudisium Semester Ganjil 2025',
    subtitle: 'Dokumen arsip penetapan kelulusan mahasiswa tingkat akhir.',
  },
  {
    bucketName: 'bucket-arsip',
    folderName: 'Arsip_Lulusan',
    fileName: 'Arsip_Visual_Sertifikat_Lab_Cloud.jpg',
    format: 'JPG',
    mimeType: 'image/jpeg',
    title: 'Arsip Visual Dokumentasi Laboratorium Cloud',
    subtitle: 'Dokumentasi arsip fasilitas cloud computing akademik.',
  },
  {
    bucketName: 'bucket-arsip',
    folderName: 'Arsip_Lulusan',
    fileName: 'Daftar_Alumni_Cloud_Engineering.xlsx',
    format: 'XLSX',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    title: 'Direktori Arsip Alumni Peminatan Cloud',
    subtitle: 'Rekap data lulusan dan bidang kerja rekayasa cloud.',
  },
];

export function createFallbackSeedForFolder(bucketName: string, folderName: string): SeedFileSpec {
  const safeBase = folderName.replace(/[^a-zA-Z0-9_-]/g, '_');
  return {
    bucketName,
    folderName,
    fileName: `Dokumen_${safeBase}_2026.pdf`,
    format: 'PDF',
    mimeType: 'application/pdf',
    title: `Dokumen Akademik: ${folderName.replace(/_/g, ' ')}`,
    subtitle: `Dokumen arsip resmi pada bucket ${bucketName} folder ${folderName}.`,
  };
}

function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export function buildValidPdfBuffer(spec: SeedFileSpec): Buffer {
  const streamLines = [
    'BT',
    '/F1 18 Tf',
    '54 740 Td',
    `(${escapePdfText('NusaStorage - Academic Cloud Document')}) Tj`,
    '/F1 13 Tf',
    '0 -32 Td',
    `(${escapePdfText(spec.title)}) Tj`,
    '/F1 10 Tf',
    '0 -22 Td',
    `(${escapePdfText(spec.subtitle)}) Tj`,
    '0 -26 Td',
    `(${escapePdfText(`Bucket: ${spec.bucketName}   |   Folder: ${spec.folderName}`)}) Tj`,
    '0 -18 Td',
    `(${escapePdfText(`File Name: ${spec.fileName}`)}) Tj`,
    '0 -18 Td',
    `(${escapePdfText('Status: Stored & Verified in NusaStorage Object Vault (2026)')}) Tj`,
    'ET',
  ].join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamLines, 'utf-8')} >>\nstream\n${streamLines}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf-8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf-8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf-8');
}

function buildZipStore(entries: {name: string; content: Buffer}[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf-8');
    const dataBuf = entry.content;
    const crc = zlib.crc32(dataBuf) >>> 0;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8); // store method
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildValidDocxBuffer(spec: SeedFileSpec): Buffer {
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

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>${escapeXml(spec.title)}</w:t></w:r></w:p>
    <w:p><w:r><w:t>${escapeXml(spec.subtitle)}</w:t></w:r></w:p>
    <w:p><w:r><w:t>${escapeXml(`Bucket: ${spec.bucketName} | Folder: ${spec.folderName}`)}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Generated by NusaStorage Cloud Computing Workspace (2026)</w:t></w:r></w:p>
  </w:body>
</w:document>`;

  return buildZipStore([
    {name: '[Content_Types].xml', content: Buffer.from(contentTypes, 'utf-8')},
    {name: '_rels/.rels', content: Buffer.from(rels, 'utf-8')},
    {name: 'word/document.xml', content: Buffer.from(documentXml, 'utf-8')},
  ]);
}

export function buildValidXlsxBuffer(spec: SeedFileSpec): Buffer {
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

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="NusaStorage" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>${escapeXml(spec.title)}</t></is></c></row>
    <row r="2"><c r="A2" t="inlineStr"><is><t>Bucket</t></is></c><c r="B2" t="inlineStr"><is><t>${escapeXml(spec.bucketName)}</t></is></c></row>
    <row r="3"><c r="A3" t="inlineStr"><is><t>Folder</t></is></c><c r="B3" t="inlineStr"><is><t>${escapeXml(spec.folderName)}</t></is></c></row>
    <row r="4"><c r="A4" t="inlineStr"><is><t>Description</t></is></c><c r="B4" t="inlineStr"><is><t>${escapeXml(spec.subtitle)}</t></is></c></row>
  </sheetData>
</worksheet>`;

  return buildZipStore([
    {name: '[Content_Types].xml', content: Buffer.from(contentTypes, 'utf-8')},
    {name: '_rels/.rels', content: Buffer.from(rels, 'utf-8')},
    {name: 'xl/_rels/workbook.xml.rels', content: Buffer.from(workbookRels, 'utf-8')},
    {name: 'xl/workbook.xml', content: Buffer.from(workbookXml, 'utf-8')},
    {name: 'xl/worksheets/sheet1.xml', content: Buffer.from(sheetXml, 'utf-8')},
  ]);
}

export function buildValidJpgBuffer(): Buffer {
  // Reuse our studio-rendered JPEG asset so downloaded JPGs are rich high-res images
  const assetPath = path.resolve(
    process.cwd(),
    'src/assets/images/hero_cloud_storage_1796910873717.jpg'
  );
  if (fs.existsSync(assetPath)) {
    return fs.readFileSync(assetPath);
  }
  // Minimal valid 1x1 JPEG fallback if asset is absent
  return Buffer.from(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
    'base64'
  );
}

export function generateBinaryForSeed(spec: SeedFileSpec): Buffer {
  switch (spec.format) {
    case 'PDF':
      return buildValidPdfBuffer(spec);
    case 'DOCX':
      return buildValidDocxBuffer(spec);
    case 'XLSX':
      return buildValidXlsxBuffer(spec);
    case 'JPG':
      return buildValidJpgBuffer();
  }
}

export function createSeedStorageKey(
  uid: string,
  bucketId: string,
  folderId: string,
  fileName: string
): string {
  const unique = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  return `${uid}/${bucketId}/${folderId}/${unique}_${fileName}`;
}
