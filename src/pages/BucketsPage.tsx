import {
  Database,
  Edit3,
  FolderOpen,
  Info,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import React, {useState} from 'react';
import {ConfirmDialog} from '../components/ConfirmDialog';
import {createBucket, deleteBucketCascade, renameBucket} from '../services/firestoreService';
import type {Bucket, Folder, StoredFile} from '../types/storage';
import {getBucketPastelTheme} from '../utils/bucketTheme';
import {formatBytes, formatDate, validateBucketName} from '../utils/formatters';

interface BucketsPageProps {
  uid: string;
  email: string;
  buckets: Bucket[];
  folders: Folder[];
  files: StoredFile[];
  canManage: boolean;
  onOpenBucket: (bucketId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const BucketsPage: React.FC<BucketsPageProps> = ({
  uid,
  email,
  buckets,
  folders,
  files,
  canManage,
  onOpenBucket,
  onNotify,
}) => {
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Bucket | null>(null);
  const [detailTarget, setDetailTarget] = useState<Bucket | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Bucket | null>(null);

  const [bucketName, setBucketName] = useState('');
  const [bucketDesc, setBucketDesc] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const openCreateModal = () => {
    setBucketName('');
    setBucketDesc('');
    setFormError(null);
    setCreateOpen(true);
  };

  const openEditModal = (bucket: Bucket) => {
    setBucketName(bucket.name);
    setBucketDesc(bucket.description);
    setFormError(null);
    setEditTarget(bucket);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = bucketName.trim().toLowerCase();
    const nameErr = validateBucketName(normalized);
    if (nameErr) {
      setFormError(nameErr);
      return;
    }
    if (buckets.some((b) => b.name.toLowerCase() === normalized)) {
      setFormError(`Bucket "${normalized}" already exists. Bucket names must be unique.`);
      return;
    }

    setSubmitting(true);
    try {
      await createBucket(uid, email, normalized, bucketDesc);
      onNotify('success', 'Bucket created', `"${normalized}" is ready for folders and documents.`);
      setCreateOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create bucket.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const normalized = bucketName.trim().toLowerCase();
    const nameErr = validateBucketName(normalized);
    if (nameErr) {
      setFormError(nameErr);
      return;
    }
    if (buckets.some((b) => b.id !== editTarget.id && b.name.toLowerCase() === normalized)) {
      setFormError(`Bucket "${normalized}" already exists. Bucket names must be unique.`);
      return;
    }

    setSubmitting(true);
    try {
      const childFolders = folders.filter((f) => f.bucketId === editTarget.id);
      const childFiles = files.filter((f) => f.bucketId === editTarget.id);
      await renameBucket(uid, email, editTarget, normalized, bucketDesc, childFolders, childFiles);
      onNotify('success', 'Bucket updated', `Saved changes for "${normalized}".`);
      setEditTarget(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update bucket.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      const childFolders = folders.filter((f) => f.bucketId === deleteTarget.id);
      const childFiles = files.filter((f) => f.bucketId === deleteTarget.id);
      await deleteBucketCascade(uid, email, deleteTarget, childFolders, childFiles);
      onNotify(
        'info',
        'Bucket deleted',
        `Removed "${deleteTarget.name}" and ${childFiles.length} stored document(s).`
      );
      setDeleteTarget(null);
    } catch (err) {
      onNotify(
        'error',
        'Delete failed',
        err instanceof Error ? err.message : 'Unable to delete bucket.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172554]">Bucket Storage</h1>
          <p className="text-sm text-[#64748B] mt-1">
            {canManage
              ? 'Create, inspect, rename, and manage cloud storage buckets for academic categories.'
              : 'Browse cloud storage buckets and open folders to view or download documents.'}
          </p>
        </div>
        {canManage ? (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#172554] hover:bg-[#1E3A8A] text-white text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <Plus size={16} />
            Create New Bucket
          </button>
        ) : null}
      </div>

      {/* Buckets Grid */}
      {buckets.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-12 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center mx-auto mb-3">
            <Database size={22} />
          </div>
          <h2 className="font-display text-base font-semibold text-[#172554]">No buckets found</h2>
          <p className="text-xs text-[#64748B] mt-1 max-w-sm mx-auto">
            {canManage
              ? 'Create a cloud storage bucket to organize folders and academic documents.'
              : 'Academic buckets managed by Admin / Dosen will appear here.'}
          </p>
          {canManage ? (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium rounded-lg transition-colors cursor-pointer"
            >
              <Plus size={14} />
              Create First Bucket
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {buckets.map((bucket, idx) => {
            const bucketFolderCount = folders.filter((f) => f.bucketId === bucket.id).length;
            const bucketFiles = files.filter((f) => f.bucketId === bucket.id);
            const bucketBytes = bucketFiles.reduce((acc, f) => acc + f.sizeBytes, 0);
            const theme = getBucketPastelTheme(bucket.name, idx);

            return (
              <article
                key={bucket.id}
                className={`bg-white border ${theme.borderHex} rounded-xl p-5 flex flex-col justify-between hover:shadow-xs transition-all`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-lg ${theme.iconBg} flex items-center justify-center shrink-0`}>
                        <Database size={18} />
                      </div>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenBucket(bucket.id)}
                          className="font-display text-base font-semibold text-[#172554] hover:text-[#2563EB] truncate block text-left cursor-pointer"
                        >
                          {bucket.name}
                        </button>
                        <p className="text-[11px] font-mono text-[#64748B] truncate">
                          ID: {bucket.id}
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-[#64748B] leading-relaxed min-h-[40px]">
                    {bucket.description || 'No description provided.'}
                  </p>

                  {/* Metrics */}
                  <div className="mt-4 pt-4 border-t border-[#E2E8F0] grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="block text-[#64748B]">Folders</span>
                      <span className="font-mono font-semibold tabular-nums text-[#172554] mt-0.5 block">
                        {bucketFolderCount}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#64748B]">Files</span>
                      <span className="font-mono font-semibold tabular-nums text-[#172554] mt-0.5 block">
                        {bucketFiles.length}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#64748B]">Storage</span>
                      <span className="font-mono font-semibold tabular-nums text-[#172554] mt-0.5 block">
                        {formatBytes(bucketBytes)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-5 pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                    {formatDate(bucket.createdAt)}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenBucket(bucket.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium ${theme.iconBg} rounded-md transition-colors cursor-pointer`}
                    >
                      <FolderOpen size={13} />
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTarget(bucket)}
                      className="p-1.5 rounded-md text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      aria-label={`View details for ${bucket.name}`}
                      title="Bucket Details"
                    >
                      <Info size={15} />
                    </button>
                    {canManage ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(bucket)}
                          className="p-1.5 rounded-md text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                          aria-label={`Rename ${bucket.name}`}
                          title="Rename Bucket"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(bucket)}
                          className="p-1.5 rounded-md text-[#64748B] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          aria-label={`Delete ${bucket.name}`}
                          title="Delete Bucket"
                        >
                          <Trash2 size={15} />
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Rename Bucket Modal */}
      {(createOpen || editTarget) ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172554]/40 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#172554]">
                {editTarget ? 'Rename & Update Bucket' : 'Create New Bucket'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  if (!submitting) {
                    setCreateOpen(false);
                    setEditTarget(null);
                  }
                }}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC] cursor-pointer"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={editTarget ? handleEditSubmit : handleCreateSubmit} className="p-6 space-y-4">
              {formError ? (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              ) : null}

              <div>
                <label htmlFor="bucket-name-input" className="block text-xs font-semibold text-[#172554] mb-1.5">
                  Bucket Name (unique slug)
                </label>
                <input
                  id="bucket-name-input"
                  type="text"
                  required
                  value={bucketName}
                  onChange={(e) => setBucketName(e.target.value)}
                  placeholder="e.g. bucket-penelitian"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#172554] focus:outline-none focus:border-[#2563EB]"
                />
                <p className="mt-1 text-[11px] text-[#64748B]">
                  Lowercase letters, digits, and hyphens only (3–64 characters).
                </p>
              </div>

              <div>
                <label htmlFor="bucket-desc-input" className="block text-xs font-semibold text-[#172554] mb-1.5">
                  Description
                </label>
                <textarea
                  id="bucket-desc-input"
                  rows={3}
                  value={bucketDesc}
                  onChange={(e) => setBucketDesc(e.target.value)}
                  placeholder="Describe the academic document category stored in this bucket..."
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#172554] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setCreateOpen(false);
                    setEditTarget(null);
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
                  {submitting ? 'Saving...' : editTarget ? 'Save Changes' : 'Create Bucket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Bucket Details Modal */}
      {detailTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172554]/40 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#172554]">Bucket Details</h2>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC] cursor-pointer"
                aria-label="Close details"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-3.5 text-sm">
              <div className="flex justify-between gap-4 border-b border-[#E2E8F0] pb-2.5">
                <span className="text-[#64748B]">Bucket Name</span>
                <span className="font-semibold text-[#172554]">{detailTarget.name}</span>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E2E8F0] pb-2.5">
                <span className="text-[#64748B]">Unique Identifier</span>
                <span className="font-mono text-xs text-[#172554]">{detailTarget.id}</span>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E2E8F0] pb-2.5">
                <span className="text-[#64748B]">Created Date</span>
                <span className="font-mono text-xs tabular-nums text-[#172554]">
                  {formatDate(detailTarget.createdAt)}
                </span>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E2E8F0] pb-2.5">
                <span className="text-[#64748B]">Folder Count</span>
                <span className="font-mono tabular-nums text-[#172554]">
                  {folders.filter((f) => f.bucketId === detailTarget.id).length}
                </span>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E2E8F0] pb-2.5">
                <span className="text-[#64748B]">File Count</span>
                <span className="font-mono tabular-nums text-[#172554]">
                  {files.filter((f) => f.bucketId === detailTarget.id).length}
                </span>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E2E8F0] pb-2.5">
                <span className="text-[#64748B]">Storage Used</span>
                <span className="font-mono tabular-nums text-[#172554]">
                  {formatBytes(
                    files
                      .filter((f) => f.bucketId === detailTarget.id)
                      .reduce((acc, f) => acc + f.sizeBytes, 0)
                  )}
                </span>
              </div>
              <div>
                <span className="block text-[#64748B] mb-1">Description</span>
                <p className="text-[#172554] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 text-xs leading-relaxed">
                  {detailTarget.description || 'No description provided.'}
                </p>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="px-4 py-2 text-sm font-medium text-[#172554] bg-white border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = detailTarget.id;
                  setDetailTarget(null);
                  onOpenBucket(id);
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
              >
                Explore Bucket
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Delete Bucket Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.name || ''}"?`}
        description={`Deleting this bucket will permanently remove ${
          deleteTarget ? folders.filter((f) => f.bucketId === deleteTarget.id).length : 0
        } folder(s) and ${
          deleteTarget ? files.filter((f) => f.bucketId === deleteTarget.id).length : 0
        } stored document(s) from both Firestore and object storage. This action cannot be undone.`}
        confirmLabel="Delete Bucket"
        loading={submitting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
