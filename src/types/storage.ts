export type FileFormat = 'PDF' | 'DOCX' | 'XLSX' | 'JPG';

export type StorageEngine = 'backend-object-storage' | 'firebase-storage';

export type NavRoute = 'dashboard' | 'buckets' | 'file-manager' | 'search' | 'settings';

export type ActivityAction =
  | 'file_uploaded'
  | 'file_deleted'
  | 'folder_created'
  | 'folder_renamed'
  | 'folder_deleted'
  | 'bucket_created'
  | 'bucket_renamed'
  | 'bucket_deleted'
  | 'workspace_initialized';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: 'admin' | 'member';
  storageQuotaBytes: number;
  preferredStorageEngine: StorageEngine;
  workspaceInitialized: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Bucket {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  folderCount: number;
  fileCount: number;
  storageUsedBytes: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Folder {
  id: string;
  name: string;
  bucketId: string;
  bucketName: string;
  parentFolderId: string;
  ownerId: string;
  fileCount: number;
  storageUsedBytes: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface StoredFile {
  id: string;
  name: string;
  format: FileFormat;
  mimeType: string;
  sizeBytes: number;
  bucketId: string;
  bucketName: string;
  folderId: string;
  folderName: string;
  storageKey: string;
  storageProvider: StorageEngine;
  downloadUrl: string;
  ownerId: string;
  uploadedByEmail: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Activity {
  id: string;
  action: ActivityAction;
  targetName: string;
  details: string;
  bucketName: string;
  folderName: string;
  ownerId: string;
  actorEmail: string;
  createdAt: Date;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

export interface InitialBucketSeed {
  name: string;
  description: string;
  folders: string[];
}

export const INITIAL_BUCKETS_SPEC: InitialBucketSeed[] = [
  {
    name: 'bucket-akademik',
    description: 'Academic student document storage.',
    folders: ['Data_Mahasiswa', 'Data_Nilai', 'Kartu_Rencana_Studi', 'Transkrip_Nilai'],
  },
  {
    name: 'bucket-dosen',
    description: 'Lecturer document storage.',
    folders: ['Data_Dosen', 'RPS', 'Materi_Pengajaran'],
  },
  {
    name: 'bucket-materi',
    description: 'Course materials storage.',
    folders: ['Materi_Kuliah', 'Modul_Pembelajaran', 'Presentasi'],
  },
  {
    name: 'bucket-administrasi',
    description: 'Administrative document storage.',
    folders: ['Surat_Menyurat', 'Dokumen_Administrasi', 'Laporan'],
  },
  {
    name: 'bucket-arsip',
    description: 'Academic archive storage.',
    folders: ['Arsip_Akademik', 'Arsip_Semester', 'Arsip_Lulusan'],
  },
];

export const DEFAULT_STORAGE_QUOTA_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB
