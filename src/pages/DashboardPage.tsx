import {
  Activity as ActivityIcon,
  ArrowUpRight,
  Database,
  Download,
  Eye,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Trash2,
  Upload,
} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {CloudVault3D} from '../components/CloudVault3D';
import {FileTypeIcon} from '../components/FileTypeIcon';
import {downloadObjectFromCloud} from '../services/storageService';
import type {Activity, Bucket, FileFormat, Folder as FolderType, NavRoute, StoredFile} from '../types/storage';
import {getBucketPastelTheme} from '../utils/bucketTheme';
import {formatBytes, formatDate, formatRelativeTime} from '../utils/formatters';

interface DashboardPageProps {
  bucketsCount: number;
  foldersCount: number;
  files: StoredFile[];
  buckets: Bucket[];
  folders: FolderType[];
  activities: Activity[];
  totalUsedBytes: number;
  loading: boolean;
  canManage: boolean;
  onNavigate: (route: NavRoute) => void;
  onOpenLocation: (bucketId: string, folderId?: string, highlightFileId?: string) => void;
  onOpenUploadModal: () => void;
  onPreviewFile: (file: StoredFile) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const FORMAT_COLORS: Record<FileFormat, {bar: string; label: string}> = {
  PDF: {bar: 'bg-[#FDA4AF]', label: 'PDF'},
  DOCX: {bar: 'bg-[#93C5FD]', label: 'DOCX'},
  XLSX: {bar: 'bg-[#6EE7B7]', label: 'XLSX'},
  JPG: {bar: 'bg-[#FCD34D]', label: 'JPG'},
};

export const DashboardPage: React.FC<DashboardPageProps> = ({
  bucketsCount,
  foldersCount,
  files,
  buckets,
  folders,
  activities,
  totalUsedBytes,
  loading,
  canManage,
  onNavigate,
  onOpenLocation,
  onOpenUploadModal,
  onPreviewFile,
  onNotify,
}) => {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const recentFiles = files.slice(0, 6);
  const recentActivities = activities.slice(0, 7);

  const formatBreakdown = useMemo(() => {
    const formats: FileFormat[] = ['PDF', 'DOCX', 'XLSX', 'JPG'];
    return formats.map((fmt) => {
      const matching = files.filter((f) => f.format === fmt);
      const bytes = matching.reduce((acc, f) => acc + f.sizeBytes, 0);
      return {
        format: fmt,
        count: matching.length,
        bytes,
        pct: files.length > 0 ? Math.round((matching.length / files.length) * 100) : 0,
      };
    });
  }, [files]);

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
        err instanceof Error ? err.message : 'Unable to download document.'
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const renderActivityIcon = (action: Activity['action']) => {
    switch (action) {
      case 'file_uploaded':
        return <Upload size={14} className="text-[#2563EB]" />;
      case 'file_deleted':
      case 'folder_deleted':
      case 'bucket_deleted':
        return <Trash2 size={14} className="text-red-600" />;
      case 'folder_created':
      case 'folder_renamed':
        return <FolderPlus size={14} className="text-emerald-600" />;
      case 'bucket_created':
      case 'bucket_renamed':
      case 'workspace_initialized':
        return <Database size={14} className="text-[#172554]" />;
      default:
        return <ActivityIcon size={14} className="text-[#64748B]" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Interactive 3D Cloud Vault Hero Viewport */}
      <CloudVault3D
        buckets={buckets}
        folders={folders}
        files={files}
        canManage={canManage}
        onOpenBucket={(bucketId) => onOpenLocation(bucketId)}
        onOpenUploadModal={onOpenUploadModal}
      />

      {/* 4 Statistic Cards */}
      <section aria-label="Storage statistics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Buckets',
            value: bucketsCount,
            helper: 'Active storage buckets',
            icon: Database,
            iconTint: 'bg-[#DBEAFE] text-[#1D4ED8]',
            onClick: () => onNavigate(canManage ? 'buckets' : 'file-manager'),
          },
          {
            label: 'Total Folders',
            value: foldersCount,
            helper: 'Organized directories',
            icon: Folder,
            iconTint: 'bg-[#EDE9FE] text-[#6D28D9]',
            onClick: () => onNavigate('file-manager'),
          },
          {
            label: 'Total Files',
            value: files.length,
            helper: 'PDF, DOCX, XLSX, JPG',
            icon: FileText,
            iconTint: 'bg-[#D1FAE5] text-[#047857]',
            onClick: () => onNavigate('search'),
          },
          {
            label: 'Storage Used',
            value: formatBytes(totalUsedBytes),
            helper: 'Across all buckets',
            icon: HardDrive,
            iconTint: 'bg-[#FFEDD5] text-[#C2410C]',
            onClick: () => onNavigate('settings'),
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <button
              key={stat.label}
              type="button"
              onClick={stat.onClick}
              className="text-left bg-white border border-[#E2E8F0] hover:border-[#93C5FD] rounded-xl p-5 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[#64748B]">{stat.label}</span>
                <div className={`w-8 h-8 rounded-lg ${stat.iconTint} flex items-center justify-center shrink-0`}>
                  <Icon size={16} />
                </div>
              </div>
              <p className="mt-3 font-display text-2xl font-bold text-[#172554] tabular-nums">
                {loading ? '—' : stat.value}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">{stat.helper}</p>
            </button>
          );
        })}
      </section>

      {/* Bucket Capacity & Format Distribution */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#172554]">
                Bucket Storage Distribution
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Live document count and storage footprint per bucket
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(canManage ? 'buckets' : 'file-manager')}
              className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              {canManage ? 'Manage Buckets' : 'Browse Folders'}
            </button>
          </div>

          <div className="space-y-3.5">
            {buckets.map((b, idx) => {
              const bFiles = files.filter((f) => f.bucketId === b.id);
              const bBytes = bFiles.reduce((acc, f) => acc + f.sizeBytes, 0);
              const sharePct = totalUsedBytes > 0 ? Math.round((bBytes / totalUsedBytes) * 100) : 0;
              const theme = getBucketPastelTheme(b.name, idx);

              return (
                <div key={b.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenLocation(b.id)}
                      className="inline-flex items-center gap-2 font-semibold text-[#172554] hover:text-[#2563EB] cursor-pointer truncate"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{backgroundColor: theme.accentHex}}
                      />
                      {b.name}
                    </button>
                    <span className="font-mono tabular-nums text-[#64748B] shrink-0">
                      {bFiles.length} file{bFiles.length === 1 ? '' : 's'} · {formatBytes(bBytes)}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-full overflow-hidden">
                    <div
                      className={`h-full ${theme.barBg} transition-all duration-300`}
                      style={{width: `${Math.max(bFiles.length > 0 ? 4 : 0, sharePct)}%`}}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#172554]">
              Document Format Breakdown
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5 mb-4">
              Academic file distribution across supported formats
            </p>

            <div className="space-y-3">
              {formatBreakdown.map((item) => (
                <div key={item.format} className="flex items-center gap-3">
                  <FileTypeIcon format={item.format} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-[#172554]">
                        {FORMAT_COLORS[item.format].label}
                      </span>
                      <span className="font-mono tabular-nums text-[#64748B]">
                        {item.count} ({formatBytes(item.bytes)})
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-full overflow-hidden">
                      <div
                        className={`h-full ${FORMAT_COLORS[item.format].bar}`}
                        style={{width: `${Math.max(item.count > 0 ? 5 : 0, item.pct)}%`}}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="mt-5 pt-4 border-t border-[#E2E8F0] text-xs text-[#64748B]">
            Click any 3D bucket pod above to inspect contents or double-click to open in File Manager.
          </p>
        </div>
      </section>

      {/* Recent Files + Recent Activities */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Recent Files */}
        <section className="xl:col-span-8 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#172554]">Recent Files</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Latest academic documents stored across your buckets
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('file-manager')}
              className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer whitespace-nowrap"
            >
              Open File Manager
            </button>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="h-10 bg-[#F8FAFC] rounded-lg animate-pulse" />
              ))}
            </div>
          ) : recentFiles.length === 0 ? (
            <div className="p-10 text-center flex-1 flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#64748B] flex items-center justify-center mb-3">
                <FileText size={22} />
              </div>
              <p className="text-sm font-semibold text-[#172554]">No documents available yet</p>
              <p className="text-xs text-[#64748B] mt-1 max-w-sm">
                {canManage
                  ? 'Upload PDF, DOCX, XLSX, or JPG files into any academic bucket to see them tracked here.'
                  : 'Academic documents uploaded by Admin / Dosen will appear here for viewing and download.'}
              </p>
              {canManage ? (
                <button
                  type="button"
                  onClick={onOpenUploadModal}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium rounded-lg transition-colors cursor-pointer"
                >
                  <Upload size={14} />
                  Upload First Document
                </button>
              ) : null}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B]">
                    <th className="py-3 px-5">File Name</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Bucket Location</th>
                    <th className="py-3 px-4 text-right">Size</th>
                    <th className="py-3 px-4 text-right">Uploaded</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {recentFiles.map((file) => (
                    <tr key={file.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-5">
                        <button
                          type="button"
                          onClick={() => onOpenLocation(file.bucketId, file.folderId, file.id)}
                          className="flex items-center gap-3 text-left group cursor-pointer max-w-[260px]"
                        >
                          <FileTypeIcon format={file.format} size="sm" />
                          <span className="font-medium text-[#172554] group-hover:text-[#2563EB] truncate">
                            {file.name}
                          </span>
                        </button>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#64748B]">
                        {file.format}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenLocation(file.bucketId, file.folderId)}
                          className="text-xs text-[#64748B] hover:text-[#2563EB] cursor-pointer truncate max-w-[180px] block"
                        >
                          {file.bucketName} / {file.folderName}
                        </button>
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
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2563EB] bg-[#DBEAFE]/60 hover:bg-[#DBEAFE] rounded-md transition-colors cursor-pointer"
                            title={`View ${file.name}`}
                          >
                            <Eye size={13} />
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(file)}
                            disabled={downloadingId === file.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#172554] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-md transition-colors cursor-pointer disabled:opacity-50"
                            title={`Download ${file.name}`}
                          >
                            <Download size={13} />
                            {downloadingId === file.id ? '...' : 'Download'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Panel: Recent Activities (Admin) or Academic Directory (Pengguna) */}
        {canManage ? (
          <section className="xl:col-span-4 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-[#172554]">
                  Recent Activities
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">Live bucket and document log</p>
              </div>
            </div>

            {loading ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3, 4].map((row) => (
                  <div key={row} className="h-12 bg-[#F8FAFC] rounded-lg animate-pulse" />
                ))}
              </div>
            ) : recentActivities.length === 0 ? (
              <div className="p-8 text-center flex-1 flex flex-col items-center justify-center">
                <p className="text-sm font-medium text-[#172554]">No activity recorded yet</p>
                <p className="text-xs text-[#64748B] mt-1">
                  Bucket, folder, and file actions appear here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {recentActivities.map((act) => (
                  <div key={act.id} className="px-5 py-3.5 flex items-start gap-3">
                    <div className="w-7 h-7 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center shrink-0 mt-0.5">
                      {renderActivityIcon(act.action)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#172554] leading-snug">{act.details}</p>
                      <p className="text-[11px] font-mono tabular-nums text-[#64748B] mt-1">
                        {formatRelativeTime(act.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {buckets.length > 0 ? (
              <div className="mt-auto px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between text-xs text-[#64748B]">
                <span>Active buckets: {buckets.length}</span>
                <button
                  type="button"
                  onClick={() => onNavigate('buckets')}
                  className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>
            ) : null}
          </section>
        ) : (
          <section className="xl:col-span-4 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-[#E2E8F0]">
              <h2 className="font-display text-base font-semibold text-[#172554]">
                Direktori Folder Akademik
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Pilih bucket untuk View &amp; Download dokumen
              </p>
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              {buckets.map((b, idx) => {
                const theme = getBucketPastelTheme(b.name, idx);
                const bFolders = folders.filter((f) => f.bucketId === b.id).length;
                const bFiles = files.filter((f) => f.bucketId === b.id).length;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onOpenLocation(b.id)}
                    className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{backgroundColor: theme.accentHex}}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#172554] truncate">{b.name}</p>
                        <p className="text-[11px] font-mono tabular-nums text-[#64748B] mt-0.5">
                          {bFolders} folder · {bFiles} file
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight size={15} className="text-[#64748B] shrink-0" />
                  </button>
                );
              })}
            </div>

            <div className="mt-auto px-5 py-3.5 border-t border-[#E2E8F0] bg-[#ECFDF5] text-xs text-[#047857]">
              Akses Pengguna aktif: Anda dapat membuka semua folder, melihat preview, dan mengunduh file.
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
