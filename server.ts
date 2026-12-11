import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, {type NextFunction, type Request, type Response} from 'express';
import {getApp, getApps, initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import multer from 'multer';
import {
  ACADEMIC_SEED_FILES,
  createFallbackSeedForFolder,
  createSeedStorageKey,
  generateBinaryForSeed,
} from './server/sampleFilesGenerator';

dotenv.config();

interface FirebaseAppletConfig {
  projectId: string;
  storageBucket?: string;
  firestoreDatabaseId?: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseConfig: FirebaseAppletConfig = {projectId: ''};
if (fs.existsSync(configPath)) {
  firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
}

const isFirebaseConfigured =
  Boolean(firebaseConfig.projectId) &&
  firebaseConfig.projectId !== 'remixed-project-id';

if (isFirebaseConfigured) {
  if (!getApps().length) {
    initializeApp({projectId: firebaseConfig.projectId});
  }
}

const adminAuth = isFirebaseConfigured ? getAuth(getApp()) : null;
const ADMIN_EMAIL = 'nafisarahayu5@gmail.com';
const EXTRA_ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);
const STORAGE_ROOT = path.resolve(process.cwd(), process.env.STORAGE_DIR || 'storage_objects');
fs.mkdirSync(STORAGE_ROOT, {recursive: true});

interface AuthedRequest extends Request {
  authUid?: string;
  authEmail?: string;
  isAdmin?: boolean;
}

const ALLOWED_EXTENSIONS = new Map<string, {format: 'PDF' | 'DOCX' | 'XLSX' | 'JPG'; mimeType: string}>([
  ['.pdf', {format: 'PDF', mimeType: 'application/pdf'}],
  [
    '.docx',
    {
      format: 'DOCX',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    },
  ],
  [
    '.xlsx',
    {
      format: 'XLSX',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    },
  ],
  ['.jpg', {format: 'JPG', mimeType: 'image/jpeg'}],
  ['.jpeg', {format: 'JPG', mimeType: 'image/jpeg'}],
]);

function isSafeSegment(value: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

function sanitizeFilename(originalName: string): string {
  const base = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 140) || 'document';
}

function validateMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 4) return false;
  if (ext === '.pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (ext === '.docx' || ext === '.xlsx') {
    // OOXML files are ZIP archives starting with PK\x03\x04 (or empty ZIP PK\x05\x06)
    return (
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      (buffer[2] === 0x03 || buffer[2] === 0x05) &&
      (buffer[3] === 0x04 || buffer[3] === 0x06)
    );
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  return false;
}

