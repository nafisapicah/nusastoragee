import {deleteObject, getDownloadURL, ref, uploadBytesResumable} from 'firebase/storage';
import {auth, storage} from '../lib/firebase';
import type {FileFormat, StorageEngine} from '../types/storage';
import {buildBrowserAcademicBlob} from '../utils/browserDocumentBuilder';

export interface UploadedObjectResult {
  storageKey: string;
  downloadUrl: string;
  format: FileFormat;
  mimeType: string;
  sizeBytes: number;
  storageProvider: StorageEngine;
}

async function getIdTokenOrThrow(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to access cloud storage.');
  }
  return user.getIdToken();
}

export async function uploadObjectToCloud(params: {
  file: File;
  bucketId: string;
  folderId: string;
  format: FileFormat;
  engine: StorageEngine;
  onProgress: (percent: number) => void;
}): Promise<UploadedObjectResult> {
  const {file, bucketId, folderId, format, engine, onProgress} = params;
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required before uploading files.');
  }

  if (engine === 'firebase-storage') {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageKey = `users/${user.uid}/${bucketId}/${folderId}/${Date.now()}_${safeName}`;
    const storageRef = ref(storage, storageKey);
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type || undefined,
    });

    return new Promise<UploadedObjectResult>((resolve, reject) => {
      task.on(
        'state_changed',
        (snapshot) => {
          const pct = snapshot.totalBytes
            ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
            : 0;
          onProgress(pct);
        },
        (err) => {
          reject(
            new Error(
              `Firebase Cloud Storage upload failed (${err.code || 'unknown'}): ${err.message}. Ensure Firebase Storage is enabled in Firebase Console with storage.rules deployed, or switch to Backend Object Storage in Settings.`
            )
          );
        },
        async () => {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          resolve({
            storageKey,
            downloadUrl,
            format,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
            storageProvider: 'firebase-storage',
          });
        }
      );
    });
  }

  // Default: Authenticated Express Backend Object Storage with real XHR progress
  const token = await getIdTokenOrThrow();
  const formData = new FormData();
  formData.append('bucketId', bucketId);
  formData.append('folderId', folderId);
  formData.append('file', file);

  return new Promise<UploadedObjectResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/storage/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText || '{}') as {
          error?: string;
          storageKey?: string;
          format?: FileFormat;
          mimeType?: string;
          sizeBytes?: number;
          storageProvider?: StorageEngine;
        };
        if (xhr.status >= 200 && xhr.status < 300 && body.storageKey) {
          onProgress(100);
          resolve({
            storageKey: body.storageKey,
            downloadUrl: `/api/storage/download?key=${encodeURIComponent(body.storageKey)}`,
            format: body.format || format,
            mimeType: body.mimeType || file.type || 'application/octet-stream',
            sizeBytes: body.sizeBytes || file.size,
            storageProvider: 'backend-object-storage',
          });
        } else {
          reject(new Error(body.error || `Upload failed with status ${xhr.status}`));
        }
      } catch {
        reject(new Error(`Unexpected server response (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading file to object storage.'));
    };

    xhr.send(formData);
  });
}

export async function downloadObjectFromCloud(params: {
  storageKey: string;
  storageProvider: StorageEngine;
  downloadUrl: string;
  fileName: string;
}): Promise<void> {
  const {storageKey, storageProvider, downloadUrl, fileName} = params;

  if (storageProvider === 'firebase-storage') {
    const response = await fetch(downloadUrl);
    if (!response.ok) {
      throw new Error('Failed to download document from Firebase Cloud Storage.');
    }
    const blob = await response.blob();
    triggerBrowserDownload(blob, fileName);
    return;
  }

  const token = await getIdTokenOrThrow();
  const url = `/api/storage/download?key=${encodeURIComponent(storageKey)}&name=${encodeURIComponent(fileName)}`;
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const contentType = response.headers.get('content-type') || '';
  if ((response.status === 404 || contentType.includes('text/html')) && !storageKey.startsWith('users/')) {
    const fallbackBlob = await buildBrowserAcademicBlob(fileName);
    triggerBrowserDownload(fallbackBlob, fileName);
    return;
  }

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as {error?: string};
    throw new Error(errBody.error || `Failed to download "${fileName}" (HTTP ${response.status}).`);
  }

  const blob = await response.blob();
  triggerBrowserDownload(blob, fileName);
}

export async function fetchObjectPreviewBlob(params: {
  storageKey: string;
  storageProvider: StorageEngine;
  downloadUrl: string;
  fileName: string;
}): Promise<{blobUrl: string; mimeType: string; sizeBytes: number; revoke: () => void}> {
  const {storageKey, storageProvider, downloadUrl, fileName} = params;

  let response: Response;
  if (storageProvider === 'firebase-storage') {
    response = await fetch(downloadUrl);
  } else {
    const token = await getIdTokenOrThrow();
    const url = `/api/storage/download?key=${encodeURIComponent(storageKey)}&name=${encodeURIComponent(fileName)}&inline=1`;
    response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  }

  const contentType = response.headers.get('content-type') || '';
  if (
    storageProvider !== 'firebase-storage' &&
    (response.status === 404 || contentType.includes('text/html')) &&
    !storageKey.startsWith('users/')
  ) {
    const fallbackBlob = await buildBrowserAcademicBlob(fileName);
    const blobUrl = URL.createObjectURL(fallbackBlob);
    return {
      blobUrl,
      mimeType: fallbackBlob.type || 'application/octet-stream',
      sizeBytes: fallbackBlob.size,
      revoke: () => URL.revokeObjectURL(blobUrl),
    };
  }

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as {error?: string};
    throw new Error(errBody.error || `Failed to load preview for "${fileName}" (HTTP ${response.status}).`);
  }

  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  return {
    blobUrl,
    mimeType: blob.type || 'application/octet-stream',
    sizeBytes: blob.size,
    revoke: () => URL.revokeObjectURL(blobUrl),
  };
}


function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export async function deleteObjectFromCloud(params: {
  storageKey: string;
  storageProvider: StorageEngine;
}): Promise<void> {
  const {storageKey, storageProvider} = params;

  if (storageProvider === 'firebase-storage') {
    const storageRef = ref(storage, storageKey);
    await deleteObject(storageRef);
    return;
  }

  const token = await getIdTokenOrThrow();
  const response = await fetch(`/api/storage/object?key=${encodeURIComponent(storageKey)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as {error?: string};
    throw new Error(errBody.error || 'Failed to delete file from object storage.');
  }
}

export async function fetchBackendStorageStats(): Promise<{
  objectCount: number;
  totalBytes: number;
} | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const token = await user.getIdToken();
  const res = await fetch('/api/storage/stats', {
    headers: {Authorization: `Bearer ${token}`},
  });
  if (!res.ok) return null;
  return (await res.json()) as {objectCount: number; totalBytes: number};
}

export async function checkBackendHealth(): Promise<{
  ok: boolean;
  firebaseProjectId: string | null;
  firestoreDatabaseId: string | null;
  storageBucket: string | null;
  objectStorageReady: boolean;
} | null> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export interface SeededBackendFile {
  bucketId: string;
  bucketName: string;
  folderId: string;
  folderName: string;
  fileName: string;
  format: FileFormat;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  storageProvider: StorageEngine;
  downloadUrl: string;
}

export async function seedAcademicFilesOnBackend(
  buckets: Array<{id: string; name: string}>,
  folders: Array<{id: string; name: string; bucketId: string}>,
  emptyFolderIds: string[] = []
): Promise<SeededBackendFile[]> {
  const token = await getIdTokenOrThrow();
  const res = await fetch('/api/storage/seed-academic', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({buckets, folders, emptyFolderIds}),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {error?: string};
    throw new Error(body.error || 'Failed to seed initial academic documents.');
  }
  const data = (await res.json()) as {files?: SeededBackendFile[]};
  return Array.isArray(data.files) ? data.files : [];
}
