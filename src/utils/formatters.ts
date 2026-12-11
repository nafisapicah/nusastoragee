import type {FileFormat} from '../types/storage';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  return `${value >= 100 || exponent === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[exponent]}`;
}

export function formatDate(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).format(date);
}

export function formatDateTime(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeTime(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return 'Just now';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return formatDate(date);
}

export const MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export function validateUploadFile(
  file: File
): {valid: true; format: FileFormat} | {valid: false; error: string} {
  const nameLower = file.name.toLowerCase();
  let format: FileFormat | null = null;

  if (nameLower.endsWith('.pdf')) format = 'PDF';
  else if (nameLower.endsWith('.docx')) format = 'DOCX';
  else if (nameLower.endsWith('.xlsx')) format = 'XLSX';
  else if (nameLower.endsWith('.jpg') || nameLower.endsWith('.jpeg')) format = 'JPG';

  if (!format) {
    return {
      valid: false,
      error: `"${file.name}" has an unsupported format. Allowed formats: PDF, DOCX, XLSX, JPG.`,
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: `"${file.name}" is empty (0 bytes).`,
    };
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return {
      valid: false,
      error: `"${file.name}" exceeds the 25 MB per-file limit.`,
    };
  }
  return {valid: true, format};
}

export function validateBucketName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 3 || trimmed.length > 64) {
    return 'Bucket name must be between 3 and 64 characters.';
  }
  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(trimmed)) {
    return 'Use lowercase letters, numbers, and hyphens only (must start and end with a letter or number).';
  }
  return null;
}

export function validateFolderName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 100) {
    return 'Folder name must be between 1 and 100 characters.';
  }
  if (!/^[a-zA-Z0-9_\- ]+$/.test(trimmed)) {
    return 'Folder name can only contain letters, numbers, spaces, underscores, and hyphens.';
  }
  return null;
}
