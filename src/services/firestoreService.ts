import type {User} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {OperationType, db, handleFirestoreError} from '../lib/firebase';
import {
  DEFAULT_STORAGE_QUOTA_BYTES,
  INITIAL_BUCKETS_SPEC,
  type Activity,
  type ActivityAction,
  type Bucket,
  type FileFormat,
  type Folder,
  type StorageEngine,
  type StoredFile,
  type UserProfile,
} from '../types/storage';
import {deleteObjectFromCloud, seedAcademicFilesOnBackend} from './storageService';

const ADMIN_EMAIL = 'nafisarahayu5@gmail.com';

function toDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return new Date();
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const isVerifiedAdminEmail =
    (user.email || '').toLowerCase() === ADMIN_EMAIL && user.emailVerified;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      let resolvedRole: 'admin' | 'member' = data.role === 'admin' ? 'admin' : 'member';
      if (isVerifiedAdminEmail && resolvedRole !== 'admin') {
        await updateDoc(userRef, {
          role: 'admin',
          updatedAt: serverTimestamp(),
        });
        resolvedRole = 'admin';
      }
      return {
        uid: data.uid,
        email: data.email,
        displayName: data.displayName,
        photoURL: data.photoURL || '',
        role: resolvedRole,
        storageQuotaBytes: Number(data.storageQuotaBytes) || DEFAULT_STORAGE_QUOTA_BYTES,
        preferredStorageEngine:
          data.preferredStorageEngine === 'firebase-storage'
            ? 'firebase-storage'
            : 'backend-object-storage',
        workspaceInitialized: Boolean(data.workspaceInitialized),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    }

    const newProfile = {
      uid: user.uid,
      email: user.email || '',
      displayName:
        user.displayName ||
        user.email?.split('@')[0] ||
        (isVerifiedAdminEmail ? 'Administrator' : 'Pengguna'),
      photoURL: user.photoURL || '',
      role: isVerifiedAdminEmail ? 'admin' : 'member',
      storageQuotaBytes: DEFAULT_STORAGE_QUOTA_BYTES,
      preferredStorageEngine: 'backend-object-storage' as StorageEngine,
      workspaceInitialized: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, newProfile);
    return {
      uid: newProfile.uid,
      email: newProfile.email,
      displayName: newProfile.displayName,
      photoURL: newProfile.photoURL,
      role: isVerifiedAdminEmail ? 'admin' : 'member',
      storageQuotaBytes: newProfile.storageQuotaBytes,
      preferredStorageEngine: newProfile.preferredStorageEngine,
      workspaceInitialized: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function populateAcademicSampleFiles(
  uid: string,
  email: string,
  buckets: Array<{id: string; name: string}>,
  folders: Array<{id: string; name: string; bucketId: string}>,
  existingFiles: Array<{bucketId: string; folderId: string; name: string}> = []
): Promise<number> {
  if (buckets.length === 0 || folders.length === 0) return 0;

  const existingKeys = new Set(
    existingFiles.map((f) => `${f.bucketId}::${f.folderId}::${f.name.toLowerCase()}`)
  );
  const populatedFolderIds = new Set(existingFiles.map((f) => f.folderId));
  const emptyFolderIds = folders.filter((fld) => !populatedFolderIds.has(fld.id)).map((f) => f.id);

  const generated = await seedAcademicFilesOnBackend(buckets, folders, emptyFolderIds);
  const toInsert = generated.filter(
    (g) => !existingKeys.has(`${g.bucketId}::${g.folderId}::${g.fileName.toLowerCase()}`)
  );
  if (toInsert.length === 0) return 0;

  // Keep <= 3 file creates per batch so cross-document get() checks stay well under Firestore's 20-lookup limit
  const CHUNK_SIZE = 3;
  let totalInserted = 0;

  try {
    for (let i = 0; i < toInsert.length; i += CHUNK_SIZE) {
      const chunk = toInsert.slice(i, i + CHUNK_SIZE);
      const isLastChunk = i + CHUNK_SIZE >= toInsert.length;
      const batch = writeBatch(db);
      const bucketDelta = new Map<string, {count: number; bytes: number}>();
      const folderDelta = new Map<string, {count: number; bytes: number}>();

      for (const item of chunk) {
        const fileId = makeId('fil');
        batch.set(doc(db, 'files', fileId), {
          id: fileId,
          name: item.fileName.slice(0, 200),
          format: item.format,
          mimeType: item.mimeType.slice(0, 128),
          sizeBytes: item.sizeBytes,
          bucketId: item.bucketId,
          bucketName: item.bucketName,
          folderId: item.folderId,
          folderName: item.folderName,
          storageKey: item.storageKey,
          storageProvider: item.storageProvider,
          downloadUrl: item.downloadUrl,
          ownerId: uid,
          uploadedByEmail: email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const bAcc = bucketDelta.get(item.bucketId) || {count: 0, bytes: 0};
        bAcc.count += 1;
        bAcc.bytes += item.sizeBytes;
        bucketDelta.set(item.bucketId, bAcc);

        const fAcc = folderDelta.get(item.folderId) || {count: 0, bytes: 0};
        fAcc.count += 1;
        fAcc.bytes += item.sizeBytes;
        folderDelta.set(item.folderId, fAcc);
      }

      for (const [bId, delta] of bucketDelta.entries()) {
        batch.update(doc(db, 'buckets', bId), {
          fileCount: increment(delta.count),
          storageUsedBytes: increment(delta.bytes),
          updatedAt: serverTimestamp(),
        });
      }
      for (const [fId, delta] of folderDelta.entries()) {
        batch.update(doc(db, 'folders', fId), {
          fileCount: increment(delta.count),
          storageUsedBytes: increment(delta.bytes),
          updatedAt: serverTimestamp(),
        });
      }

      if (isLastChunk) {
        const activityId = makeId('act');
        batch.set(doc(db, 'activities', activityId), {
          id: activityId,
          action: 'file_uploaded' as ActivityAction,
          targetName: `${toInsert.length} Academic Documents`,
          details: `Populated ${toInsert.length} initial academic files across all 5 buckets.`,
          bucketName: 'all-buckets',
          folderName: '',
          ownerId: uid,
          actorEmail: email,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      totalInserted += chunk.length;
    }

    return totalInserted;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'files/seed');
  }
}

export async function initializeAcademicWorkspace(
  uid: string,
  email: string,
  existingBucketNames: Set<string> = new Set()
): Promise<boolean> {
  let createdCount = 0;
  const createdBuckets: Array<{id: string; name: string}> = [];
  const createdFolders: Array<{id: string; name: string; bucketId: string; bucketName: string}> = [];

  try {
    // 1. Create buckets & mark workspace initialized first so parent bucket docs exist for folder rules
    const bucketBatch = writeBatch(db);
    for (const spec of INITIAL_BUCKETS_SPEC) {
      if (existingBucketNames.has(spec.name)) {
        continue;
      }
      const bucketId = makeId('bkt');
      bucketBatch.set(doc(db, 'buckets', bucketId), {
        id: bucketId,
        name: spec.name,
        description: spec.description,
        ownerId: uid,
        folderCount: spec.folders.length,
        fileCount: 0,
        storageUsedBytes: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdBuckets.push({id: bucketId, name: spec.name});

      for (const folderName of spec.folders) {
        createdFolders.push({
          id: makeId('fld'),
          name: folderName,
          bucketId,
          bucketName: spec.name,
        });
      }
      createdCount += 1;
    }

    bucketBatch.update(doc(db, 'users', uid), {
      workspaceInitialized: true,
      updatedAt: serverTimestamp(),
    });
    await bucketBatch.commit();

    // 2. Create folders in chunks of 6 to stay well under Firestore's 20-lookup rule limit
    const FOLDER_CHUNK = 6;
    for (let i = 0; i < createdFolders.length; i += FOLDER_CHUNK) {
      const chunk = createdFolders.slice(i, i + FOLDER_CHUNK);
      const isLastChunk = i + FOLDER_CHUNK >= createdFolders.length;
      const folderBatch = writeBatch(db);

      for (const fld of chunk) {
        folderBatch.set(doc(db, 'folders', fld.id), {
          id: fld.id,
          name: fld.name,
          bucketId: fld.bucketId,
          bucketName: fld.bucketName,
          parentFolderId: '',
          ownerId: uid,
          fileCount: 0,
          storageUsedBytes: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (isLastChunk && createdCount > 0) {
        const activityId = makeId('act');
        folderBatch.set(doc(db, 'activities', activityId), {
          id: activityId,
          action: 'workspace_initialized' as ActivityAction,
          targetName: `${createdCount} Academic Buckets`,
          details: `Initialized academic bucket structure with ${createdCount} buckets and default folders.`,
          bucketName: '',
          folderName: '',
          ownerId: uid,
          actorEmail: email,
          createdAt: serverTimestamp(),
        });
      }

      await folderBatch.commit();
    }

    if (createdBuckets.length > 0 && createdFolders.length > 0) {
      await populateAcademicSampleFiles(uid, email, createdBuckets, createdFolders);
    }

    return createdCount > 0;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'buckets/init');
  }
}

export function subscribeToWorkspace(
  _uid: string,
  isAdmin: boolean,
  callbacks: {
    onBuckets: (buckets: Bucket[]) => void;
    onFolders: (folders: Folder[]) => void;
    onFiles: (files: StoredFile[]) => void;
    onActivities: (activities: Activity[]) => void;
    onError: (err: Error) => void;
  }
): () => void {
  const unsubscribes: Unsubscribe[] = [];

  const bucketsQuery = query(collection(db, 'buckets'), limit(100));
  unsubscribes.push(
    onSnapshot(
      bucketsQuery,
      (snap) => {
        const rows: Bucket[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: data.id || d.id,
              name: data.name,
              description: data.description || '',
              ownerId: data.ownerId,
              folderCount: Number(data.folderCount) || 0,
              fileCount: Number(data.fileCount) || 0,
              storageUsedBytes: Number(data.storageUsedBytes) || 0,
              createdAt: toDate(data.createdAt),
              updatedAt: toDate(data.updatedAt),
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name));
        callbacks.onBuckets(rows);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'buckets');
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  const foldersQuery = query(collection(db, 'folders'), limit(300));
  unsubscribes.push(
    onSnapshot(
      foldersQuery,
      (snap) => {
        const rows: Folder[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: data.id || d.id,
              name: data.name,
              bucketId: data.bucketId,
              bucketName: data.bucketName,
              parentFolderId: data.parentFolderId || '',
              ownerId: data.ownerId,
              fileCount: Number(data.fileCount) || 0,
              storageUsedBytes: Number(data.storageUsedBytes) || 0,
              createdAt: toDate(data.createdAt),
              updatedAt: toDate(data.updatedAt),
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name));
        callbacks.onFolders(rows);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'folders');
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  const filesQuery = query(collection(db, 'files'), limit(500));
  unsubscribes.push(
    onSnapshot(
      filesQuery,
      (snap) => {
        const rows: StoredFile[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: data.id || d.id,
              name: data.name,
              format: data.format as FileFormat,
              mimeType: data.mimeType,
              sizeBytes: Number(data.sizeBytes) || 0,
              bucketId: data.bucketId,
              bucketName: data.bucketName,
              folderId: data.folderId,
              folderName: data.folderName,
              storageKey: data.storageKey,
              storageProvider: (data.storageProvider === 'firebase-storage'
                ? 'firebase-storage'
                : 'backend-object-storage') as StorageEngine,
              downloadUrl: data.downloadUrl,
              ownerId: data.ownerId,
              uploadedByEmail: data.uploadedByEmail,
              createdAt: toDate(data.createdAt),
              updatedAt: toDate(data.updatedAt),
            };
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        callbacks.onFiles(rows);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'files');
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  if (isAdmin) {
    const activitiesQuery = query(collection(db, 'activities'), limit(100));
    unsubscribes.push(
      onSnapshot(
        activitiesQuery,
        (snap) => {
          const rows: Activity[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: data.id || d.id,
                action: data.action as ActivityAction,
                targetName: data.targetName,
                details: data.details,
                bucketName: data.bucketName || '',
                folderName: data.folderName || '',
                ownerId: data.ownerId,
                actorEmail: data.actorEmail,
                createdAt: toDate(data.createdAt),
              };
            })
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          callbacks.onActivities(rows);
        },
        (error) => {
          console.warn('Activities subscription unavailable for current role:', error.message);
          callbacks.onActivities([]);
        }
      )
    );
  } else {
    callbacks.onActivities([]);
  }

  return () => {
    unsubscribes.forEach((unsub) => unsub());
  };
}

export async function createBucket(
  uid: string,
  email: string,
  name: string,
  description: string
): Promise<string> {
  const bucketId = makeId('bkt');
  const activityId = makeId('act');
  const batch = writeBatch(db);
  try {
    batch.set(doc(db, 'buckets', bucketId), {
      id: bucketId,
      name: name.trim(),
      description: description.trim(),
      ownerId: uid,
      folderCount: 0,
      fileCount: 0,
      storageUsedBytes: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activities', activityId), {
      id: activityId,
      action: 'bucket_created' as ActivityAction,
      targetName: name.trim(),
      details: `Created bucket "${name.trim()}".`,
      bucketName: name.trim(),
      folderName: '',
      ownerId: uid,
      actorEmail: email,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return bucketId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `buckets/${bucketId}`);
  }
}

export async function renameBucket(
  uid: string,
  email: string,
  bucket: Bucket,
  newName: string,
  newDescription: string,
  childFolders: Folder[],
  childFiles: StoredFile[]
): Promise<void> {
  const trimmedName = newName.trim();
  const trimmedDesc = newDescription.trim();
  const batch = writeBatch(db);
  const activityId = makeId('act');

  try {
    batch.update(doc(db, 'buckets', bucket.id), {
      name: trimmedName,
      description: trimmedDesc,
      updatedAt: serverTimestamp(),
    });

    if (trimmedName !== bucket.name) {
      for (const fld of childFolders) {
        batch.update(doc(db, 'folders', fld.id), {
          bucketName: trimmedName,
          updatedAt: serverTimestamp(),
        });
      }
      for (const fl of childFiles) {
        batch.update(doc(db, 'files', fl.id), {
          bucketName: trimmedName,
          updatedAt: serverTimestamp(),
        });
      }
    }

    batch.set(doc(db, 'activities', activityId), {
      id: activityId,
      action: 'bucket_renamed' as ActivityAction,
      targetName: trimmedName,
      details:
        trimmedName !== bucket.name
          ? `Renamed bucket "${bucket.name}" to "${trimmedName}".`
          : `Updated description for bucket "${trimmedName}".`,
      bucketName: trimmedName,
      folderName: '',
      ownerId: uid,
      actorEmail: email,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `buckets/${bucket.id}`);
  }
}

export async function deleteBucketCascade(
  uid: string,
  email: string,
  bucket: Bucket,
  childFolders: Folder[],
  childFiles: StoredFile[]
): Promise<void> {
  // First remove real binary objects from cloud object storage
  await Promise.allSettled(
    childFiles.map((f) =>
      deleteObjectFromCloud({
        storageKey: f.storageKey,
        storageProvider: f.storageProvider,
      })
    )
  );

  const batch = writeBatch(db);
  const activityId = makeId('act');
  try {
    for (const fl of childFiles) {
      batch.delete(doc(db, 'files', fl.id));
    }
    for (const fld of childFolders) {
      batch.delete(doc(db, 'folders', fld.id));
    }
    batch.delete(doc(db, 'buckets', bucket.id));
    batch.set(doc(db, 'activities', activityId), {
      id: activityId,
      action: 'bucket_deleted' as ActivityAction,
      targetName: bucket.name,
      details: `Deleted bucket "${bucket.name}" (${childFolders.length} folders, ${childFiles.length} files).`,
      bucketName: bucket.name,
      folderName: '',
      ownerId: uid,
      actorEmail: email,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `buckets/${bucket.id}`);
  }
}

export async function createFolder(
  uid: string,
  email: string,
  bucket: Bucket,
  folderName: string,
  parentFolderId = ''
): Promise<string> {
  const folderId = makeId('fld');
  const activityId = makeId('act');
  const trimmed = folderName.trim();
  const batch = writeBatch(db);

  try {
    batch.set(doc(db, 'folders', folderId), {
      id: folderId,
      name: trimmed,
      bucketId: bucket.id,
      bucketName: bucket.name,
      parentFolderId,
      ownerId: uid,
      fileCount: 0,
      storageUsedBytes: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'buckets', bucket.id), {
      folderCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activities', activityId), {
      id: activityId,
      action: 'folder_created' as ActivityAction,
      targetName: trimmed,
      details: `Created folder "${trimmed}" in ${bucket.name}.`,
      bucketName: bucket.name,
      folderName: trimmed,
      ownerId: uid,
      actorEmail: email,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return folderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `folders/${folderId}`);
  }
}

export async function renameFolder(
  uid: string,
  email: string,
  folder: Folder,
  newName: string,
  childFiles: StoredFile[]
): Promise<void> {
  const trimmed = newName.trim();
  const batch = writeBatch(db);
  const activityId = makeId('act');

  try {
    batch.update(doc(db, 'folders', folder.id), {
      name: trimmed,
      updatedAt: serverTimestamp(),
    });
    for (const fl of childFiles) {
      batch.update(doc(db, 'files', fl.id), {
        folderName: trimmed,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'activities', activityId), {
      id: activityId,
      action: 'folder_renamed' as ActivityAction,
      targetName: trimmed,
      details: `Renamed folder "${folder.name}" to "${trimmed}" in ${folder.bucketName}.`,
      bucketName: folder.bucketName,
      folderName: trimmed,
      ownerId: uid,
      actorEmail: email,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `folders/${folder.id}`);
  }
}

export async function deleteFolderCascade(
  uid: string,
  email: string,
  bucket: Bucket,
  folder: Folder,
  childFiles: StoredFile[]
): Promise<void> {
  await Promise.allSettled(
    childFiles.map((f) =>
      deleteObjectFromCloud({
        storageKey: f.storageKey,
        storageProvider: f.storageProvider,
      })
    )
  );

  const removedBytes = childFiles.reduce((acc, f) => acc + f.sizeBytes, 0);
  const batch = writeBatch(db);
  const activityId = makeId('act');

  try {
    for (const fl of childFiles) {
      batch.delete(doc(db, 'files', fl.id));
    }
    batch.delete(doc(db, 'folders', folder.id));
    batch.update(doc(db, 'buckets', bucket.id), {
      folderCount: Math.max(0, bucket.folderCount - 1),
      fileCount: Math.max(0, bucket.fileCount - childFiles.length),
      storageUsedBytes: Math.max(0, bucket.storageUsedBytes - removedBytes),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activities', activityId), {
      id: activityId,
      action: 'folder_deleted' as ActivityAction,
      targetName: folder.name,
      details: `Deleted folder "${folder.name}" from ${bucket.name} (${childFiles.length} files removed).`,
      bucketName: bucket.name,
      folderName: folder.name,
      ownerId: uid,
      actorEmail: email,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `folders/${folder.id}`);
  }
}

export async function recordUploadedFile(params: {
  uid: string;
  email: string;
  bucket: Bucket;
  folder: Folder;
  fileName: string;
  format: FileFormat;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  storageProvider: StorageEngine;
  downloadUrl: string;
}): Promise<string> {
  const {
    uid,
    email,
    bucket,
    folder,
    fileName,
    format,
    mimeType,
    sizeBytes,
    storageKey,
    storageProvider,
    downloadUrl,
  } = params;

  const fileId = makeId('fil');
  const activityId = makeId('act');
  const batch = writeBatch(db);

  try {
    batch.set(doc(db, 'files', fileId), {
      id: fileId,
      name: fileName.slice(0, 200),
      format,
      mimeType: mimeType.slice(0, 128),
      sizeBytes,
      bucketId: bucket.id,
      bucketName: bucket.name,
      folderId: folder.id,
      folderName: folder.name,
      storageKey,
      storageProvider,
      downloadUrl,
      ownerId: uid,
      uploadedByEmail: email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'folders', folder.id), {
      fileCount: increment(1),
      storageUsedBytes: increment(sizeBytes),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'buckets', bucket.id), {
      fileCount: increment(1),
      storageUsedBytes: increment(sizeBytes),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activities', activityId), {
      id: activityId,
      action: 'file_uploaded' as ActivityAction,
      targetName: fileName.slice(0, 200),
      details: `Uploaded ${format} document to ${bucket.name}/${folder.name}.`,
      bucketName: bucket.name,
      folderName: folder.name,
      ownerId: uid,
      actorEmail: email,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return fileId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `files/${fileId}`);
  }
}

export async function deleteFileAndMetadata(params: {
  uid: string;
  email: string;
  file: StoredFile;
  bucket?: Bucket;
  folder?: Folder;
}): Promise<void> {
  const {uid, email, file, bucket, folder} = params;

  await deleteObjectFromCloud({
    storageKey: file.storageKey,
    storageProvider: file.storageProvider,
  });

  const batch = writeBatch(db);
  const activityId = makeId('act');

  try {
    batch.delete(doc(db, 'files', file.id));
    if (folder) {
      batch.update(doc(db, 'folders', folder.id), {
        fileCount: Math.max(0, folder.fileCount - 1),
        storageUsedBytes: Math.max(0, folder.storageUsedBytes - file.sizeBytes),
        updatedAt: serverTimestamp(),
      });
    }
    if (bucket) {
      batch.update(doc(db, 'buckets', bucket.id), {
        fileCount: Math.max(0, bucket.fileCount - 1),
        storageUsedBytes: Math.max(0, bucket.storageUsedBytes - file.sizeBytes),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'activities', activityId), {
      id: activityId,
      action: 'file_deleted' as ActivityAction,
      targetName: file.name,
      details: `Deleted "${file.name}" from ${file.bucketName}/${file.folderName}.`,
      bucketName: file.bucketName,
      folderName: file.folderName,
      ownerId: uid,
      actorEmail: email,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `files/${file.id}`);
  }
}

export async function updateUserSettings(
  uid: string,
  updates: {displayName?: string; preferredStorageEngine?: StorageEngine}
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}
