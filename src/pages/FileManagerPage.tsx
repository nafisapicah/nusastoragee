import {
  ArrowDownUp,
  ChevronRight,
  Database,
  Download,
  Edit3,
  Eye,
  Folder as FolderIcon,
  FolderPlus,
  LayoutGrid,
  List as ListIcon,
  Lock,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {ConfirmDialog} from '../components/ConfirmDialog';
import {FileTypeIcon} from '../components/FileTypeIcon';
import {
  createFolder,
  deleteFileAndMetadata,
  deleteFolderCascade,
  populateAcademicSampleFiles,
  recordUploadedFile,
  renameFolder,
} from '../services/firestoreService';
import {downloadObjectFromCloud, uploadObjectToCloud} from '../services/storageService';
import type {Bucket, Folder, StorageEngine, StoredFile} from '../types/storage';
import {getBucketPastelTheme} from '../utils/bucketTheme';
import {formatBytes, formatDate, validateFolderName, validateUploadFile} from '../utils/formatters';

interface FileManagerPageProps {
  uid: string;
  email: string;
  buckets: Bucket[];
  folders: Folder[];
  files: StoredFile[];
  selectedBucketId: string;
  selectedFolderId: string;
  highlightedFileId?: string;
  storageEngine: StorageEngine;
  canManage: boolean;
  onSelectBucket: (bucketId: string) => void;
  onSelectFolder: (folderId: string) => void;
  onOpenUploadModal: (bucketId?: string, folderId?: string) => void;
  onPreviewFile: (file: StoredFile) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

type SortKey = 'name' | 'date' | 'size';

export const FileManagerPage: React.FC<FileManagerPageProps> = ({
  uid,
  email,
  buckets,
  folders,
  files,
  selectedBucketId,
  selectedFolderId,
  highlightedFileId,
  storageEngine,
  canManage,
  onSelectBucket,
  onSelectFolder,
  onOpenUploadModal,
  onPreviewFile,
  onNotify,
}) => {
  const [localSearch, setLocalSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [sortBy, setSortBy] = useState<SortKey>('date');
  const [sortAsc, setSortAsc] = useState(false);

  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [renameFolderTarget, setRenameFolderTarget] = useState<Folder | null>(null);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);

  const [deleteFolderTarget, setDeleteFolderTarget] = useState<Folder | null>(null);
  const [deleteFileTarget, setDeleteFileTarget] = useState<StoredFile | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [fillingEmpty, setFillingEmpty] = useState(false);

  const currentBucket = useMemo(
    () => buckets.find((b) => b.id === selectedBucketId) || buckets[0] || null,
    [buckets, selectedBucketId]
  );

  const bucketTheme = useMemo(
    () => (currentBucket ? getBucketPastelTheme(currentBucket.name) : getBucketPastelTheme('bucket-akademik')),
    [currentBucket]
  );

  const emptyBucketFoldersCount = useMemo(() => {
    if (!currentBucket) return 0;
    return folders
      .filter((f) => f.bucketId === currentBucket.id)
      .filter((f) => !files.some((fl) => fl.folderId === f.id)).length;
  }, [currentBucket, folders, files]);

  const handleFillEmptyFolders = async () => {
    setFillingEmpty(true);
    try {
      const added = await populateAcademicSampleFiles(uid, email, buckets, folders, files);
      if (added > 0) {
        onNotify('success', 'Folders populated', `Added ${added} real documents across your folders.`);
      } else {
        onNotify('info', 'All folders populated', 'Every folder already contains documents.');
      }
    } catch (err) {
      onNotify(
        'error',
        'Could not fill folders',
        err instanceof Error ? err.message : 'Unable to populate folders.'
      );
    } finally {
      setFillingEmpty(false);
    }
  };

  const bucketFolders = useMemo(
    () => (currentBucket ? folders.filter((f) => f.bucketId === currentBucket.id) : []),
    [folders, currentBucket]
  );

  const currentFolder = useMemo(
    () => bucketFolders.find((f) => f.id === selectedFolderId) || null,
    [bucketFolders, selectedFolderId]
  );

  const filteredFolders = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    const list = q
      ? bucketFolders.filter((f) => f.name.toLowerCase().includes(q))
      : [...bucketFolders];

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortBy === 'date') cmp = a.createdAt.getTime() - b.createdAt.getTime();
      else {
        const aBytes = files.filter((fl) => fl.folderId === a.id).reduce((s, x) => s + x.sizeBytes, 0);
        const bBytes = files.filter((fl) => fl.folderId === b.id).reduce((s, x) => s + x.sizeBytes, 0);
        cmp = aBytes - bBytes;
      }
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [bucketFolders, localSearch, sortBy, sortAsc, files]);

  const displayedFiles = useMemo(() => {
    if (!currentBucket) return [];
    const q = localSearch.trim().toLowerCase();
    const scoped = currentFolder
      ? files.filter((f) => f.folderId === currentFolder.id)
      : q
        ? files.filter((f) => f.bucketId === currentBucket.id)
        : [];

    const filtered = q ? scoped.filter((f) => f.name.toLowerCase().includes(q)) : [...scoped];

    filtered.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortBy === 'date') cmp = a.createdAt.getTime() - b.createdAt.getTime();
      else cmp = a.sizeBytes - b.sizeBytes;
      return sortAsc ? cmp : -cmp;
    });
    return filtered;
  }, [currentBucket, currentFolder, files, localSearch, sortBy, sortAsc]);

  const handleOpenCreateFolder = () => {
    setFolderNameInput('');
    setFolderError(null);
    setCreateFolderOpen(true);
  };

  const handleOpenRenameFolder = (folder: Folder) => {
    setFolderNameInput(folder.name);
    setFolderError(null);
    setRenameFolderTarget(folder);
  };

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBucket) return;
    const trimmed = folderNameInput.trim();
    const err = validateFolderName(trimmed);
    if (err) {
      setFolderError(err);
      return;
    }
    if (bucketFolders.some((f) => f.name.toLowerCase() === trimmed.toLowerCase())) {
      setFolderError(`Folder "${trimmed}" already exists in ${currentBucket.name}.`);
      return;
    }
    setSubmitting(true);
    try {
      await createFolder(uid, email, currentBucket, trimmed);
      onNotify('success', 'Folder created', `Added "${trimmed}" inside ${currentBucket.name}.`);
      setCreateFolderOpen(false);
    } catch (e2) {
      setFolderError(e2 instanceof Error ? e2.message : 'Unable to create folder.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRenameFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameFolderTarget || !currentBucket) return;
    const trimmed = folderNameInput.trim();
    const err = validateFolderName(trimmed);
    if (err) {
      setFolderError(err);
      return;
    }
    if (
      bucketFolders.some(
        (f) => f.id !== renameFolderTarget.id && f.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setFolderError(`Folder "${trimmed}" already exists in ${currentBucket.name}.`);
      return;
    }
    setSubmitting(true);
    try {
      const childFiles = files.filter((f) => f.folderId === renameFolderTarget.id);
      await renameFolder(uid, email, renameFolderTarget, trimmed, childFiles);
      onNotify('success', 'Folder renamed', `Renamed folder to "${trimmed}".`);
      setRenameFolderTarget(null);
    } catch (e2) {
      setFolderError(e2 instanceof Error ? e2.message : 'Unable to rename folder.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteFolder = async () => {
    if (!deleteFolderTarget || !currentBucket) return;
    setSubmitting(true);
    try {
      const childFiles = files.filter((f) => f.folderId === deleteFolderTarget.id);
      await deleteFolderCascade(uid, email, currentBucket, deleteFolderTarget, childFiles);
      if (currentFolder?.id === deleteFolderTarget.id) {
        onSelectFolder('');
      }
      onNotify(
        'info',
        'Folder deleted',
        `Removed "${deleteFolderTarget.name}" and ${childFiles.length} file(s).`
      );
      setDeleteFolderTarget(null);
    } catch (err) {
      onNotify(
        'error',
        'Delete failed',
        err instanceof Error ? err.message : 'Failed to delete folder.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteFile = async () => {
    if (!deleteFileTarget) return;
    setSubmitting(true);
    try {
      const b = buckets.find((x) => x.id === deleteFileTarget.bucketId);
      const fld = folders.find((x) => x.id === deleteFileTarget.folderId);
      await deleteFileAndMetadata({
        uid,
        email,
        file: deleteFileTarget,
        bucket: b,
        folder: fld,
      });
      onNotify('info', 'Document deleted', `Removed "${deleteFileTarget.name}".`);
      setDeleteFileTarget(null);
    } catch (err) {
      onNotify(
        'error',
        'Delete failed',
        err instanceof Error ? err.message : 'Failed to delete document.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (file: StoredFile) => {
    setDownloadingId(file.id);
    try {
      await downloadObjectFromCloud({
        storageKey: file.storageKey,
        storageProvider: file.storageProvider,
        downloadUrl: file.downloadUrl,
        fileName: file.name,
      });
    } catch (err) {
      onNotify(
        'error',
        'Download failed',
        err instanceof Error ? err.message : 'Unable to download file.'
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDirectDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (!canManage || !currentBucket || !currentFolder || !e.dataTransfer.files?.length) return;

    const dropped = Array.from(e.dataTransfer.files);
    for (const file of dropped) {
      const check = validateUploadFile(file);
      if (!check.valid) {
        onNotify('error', 'Invalid file', check.error);
        continue;
      }
      try {
        const uploaded = await uploadObjectToCloud({
          file,
          bucketId: currentBucket.id,
          folderId: currentFolder.id,
          format: check.format,
          engine: storageEngine,
          onProgress: () => {},
        });
        await recordUploadedFile({
          uid,
          email,
          bucket: currentBucket,
          folder: currentFolder,
          fileName: file.name,
          format: uploaded.format,
          mimeType: uploaded.mimeType,
          sizeBytes: uploaded.sizeBytes,
          storageKey: uploaded.storageKey,
          storageProvider: uploaded.storageProvider,
          downloadUrl: uploaded.downloadUrl,
        });
        onNotify(
          'success',
          'Document uploaded',
          `"${file.name}" saved to ${currentBucket.name} / ${currentFolder.name}.`
        );
      } catch (err) {
        onNotify(
          'error',
          `Upload failed for ${file.name}`,
          err instanceof Error ? err.message : 'Upload error.'
        );
      }
    }
  };

  if (!currentBucket) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-12 text-center">
        <Database size={28} className="mx-auto text-[#64748B] mb-3" />
        <h1 className="font-display text-lg font-semibold text-[#172554]">No Buckets Available</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Create a bucket in Bucket Storage before organizing folders and files.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Breadcrumb */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-sm">
            <button
              type="button"
              onClick={() => onSelectFolder('')}
              className="inline-flex items-center gap-1.5 text-[#64748B] hover:text-[#172554] font-medium cursor-pointer"
            >
              <Database size={14} className="text-[#2563EB]" />
              <span>{currentBucket.name}</span>
            </button>
            {currentFolder ? (
              <>
                <ChevronRight size={14} className="text-[#64748B]" />
                <span className="font-semibold text-[#172554]">{currentFolder.name}</span>
              </>
            ) : null}
          </nav>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#172554]">
            {currentFolder ? currentFolder.name : currentBucket.name}
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            {currentFolder
              ? `Inside bucket ${currentBucket.name} · ${displayedFiles.length} document(s)`
              : `${currentBucket.description} · ${bucketFolders.length} folder(s)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Switch bucket"
            value={currentBucket.id}
            onChange={(e) => {
              onSelectBucket(e.target.value);
              onSelectFolder('');
            }}
            className="px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#172554] focus:outline-none focus:border-[#2563EB]"
          >
            {buckets.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          {canManage ? (
            <>
              <button
                type="button"
                onClick={handleOpenCreateFolder}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#172554] text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <FolderPlus size={15} />
                Create Folder
              </button>

              <button
                type="button"
                onClick={() => onOpenUploadModal(currentBucket.id, currentFolder?.id)}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#172554] hover:bg-[#1E3A8A] text-white text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload size={15} />
                Upload File
              </button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-xs font-semibold rounded-lg whitespace-nowrap">
              <Lock size={13} />
              View &amp; Download Only
            </span>
          )}
        </div>
      </div>

      {/* Explorer Toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
          />
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder={
              currentFolder
                ? `Search inside ${currentFolder.name}...`
                : `Search folders & files in ${currentBucket.name}...`
            }
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#172554] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#2563EB]"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Sort items by"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="px-2.5 py-1.5 text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#172554] focus:outline-none focus:border-[#2563EB]"
            >
              <option value="name">Sort: Name</option>
              <option value="date">Sort: Date</option>
              <option value="size">Sort: Size</option>
            </select>
            <button
              type="button"
              onClick={() => setSortAsc((prev) => !prev)}
              className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC] cursor-pointer"
              title={sortAsc ? 'Ascending order' : 'Descending order'}
              aria-label="Toggle sort direction"
            >
              <ArrowDownUp size={15} />
            </button>
          </div>

          <div className="flex items-center p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'list' ? 'bg-white text-[#172554] shadow-xs' : 'text-[#64748B]'
              }`}
              aria-label="List view"
              title="List View"
            >
              <ListIcon size={15} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-[#172554] shadow-xs' : 'text-[#64748B]'
              }`}
              aria-label="Grid view"
              title="Grid View"
            >
              <LayoutGrid size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Folder View (when at bucket root) */}
      {!currentFolder ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-sm font-semibold text-[#172554]">
              Folders ({filteredFolders.length})
            </h2>
            {canManage && emptyBucketFoldersCount > 0 ? (
              <button
                type="button"
                onClick={handleFillEmptyFolders}
                disabled={fillingEmpty}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {fillingEmpty ? 'Populating...' : `Fill ${emptyBucketFoldersCount} Empty Folder(s)`}
              </button>
            ) : null}
          </div>

          {filteredFolders.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
              <FolderIcon size={26} className="mx-auto text-[#64748B] mb-2.5" />
              <p className="text-sm font-semibold text-[#172554]">No folders found</p>
              <p className="text-xs text-[#64748B] mt-1">
                {localSearch
                  ? 'Try clearing your search filter.'
                  : canManage
                    ? 'Create a folder in this bucket to begin organizing documents.'
                    : 'No folders are available in this bucket yet.'}
              </p>
              {canManage && !localSearch ? (
                <button
                  type="button"
                  onClick={handleOpenCreateFolder}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#2563EB] text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  <FolderPlus size={14} />
                  Create Folder
                </button>
              ) : null}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredFolders.map((folder) => {
                const folderFiles = files.filter((f) => f.folderId === folder.id);
                const folderBytes = folderFiles.reduce((acc, f) => acc + f.sizeBytes, 0);
                return (
                  <div
                    key={folder.id}
                    className="bg-white border border-[#E2E8F0] hover:border-[#2563EB]/60 rounded-xl p-4 flex flex-col justify-between transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectFolder(folder.id)}
                      className="text-left group cursor-pointer"
                    >
                      <div className={`w-10 h-10 rounded-lg ${bucketTheme.iconBg} flex items-center justify-center mb-3`}>
                        <FolderIcon size={20} />
                      </div>
                      <p className="font-semibold text-sm text-[#172554] group-hover:text-[#2563EB] truncate">
                        {folder.name}
                      </p>
                      <p className="text-xs text-[#64748B] mt-1 font-mono tabular-nums">
                        {folderFiles.length} file{folderFiles.length === 1 ? '' : 's'} ·{' '}
                        {formatBytes(folderBytes)}
                      </p>
                    </button>

                    <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between">
                      <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                        {formatDate(folder.createdAt)}
                      </span>
                      {canManage ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenRenameFolder(folder)}
                            className="p-1.5 rounded-md text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC] cursor-pointer"
                            aria-label={`Rename ${folder.name}`}
                            title="Rename Folder"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteFolderTarget(folder)}
                            className="p-1.5 rounded-md text-[#64748B] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            aria-label={`Delete ${folder.name}`}
                            title="Delete Folder"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectFolder(folder.id)}
                          className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                        >
                          Open
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B]">
                    <th className="py-3 px-5">Folder Name</th>
                    <th className="py-3 px-4 text-right">Files</th>
                    <th className="py-3 px-4 text-right">Storage</th>
                    <th className="py-3 px-4 text-right">Created</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {filteredFolders.map((folder) => {
                    const folderFiles = files.filter((f) => f.folderId === folder.id);
                    const folderBytes = folderFiles.reduce((acc, f) => acc + f.sizeBytes, 0);
                    return (
                      <tr key={folder.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3 px-5">
                          <button
                            type="button"
                            onClick={() => onSelectFolder(folder.id)}
                            className="flex items-center gap-3 text-left group cursor-pointer"
                          >
                            <div className={`w-8 h-8 rounded-md ${bucketTheme.iconBg} flex items-center justify-center shrink-0`}>
                              <FolderIcon size={16} />
                            </div>
                            <span className="font-medium text-[#172554] group-hover:text-[#2563EB]">
                              {folder.name}
                            </span>
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#64748B]">
                          {folderFiles.length}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#64748B]">
                          {formatBytes(folderBytes)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#64748B]">
                          {formatDate(folder.createdAt)}
                        </td>
                        <td className="py-3 px-5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onSelectFolder(folder.id)}
                              className="px-2.5 py-1 text-xs font-medium text-[#2563EB] hover:bg-[#DBEAFE]/60 rounded-md cursor-pointer"
                            >
                              Open
                            </button>
                            {canManage ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenRenameFolder(folder)}
                                  className="p-1.5 rounded-md text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC] cursor-pointer"
                                  aria-label={`Rename ${folder.name}`}
                                >
                                  <Edit3 size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteFolderTarget(folder)}
                                  className="p-1.5 rounded-md text-[#64748B] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                  aria-label={`Delete ${folder.name}`}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* If searching at bucket root, also show matching files inside this bucket */}
          {localSearch.trim() && displayedFiles.length > 0 ? (
            <div className="pt-2 space-y-3">
              <h2 className="font-display text-sm font-semibold text-[#172554]">
                Matching Files in {currentBucket.name} ({displayedFiles.length})
              </h2>
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B]">
                      <th className="py-3 px-5">File Name</th>
                      <th className="py-3 px-4">Folder</th>
                      <th className="py-3 px-4 text-right">Size</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-sm">
                    {displayedFiles.map((file) => (
                      <tr key={file.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-5">
                          <button
                            type="button"
                            onClick={() => onPreviewFile(file)}
                            className="flex items-center gap-3 text-left group cursor-pointer"
                          >
                            <FileTypeIcon format={file.format} size="sm" />
                            <span className="font-medium text-[#172554] group-hover:text-[#2563EB]">
                              {file.name}
                            </span>
                          </button>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#64748B]">{file.folderName}</td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#64748B]">
                          {formatBytes(file.sizeBytes)}
                        </td>
                        <td className="py-3 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onPreviewFile(file)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#2563EB] bg-[#DBEAFE]/60 hover:bg-[#DBEAFE] rounded-md cursor-pointer"
                            >
                              <Eye size={13} />
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownload(file)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#172554] border border-[#E2E8F0] rounded-md hover:bg-[#F8FAFC] cursor-pointer"
                            >
                              <Download size={13} />
                              Download
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </section>
      ) : (
        /* Files View inside Selected Folder */
        <section
          onDragOver={(e) => {
            if (!canManage) return;
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDirectDrop}
          className={`space-y-4 rounded-xl transition-colors ${
            canManage && isDraggingFile ? 'ring-2 ring-[#2563EB] bg-[#DBEAFE]/20 p-2' : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onSelectFolder('')}
              className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              ← Back to {currentBucket.name} folders
            </button>
            <span className="text-xs text-[#64748B]">
              {canManage
                ? 'Tip: Drag and drop PDF, DOCX, XLSX, or JPG files directly here'
                : 'Akses Pengguna: klik View untuk membaca atau Download untuk menyimpan dokumen'}
            </span>
          </div>

          {displayedFiles.length === 0 ? (
            <div className="bg-white border-2 border-dashed border-[#E2E8F0] rounded-xl p-12 text-center">
              <div className="w-12 h-12 rounded-xl bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center mx-auto mb-3">
                <Upload size={22} />
              </div>
              <p className="text-sm font-semibold text-[#172554]">
                {localSearch ? 'No matching files in this folder' : 'This folder is empty'}
              </p>
              <p className="text-xs text-[#64748B] mt-1 max-w-sm mx-auto">
                {canManage
                  ? 'Drop PDF, DOCX, XLSX, or JPG documents here or use the Upload File button.'
                  : 'Belum ada dokumen di folder ini.'}
              </p>
              {canManage ? (
                <button
                  type="button"
                  onClick={() => onOpenUploadModal(currentBucket.id, currentFolder.id)}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium rounded-lg transition-colors cursor-pointer"
                >
                  <Upload size={14} />
                  Upload File to {currentFolder.name}
                </button>
              ) : null}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {displayedFiles.map((file) => {
                const isHighlighted = highlightedFileId === file.id;
                return (
                  <div
                    key={file.id}
                    className={`bg-white border rounded-xl p-4 flex flex-col justify-between transition-colors ${
                      isHighlighted
                        ? 'border-[#2563EB] ring-2 ring-[#DBEAFE]'
                        : 'border-[#E2E8F0] hover:border-[#2563EB]/50'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <FileTypeIcon format={file.format} size="lg" />
                        <span className="text-[11px] font-mono text-[#64748B]">
                          {file.format}
                        </span>
                      </div>
                      <p
                        className="text-sm font-semibold text-[#172554] truncate"
                        title={file.name}
                      >
                        {file.name}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-[#64748B] mt-1">
                        {formatBytes(file.sizeBytes)} · {formatDate(file.createdAt)}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPreviewFile(file)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2563EB] bg-[#DBEAFE]/60 hover:bg-[#DBEAFE] rounded-md cursor-pointer"
                        >
                          <Eye size={13} />
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(file)}
                          disabled={downloadingId === file.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#172554] bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#DBEAFE]/50 rounded-md cursor-pointer disabled:opacity-50"
                        >
                          <Download size={13} />
                          {downloadingId === file.id ? '...' : 'Download'}
                        </button>
                      </div>
                      {canManage ? (
                        <button
                          type="button"
                          onClick={() => setDeleteFileTarget(file)}
                          className="p-1.5 rounded-md text-[#64748B] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          aria-label={`Delete ${file.name}`}
                          title="Delete Document"
                        >
                          <Trash2 size={15} />
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B]">
                      <th className="py-3 px-5">File Name</th>
                      <th className="py-3 px-4">Format</th>
                      <th className="py-3 px-4 text-right">Size</th>
                      <th className="py-3 px-4 text-right">Upload Date</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-sm">
                    {displayedFiles.map((file) => {
                      const isHighlighted = highlightedFileId === file.id;
                      return (
                        <tr
                          key={file.id}
                          className={
                            isHighlighted ? 'bg-[#DBEAFE]/40' : 'hover:bg-[#F8FAFC] transition-colors'
                          }
                        >
                          <td className="py-3 px-5">
                            <button
                              type="button"
                              onClick={() => onPreviewFile(file)}
                              className="flex items-center gap-3 text-left group cursor-pointer"
                            >
                              <FileTypeIcon format={file.format} size="sm" />
                              <span className="font-medium text-[#172554] group-hover:text-[#2563EB] break-all">
                                {file.name}
                              </span>
                            </button>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#64748B]">
                            {file.format}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#64748B]">
                            {formatBytes(file.sizeBytes)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#64748B] whitespace-nowrap">
                            {formatDate(file.createdAt)}
                          </td>
                          <td className="py-3 px-5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onPreviewFile(file)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2563EB] bg-[#DBEAFE]/60 hover:bg-[#DBEAFE] rounded-md cursor-pointer"
                              >
                                <Eye size={13} />
                                View
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownload(file)}
                                disabled={downloadingId === file.id}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#172554] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-md cursor-pointer disabled:opacity-50"
                              >
                                <Download size={13} />
                                {downloadingId === file.id ? '...' : 'Download'}
                              </button>
                              {canManage ? (
                                <button
                                  type="button"
                                  onClick={() => setDeleteFileTarget(file)}
                                  className="p-1.5 rounded-md text-[#64748B] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                  aria-label={`Delete ${file.name}`}
                                >
                                  <Trash2 size={15} />
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Create / Rename Folder Modal */}
      {(createFolderOpen || renameFolderTarget) ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172554]/40 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#172554]">
                {renameFolderTarget ? 'Rename Folder' : 'Create New Folder'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  if (!submitting) {
                    setCreateFolderOpen(false);
                    setRenameFolderTarget(null);
                  }
                }}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC] cursor-pointer"
                aria-label="Close folder modal"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={renameFolderTarget ? handleRenameFolderSubmit : handleCreateFolderSubmit}
              className="p-6 space-y-4"
            >
              {folderError ? (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {folderError}
                </div>
              ) : null}

              <div>
                <label htmlFor="folder-name-input" className="block text-xs font-semibold text-[#172554] mb-1.5">
                  Folder Name (in {currentBucket.name})
                </label>
                <input
                  id="folder-name-input"
                  type="text"
                  required
                  value={folderNameInput}
                  onChange={(e) => setFolderNameInput(e.target.value)}
                  placeholder="e.g. Skripsi_2026"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#172554] focus:outline-none focus:border-[#2563EB]"
                />
                <p className="mt-1 text-[11px] text-[#64748B]">
                  Letters, numbers, underscores, hyphens, and spaces allowed.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setCreateFolderOpen(false);
                    setRenameFolderTarget(null);
                  }}
                  className="px-4 py-2 text-sm font-medium text-[#172554] bg-white border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : renameFolderTarget ? 'Rename Folder' : 'Create Folder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Delete Folder Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteFolderTarget)}
        title={`Delete folder "${deleteFolderTarget?.name || ''}"?`}
        description={`This will permanently remove the folder and ${
          deleteFolderTarget ? files.filter((f) => f.folderId === deleteFolderTarget.id).length : 0
        } document(s) inside it.`}
        confirmLabel="Delete Folder"
        loading={submitting}
        onCancel={() => setDeleteFolderTarget(null)}
        onConfirm={handleConfirmDeleteFolder}
      />

      {/* Delete File Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteFileTarget)}
        title={`Delete "${deleteFileTarget?.name || ''}"?`}
        description="This document will be permanently deleted from cloud object storage and Firestore metadata."
        confirmLabel="Delete File"
        loading={submitting}
        onCancel={() => setDeleteFileTarget(null)}
        onConfirm={handleConfirmDeleteFile}
      />
    </div>
  );
};