function resolveConfinedPath(relativeKey: string): string | null {
  if (!relativeKey || relativeKey.includes('\0')) return null;
  const normalized = relativeKey.replace(/^\/+/, '');
  const resolved = path.resolve(STORAGE_ROOT, normalized);
  if (!resolved.startsWith(STORAGE_ROOT + path.sep)) {
    return null;
  }
  return resolved;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!adminAuth) {
    res.status(503).json({error: 'Firebase authentication is not configured on the server.'});
    return;
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({error: 'Authentication required. Missing Bearer token.'});
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({error: 'Invalid authorization token.'});
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (decoded.email && decoded.email_verified === false) {
      res.status(403).json({error: 'Email address must be verified.'});
      return;
    }
    req.authUid = decoded.uid;
    req.authEmail = decoded.email || '';
    const emailLower = (decoded.email || '').toLowerCase();
    req.isAdmin =
      decoded.email_verified === true &&
      (emailLower === ADMIN_EMAIL || EXTRA_ADMIN_EMAILS.has(emailLower));
    next();
  } catch {
    res.status(401).json({error: 'Invalid or expired authentication token.'});
  }
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.isAdmin) {
    res.status(403).json({
      error: 'Admin/Dosen privileges are required to upload, modify, or delete documents.',
    });
    return;
  }
  next();
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB per file
    files: 1,
  },
});

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({limit: '1mb'}));

  // Health & system diagnostics endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'nusastorage-backend',
      firebaseProjectId: firebaseConfig.projectId || null,
      firestoreDatabaseId: firebaseConfig.firestoreDatabaseId || null,
      storageBucket: firebaseConfig.storageBucket || null,
      objectStorageReady: fs.existsSync(STORAGE_ROOT),
    });
  });

  // Upload real document binary into organized bucket/folder cloud object directory (Admin/Dosen only)
  app.post('/api/storage/upload', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    upload.single('file')(req, res, async (multerErr: unknown) => {
      if (multerErr) {
        const message =
          multerErr instanceof Error ? multerErr.message : 'File upload failed validation.';
        res.status(400).json({error: message});
        return;
      }

      const file = req.file;
      const bucketId = typeof req.body?.bucketId === 'string' ? req.body.bucketId.trim() : '';
      const folderId = typeof req.body?.folderId === 'string' ? req.body.folderId.trim() : '';

      if (!file) {
        res.status(400).json({error: 'No file attached in upload request.'});
        return;
      }
      if (!isSafeSegment(bucketId) || !isSafeSegment(folderId)) {
        res.status(400).json({error: 'Invalid destination bucket or folder identifier.'});
        return;
      }

      const ext = path.extname(file.originalname).toLowerCase();
      const formatInfo = ALLOWED_EXTENSIONS.get(ext);
      if (!formatInfo) {
        res.status(400).json({
          error: 'Unsupported file format. Only PDF, DOCX, XLSX, and JPG files are allowed.',
        });
        return;
      }

      if (!validateMagicBytes(file.buffer, ext)) {
        res.status(400).json({
          error: `File content does not match the ${formatInfo.format} format signature.`,
        });
        return;
      }

      const uid = req.authUid!;
      const uniquePrefix = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const safeName = sanitizeFilename(file.originalname);
      const storageKey = `${uid}/${bucketId}/${folderId}/${uniquePrefix}_${safeName}`;
      const targetPath = resolveConfinedPath(storageKey);

      if (!targetPath) {
        res.status(400).json({error: 'Invalid storage object path.'});
        return;
      }

      try {
        await fs.promises.mkdir(path.dirname(targetPath), {recursive: true});
        await fs.promises.writeFile(targetPath, file.buffer);
        res.status(201).json({
          storageKey,
          format: formatInfo.format,
          mimeType: formatInfo.mimeType,
          sizeBytes: file.size,
          storageProvider: 'backend-object-storage',
        });
      } catch {
        res.status(500).json({error: 'Failed to persist file binary to object storage.'});
      }
    });
  });

  // Generate real initial academic files across all 5 buckets in object storage (Admin/Dosen only)
  app.post('/api/storage/seed-academic', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const uid = req.authUid!;
    const body = req.body as {
      buckets?: Array<{id: string; name: string}>;
      folders?: Array<{id: string; name: string; bucketId: string}>;
      emptyFolderIds?: string[];
    };

    const reqBuckets = Array.isArray(body?.buckets) ? body.buckets : [];
    const reqFolders = Array.isArray(body?.folders) ? body.folders : [];
    const emptyFolderIdSet = new Set(
      Array.isArray(body?.emptyFolderIds)
        ? body.emptyFolderIds.filter((id): id is string => typeof id === 'string' && isSafeSegment(id))
        : []
    );

    if (reqBuckets.length === 0 || reqFolders.length === 0) {
      res.status(400).json({error: 'Missing buckets or folders payload for seeding.'});
      return;
    }

    const bucketByName = new Map<string, {id: string; name: string}>();
    const bucketById = new Map<string, {id: string; name: string}>();
    for (const b of reqBuckets) {
      if (isSafeSegment(b.id) && typeof b.name === 'string') {
        const entry = {id: b.id, name: b.name};
        bucketByName.set(b.name.toLowerCase(), entry);
        bucketById.set(b.id, entry);
      }
    }

    const seededFolderIds = new Set<string>();
    const seededResults: Array<{
      bucketId: string;
      bucketName: string;
      folderId: string;
      folderName: string;
      fileName: string;
      format: 'PDF' | 'DOCX' | 'XLSX' | 'JPG';
      mimeType: string;
      sizeBytes: number;
      storageKey: string;
      storageProvider: 'backend-object-storage';
      downloadUrl: string;
    }> = [];

    try {
      for (const spec of ACADEMIC_SEED_FILES) {
        const targetBucket = bucketByName.get(spec.bucketName.toLowerCase());
        if (!targetBucket) continue;

        const targetFolder = reqFolders.find(
          (f) =>
            f.bucketId === targetBucket.id &&
            isSafeSegment(f.id) &&
            f.name.toLowerCase() === spec.folderName.toLowerCase()
        );
        if (!targetFolder) continue;

        const buffer = generateBinaryForSeed(spec);
        const safeName = sanitizeFilename(spec.fileName);
        const storageKey = createSeedStorageKey(uid, targetBucket.id, targetFolder.id, safeName);
        const targetPath = resolveConfinedPath(storageKey);
        if (!targetPath) continue;

        await fs.promises.mkdir(path.dirname(targetPath), {recursive: true});
        await fs.promises.writeFile(targetPath, buffer);

        seededFolderIds.add(targetFolder.id);
        seededResults.push({
          bucketId: targetBucket.id,
          bucketName: targetBucket.name,
          folderId: targetFolder.id,
          folderName: targetFolder.name,
          fileName: spec.fileName,
          format: spec.format,
          mimeType: spec.mimeType,
          sizeBytes: buffer.length,
          storageKey,
          storageProvider: 'backend-object-storage',
          downloadUrl: `/api/storage/download?key=${encodeURIComponent(storageKey)}`,
        });
      }

      // Guarantee any remaining empty folder (e.g. renamed or custom folder) gets a real PDF document
      for (const fld of reqFolders) {
        if (!isSafeSegment(fld.id)) continue;
        if (seededFolderIds.has(fld.id)) continue;
        if (emptyFolderIdSet.size > 0 && !emptyFolderIdSet.has(fld.id)) continue;

        const targetBucket = bucketById.get(fld.bucketId);
        if (!targetBucket) continue;

        const fallbackSpec = createFallbackSeedForFolder(targetBucket.name, fld.name);
        const buffer = generateBinaryForSeed(fallbackSpec);
        const safeName = sanitizeFilename(fallbackSpec.fileName);
        const storageKey = createSeedStorageKey(uid, targetBucket.id, fld.id, safeName);
        const targetPath = resolveConfinedPath(storageKey);
        if (!targetPath) continue;

        await fs.promises.mkdir(path.dirname(targetPath), {recursive: true});
        await fs.promises.writeFile(targetPath, buffer);

        seededFolderIds.add(fld.id);
        seededResults.push({
          bucketId: targetBucket.id,
          bucketName: targetBucket.name,
          folderId: fld.id,
          folderName: fld.name,
          fileName: fallbackSpec.fileName,
          format: fallbackSpec.format,
          mimeType: fallbackSpec.mimeType,
          sizeBytes: buffer.length,
          storageKey,
          storageProvider: 'backend-object-storage',
          downloadUrl: `/api/storage/download?key=${encodeURIComponent(storageKey)}`,
        });
      }

      res.status(201).json({files: seededResults});
    } catch {
      res.status(500).json({error: 'Failed to generate initial academic documents.'});
    }
  });

  // Download or preview stored document binary (allowed for both verified Pengguna & Admin/Dosen)
  app.get('/api/storage/download', requireAuth, async (req: AuthedRequest, res: Response) => {
    const key = typeof req.query.key === 'string' ? req.query.key : '';
    const downloadName =
      typeof req.query.name === 'string' ? sanitizeFilename(req.query.name) : 'document';
    const isInline = req.query.inline === '1';

    if (!key) {
      res.status(400).json({error: 'Missing storage object key.'});
      return;
    }

    const resolvedPath = resolveConfinedPath(key);
    if (!resolvedPath) {
      res.status(400).json({error: 'Invalid storage object key.'});
      return;
    }

    const ext = path.extname(resolvedPath).toLowerCase();
    const formatInfo = ALLOWED_EXTENSIONS.get(ext);
    if (!formatInfo) {
      res.status(403).json({error: 'Unsupported document type.'});
      return;
    }

    try {
      const stat = await fs.promises.stat(resolvedPath);
      if (!stat.isFile()) {
        res.status(404).json({error: 'Stored file object not found.'});
        return;
      }
      res.setHeader('Content-Type', formatInfo.mimeType);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader(
        'Content-Disposition',
        `${isInline ? 'inline' : 'attachment'}; filename="${downloadName}"`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      fs.createReadStream(resolvedPath).pipe(res);
    } catch {
      res.status(404).json({error: 'Stored file object could not be located.'});
    }
  });

  // Delete stored document binary from object storage (Admin/Dosen only)
  app.delete('/api/storage/object', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const key = typeof req.query.key === 'string' ? req.query.key : '';
    if (!key) {
      res.status(400).json({error: 'Missing storage object key.'});
      return;
    }

    const resolvedPath = resolveConfinedPath(key);
    if (!resolvedPath) {
      res.status(400).json({error: 'Invalid storage object key.'});
      return;
    }

    try {
      await fs.promises.unlink(resolvedPath);
      res.json({deleted: true, storageKey: key});
    } catch (err) {
      const nodeErr = err as NodeJS.ErrnoException;
      if (nodeErr.code === 'ENOENT') {
        res.json({deleted: true, storageKey: key, alreadyRemoved: true});
        return;
      }
      res.status(500).json({error: 'Failed to remove object from storage.'});
    }
  });

  // Real physical disk usage stats for the authenticated Admin/Dosen
  app.get('/api/storage/stats', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const uid = req.authUid!;
    const userDir = resolveConfinedPath(`${uid}/_probe`);
    if (!userDir) {
      res.status(400).json({error: 'Invalid user directory.'});
      return;
    }
    const baseDir = path.dirname(userDir);
    let totalBytes = 0;
    let objectCount = 0;

    async function walk(dir: string): Promise<void> {
      let entries: fs.Dirent[];
      try {
        entries = await fs.promises.readdir(dir, {withFileTypes: true});
      } catch {
        return;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(full);
        } else if (entry.isFile()) {
          const stat = await fs.promises.stat(full);
          totalBytes += stat.size;
          objectCount += 1;
        }
      }
    }

    await walk(baseDir);
    res.json({objectCount, totalBytes});
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`NusaStorage server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NusaStorage server:', err);
  process.exit(1);
});
