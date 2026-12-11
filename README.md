# NusaStorage — Smart Cloud Storage Management

NusaStorage is a full-stack cloud-based academic document management and bucket storage platform built with **React**, **TypeScript**, **Tailwind CSS**, **Express**, **Firebase Authentication**, **Cloud Firestore**, and **Cloud Object Storage**.

---

## 1. System Architecture

```
+---------------+      HTTPS       +-----------------+     Bearer Token     +---------------------+
| Administrator | ---------------> | Web Application | -------------------> |   Express Backend   |
| (Google Auth) |                  |  (React + Vite) |                      |  (/api/storage/*)   |
+---------------+                  +-----------------+                      +---------------------+
                                            |                                          |
                                            | Firebase SDK                             | Disk / Object I/O
                                            v                                          v
                                   +-----------------+                      +---------------------+
                                   | Cloud Firestore |                      | Cloud Object Store  |
                                   | (Metadata & Log)|                      | (Binary Documents)  |
                                   +-----------------+                      +---------------------+
```

- **Administrator → Web Application**: Authenticated Google Sign-In session managed by Firebase Auth (`signInWithPopup`).
- **Web Application → Cloud Firestore**: Stores structured collections (`users`, `buckets`, `folders`, `files`, `activities`) secured by `firestore.rules`.
- **Web Application → Express Backend → Cloud Object Storage**: Authenticated `multipart/form-data` binary uploads verified via `firebase-admin` `verifyIdToken()`, magic-byte validation, and path confinement (`storage_objects/<uid>/<bucketId>/<folderId>/...`).
- **Optional Direct Firebase Cloud Storage**: Ready-to-use `firebase/storage` integration and `storage.rules` if Firebase Storage is activated in the Firebase Console.

---

## 2. Frontend Implementation

- **Design System**: Off-White (`#F8FAFC`) canvas, White (`#FFFFFF`) elevated cards, Dark Navy (`#172554`) primary ink, Royal Blue (`#2563EB`) interactive actions, Soft Blue (`#DBEAFE`) highlights, and Light Gray (`#E2E8F0`) hairline borders.
- **Typography**: `Plus Jakarta Sans` (display headings), `DM Sans` (body), and `JetBrains Mono` (tabular metrics, sizes, dates).
- **Views**:
  - `DashboardPage`: Real-time bucket, folder, file, and storage statistics, recent documents, and activity timeline.
  - `BucketsPage`: Create, inspect, rename, and cascade-delete storage buckets.
  - `FileManagerPage`: Breadcrumb explorer, grid/list toggle, sorting (name, date, size), folder CRUD, drag-and-drop uploads, and real file downloads.
  - `SearchPage`: Global search across filenames, formats (`PDF`, `DOCX`, `XLSX`, `JPG`), bucket names, and folder names with direct navigation.
  - `SettingsPage`: Profile editor, storage engine switch, live backend diagnostics, and architecture summary.

---

## 3. Backend Implementation (`server.ts`)

- Serves both the Vite frontend (development middleware or static `dist/` in production) and authenticated REST endpoints on port `3000`:
  - `GET /api/health`: Service and storage diagnostics.
  - `POST /api/storage/upload`: Verifies Firebase ID token, validates extension (`.pdf`, `.docx`, `.xlsx`, `.jpg`) and file magic bytes, enforces 25 MB limit, and stores binaries inside confined bucket/folder directories.
  - `GET /api/storage/download`: Verifies token ownership and streams binary attachments with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
  - `DELETE /api/storage/object`: Deletes binary object from storage.
  - `GET /api/storage/stats`: Computes physical object count and disk bytes per user.

---

## 4. Bucket & Folder Structure

First sign-in automatically provisions the 5 required academic buckets and 16 folders via an atomic Firestore `writeBatch`:

1. **bucket-akademik** — `Data_Mahasiswa`, `Data_Nilai`, `Kartu_Rencana_Studi`, `Transkrip_Nilai`
2. **bucket-dosen** — `Data_Dosen`, `RPS`, `Materi_Pengajaran`
3. **bucket-materi** — `Materi_Kuliah`, `Modul_Pembelajaran`, `Presentasi`
4. **bucket-administrasi** — `Surat_Menyurat`, `Dokumen_Administrasi`, `Laporan`
5. **bucket-arsip** — `Arsip_Akademik`, `Arsip_Semester`, `Arsip_Lulusan`

---

## 5. Database Schema (`firebase-blueprint.json`)

- `/users/{userId}` — Administrator profile, quota, preferred storage engine, initialization flag.
- `/buckets/{bucketId}` — Bucket metadata, unique slug name, counts, and byte usage.
- `/folders/{folderId}` — Folder entries linked to `bucketId` and `ownerId`.
- `/files/{fileId}` — File metadata (`name`, `format`, `mimeType`, `sizeBytes`, `bucketId`, `folderId`, `storageKey`, `storageProvider`).
- `/activities/{activityId}` — Immutable chronological audit log.

---

## 6. Installation & Local Development

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## 7. Firebase Setup & Security Rules

1. Ensure `firebase-applet-config.json` contains your Firebase project configuration (`projectId`, `apiKey`, `authDomain`, `firestoreDatabaseId`, `storageBucket`).
2. Deploy Firestore rules (`firestore.rules`) and validate with ESLint:
   ```bash
   npm run lint:rules
   ```
3. *(Optional)* To use **Firebase Cloud Storage** directly instead of Express Backend Object Storage:
   - Enable **Storage** in the Firebase Console for your project.
   - Deploy `storage.rules` via Firebase CLI: `firebase deploy --only storage`.
   - Switch **Active Object Storage Engine** to **Firebase Cloud Storage** in NusaStorage **Settings**.

---

## 8. Production Build & Cloud Deployment

```bash
npm run lint
npm run build
NODE_ENV=production npm start
```

The server binds to `0.0.0.0:${PORT:-3000}` and is ready for deployment on Cloud Run or any Node.js container platform.
