import {CheckCircle2, AlertCircle, UploadCloud, X, Trash2} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {recordUploadedFile} from '../services/firestoreService';
import {uploadObjectToCloud} from '../services/storageService';
import type {Bucket, FileFormat, Folder, StorageEngine} from '../types/storage';
import {formatBytes, validateUploadFile} from '../utils/formatters';
import {FileTypeIcon} from './FileTypeIcon';

interface QueuedFileItem {
  id: string;
  file: File;
  format: FileFormat;
  progress: number;
  status: 'queued' | 'uploading' | 'completed' | 'error';
  errorMessage?: string;
}

interface UploadModalProps {
  open: boolean;
  uid: string;
  email: string;
  buckets: Bucket[];
  folders: Folder[];
  defaultBucketId?: string;
  defaultFolderId?: string;
  storageEngine: StorageEngine;
  onClose: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const UploadModal: React.FC<UploadModalProps> = ({
  open,
  uid,
  email,
  buckets,
  folders,
  defaultBucketId,
  defaultFolderId,
  storageEngine,
  onClose,
  onNotify,
}) => {
  const [selectedBucketId, setSelectedBucketId] = useState<string>('');
  const [selectedFolderId, setSelectedFolderId] = useState<string>('');
  const [queue, setQueue] = useState<QueuedFileItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const availableFolders = useMemo(
    () => folders.filter((f) => f.bucketId === selectedBucketId),
    [folders, selectedBucketId]
  );

  useEffect(() => {
    if (!open) return;
    const initialBucket =
      buckets.find((b) => b.id === defaultBucketId)?.id || buckets[0]?.id || '';
    setSelectedBucketId(initialBucket);
  }, [open, defaultBucketId, buckets]);

  useEffect(() => {
    if (!open) return;
    if (defaultFolderId && availableFolders.some((f) => f.id === defaultFolderId)) {
      setSelectedFolderId(defaultFolderId);
    } else if (availableFolders.length > 0) {
      if (!availableFolders.some((f) => f.id === selectedFolderId)) {
        setSelectedFolderId(availableFolders[0].id);
      }
    } else {
      setSelectedFolderId('');
    }
  }, [open, availableFolders, defaultFolderId, selectedFolderId]);

  if (!open) return null;

  const enqueueFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    const nextItems: QueuedFileItem[] = [];

    for (const file of incoming) {
      const check = validateUploadFile(file);
      if (!check.valid) {
        onNotify('error', 'Unsupported or invalid file', check.error);
        continue;
      }
      nextItems.push({
        id: `${file.name}_${file.size}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        file,
        format: check.format,
        progress: 0,
        status: 'queued',
      });
    }

    if (nextItems.length > 0) {
      setQueue((prev) => [...prev, ...nextItems]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      enqueueFiles(e.dataTransfer.files);
    }
  };

  const removeQueueItem = (id: string) => {
    if (isUploading) return;
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleStartUpload = async () => {
    const bucket = buckets.find((b) => b.id === selectedBucketId);
    const folder = availableFolders.find((f) => f.id === selectedFolderId);

    if (!bucket) {
      onNotify('error', 'Select a bucket', 'Please choose a destination bucket first.');
      return;
    }
    if (!folder) {
      onNotify(
        'error',
        'Select a folder',
        'The chosen bucket has no folders yet. Create a folder before uploading.'
      );
      return;
    }

    const pending = queue.filter((q) => q.status === 'queued' || q.status === 'error');
    if (pending.length === 0) return;

    setIsUploading(true);
    let successCount = 0;

    for (const item of pending) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id ? {...q, status: 'uploading', progress: 5, errorMessage: undefined} : q
        )
      );

      try {
        const uploaded = await uploadObjectToCloud({
          file: item.file,
          bucketId: bucket.id,
          folderId: folder.id,
          format: item.format,
          engine: storageEngine,
          onProgress: (pct) => {
            setQueue((prev) =>
              prev.map((q) => (q.id === item.id ? {...q, progress: pct} : q))
            );
          },
        });

        await recordUploadedFile({
          uid,
          email,
          bucket,
          folder,
          fileName: item.file.name,
          format: uploaded.format,
          mimeType: uploaded.mimeType,
          sizeBytes: uploaded.sizeBytes,
          storageKey: uploaded.storageKey,
          storageProvider: uploaded.storageProvider,
          downloadUrl: uploaded.downloadUrl,
        });

        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? {...q, status: 'completed', progress: 100} : q))
        );
        successCount += 1;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Upload failed.';
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? {...q, status: 'error', errorMessage: message} : q
          )
        );
        onNotify('error', `Failed to upload ${item.file.name}`, message);
      }
    }

    setIsUploading(false);
    if (successCount > 0) {
      onNotify(
        'success',
        `${successCount} document${successCount > 1 ? 's' : ''} uploaded`,
        `Stored in ${bucket.name} / ${folder.name}`
      );
    }
  };

  const handleClose = () => {
    if (isUploading) return;
    setQueue([]);
    onClose();
  };

  const hasQueued = queue.some((q) => q.status === 'queued' || q.status === 'error');
  const allCompleted = queue.length > 0 && queue.every((q) => q.status === 'completed');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#172554]/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div>
            <h2 id="upload-modal-title" className="font-display text-lg font-semibold text-[#172554]">
              Upload Academic Documents
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Supported formats: PDF, DOCX, XLSX, JPG · Max 25 MB per file
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isUploading}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-50"
            aria-label="Close upload modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Destination Bucket & Folder */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="upload-bucket" className="block text-xs font-semibold text-[#172554] mb-1.5">
                Destination Bucket
              </label>
              <select
                id="upload-bucket"
                value={selectedBucketId}
                disabled={isUploading}
                onChange={(e) => setSelectedBucketId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#172554] focus:outline-none focus:border-[#2563EB]"
              >
                {buckets.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="upload-folder" className="block text-xs font-semibold text-[#172554] mb-1.5">
                Destination Folder
              </label>
              <select
                id="upload-folder"
                value={selectedFolderId}
                disabled={isUploading || availableFolders.length === 0}
                onChange={(e) => setSelectedFolderId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#172554] focus:outline-none focus:border-[#2563EB] disabled:bg-[#F8FAFC]"
              >
                {availableFolders.length === 0 ? (
                  <option value="">No folders in this bucket</option>
                ) : (
                  availableFolders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Drag and Drop Area */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
              isDragging
                ? 'border-[#2563EB] bg-[#DBEAFE]/40'
                : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#2563EB]/60'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.xlsx,.jpg,.jpeg"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  enqueueFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <div className="w-11 h-11 rounded-lg bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center mx-auto mb-3">
              <UploadCloud size={22} />
            </div>
            <p className="text-sm font-medium text-[#172554]">
              Drag and drop documents here, or{' '}
              <button
                type="button"
                disabled={isUploading}
                onClick={() => inputRef.current?.click()}
                className="text-[#2563EB] hover:underline font-semibold cursor-pointer"
              >
                browse files
              </button>
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Accepts PDF, DOCX, XLSX, and JPG up to 25 MB each
            </p>
          </div>

          {/* Queue List */}
          {queue.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-[#172554]">
                Upload Queue ({queue.length})
              </p>
              <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg bg-white">
                {queue.map((item) => (
                  <div key={item.id} className="p-3 flex items-center gap-3">
                    <FileTypeIcon format={item.format} size="sm" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-[#172554] truncate">
                          {item.file.name}
                        </p>
                        <span className="text-xs font-mono tabular-nums text-[#64748B] shrink-0">
                          {formatBytes(item.file.size)}
                        </span>
                      </div>

                      {/* Progress bar */}
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="flex-1 h-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-150 ${
                              item.status === 'error'
                                ? 'bg-red-600'
                                : item.status === 'completed'
                                  ? 'bg-emerald-600'
                                  : 'bg-[#2563EB]'
                            }`}
                            style={{width: `${item.progress}%`}}
                          />
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-[#64748B] w-10 text-right">
                          {item.progress}%
                        </span>
                      </div>

                      {item.errorMessage ? (
                        <p className="text-[11px] text-red-600 mt-1">{item.errorMessage}</p>
                      ) : null}
                    </div>

                    <div className="shrink-0">
                      {item.status === 'completed' ? (
                        <CheckCircle2 size={18} className="text-emerald-600" />
                      ) : item.status === 'error' ? (
                        <AlertCircle size={18} className="text-red-600" />
                      ) : (
                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => removeQueueItem(item.id)}
                          className="p-1.5 rounded-md text-[#64748B] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40"
                          aria-label={`Remove ${item.file.name}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="px-6 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-3">
          <span className="text-xs text-[#64748B]">
            Engine: {storageEngine === 'firebase-storage' ? 'Firebase Cloud Storage' : 'Cloud Object Storage API'}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={isUploading}
              className="px-4 py-2 text-sm font-medium text-[#172554] bg-white border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-50"
            >
              {allCompleted ? 'Done' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={handleStartUpload}
              disabled={isUploading || !hasQueued || !selectedBucketId || !selectedFolderId}
              className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {isUploading ? 'Uploading...' : 'Upload Documents'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
