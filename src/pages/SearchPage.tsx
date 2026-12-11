import {ArrowUpRight, Database, Download, Eye, Folder, Search} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {FileTypeIcon} from '../components/FileTypeIcon';
import {downloadObjectFromCloud} from '../services/storageService';
import type {Bucket, FileFormat, Folder as FolderType, StoredFile} from '../types/storage';
import {formatBytes, formatDate} from '../utils/formatters';

interface SearchPageProps {
  query: string;
  onQueryChange: (q: string) => void;
  buckets: Bucket[];
  folders: FolderType[];
  files: StoredFile[];
  onOpenLocation: (bucketId: string, folderId?: string, highlightFileId?: string) => void;
  onPreviewFile: (file: StoredFile) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const FORMAT_FILTERS: ('ALL' | FileFormat)[] = ['ALL', 'PDF', 'DOCX', 'XLSX', 'JPG'];

export const SearchPage: React.FC<SearchPageProps> = ({
  query,
  onQueryChange,
  buckets,
  folders,
  files,
  onOpenLocation,
  onPreviewFile,
  onNotify,
}) => {
  const [formatFilter, setFormatFilter] = useState<'ALL' | FileFormat>('ALL');
  const [bucketFilter, setBucketFilter] = useState<string>('ALL');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const matchingBuckets = useMemo(() => {
    if (!normalizedQuery) return [];
    return buckets.filter(
      (b) =>
        b.name.toLowerCase().includes(normalizedQuery) ||
        b.description.toLowerCase().includes(normalizedQuery)
    );
  }, [buckets, normalizedQuery]);

  const matchingFolders = useMemo(() => {
    if (!normalizedQuery) return [];
    return folders.filter(
      (f) =>
        f.name.toLowerCase().includes(normalizedQuery) ||
        f.bucketName.toLowerCase().includes(normalizedQuery)
    );
  }, [folders, normalizedQuery]);

  const matchingFiles = useMemo(() => {
    return files.filter((f) => {
      if (formatFilter !== 'ALL' && f.format !== formatFilter) return false;
      if (bucketFilter !== 'ALL' && f.bucketId !== bucketFilter) return false;
      if (!normalizedQuery) return true;
      return (
        f.name.toLowerCase().includes(normalizedQuery) ||
        f.bucketName.toLowerCase().includes(normalizedQuery) ||
        f.folderName.toLowerCase().includes(normalizedQuery) ||
        f.format.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [files, formatFilter, bucketFilter, normalizedQuery]);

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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172554]">Search Files</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Search across document names, file formats, bucket names, and folder locations.
        </p>
      </div>

      {/* Search & Filter Controls */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-8 relative">
            <Search
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search by file name, bucket (e.g. bucket-akademik), or folder (e.g. Data_Mahasiswa)..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#172554] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#2563EB]"
            />
          </div>

          <div className="lg:col-span-4">
            <select
              aria-label="Filter by bucket"
              value={bucketFilter}
              onChange={(e) => setBucketFilter(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#172554] focus:outline-none focus:border-[#2563EB]"
            >
              <option value="ALL">All Buckets ({buckets.length})</option>
              {buckets.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1 p-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            {FORMAT_FILTERS.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  formatFilter === fmt
                    ? 'bg-white text-[#172554] shadow-xs'
                    : 'text-[#64748B] hover:text-[#172554]'
                }`}
              >
                {fmt === 'ALL' ? 'All Formats' : fmt}
              </button>
            ))}
          </div>

          <p className="text-xs font-mono tabular-nums text-[#64748B]">
            {matchingFiles.length} document{matchingFiles.length === 1 ? '' : 's'} matched
          </p>
        </div>
      </div>

      {/* Matching Buckets & Folders Quick Jump */}
      {normalizedQuery && (matchingBuckets.length > 0 || matchingFolders.length > 0) ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {matchingBuckets.length > 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <h2 className="text-xs font-semibold text-[#64748B] mb-3">
                Matching Buckets ({matchingBuckets.length})
              </h2>
              <div className="space-y-2">
                {matchingBuckets.slice(0, 5).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onOpenLocation(b.id)}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#F8FAFC] hover:bg-[#DBEAFE]/50 text-left transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Database size={15} className="text-[#2563EB] shrink-0" />
                      <span className="text-sm font-medium text-[#172554] truncate">{b.name}</span>
                    </span>
                    <ArrowUpRight size={14} className="text-[#64748B] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {matchingFolders.length > 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <h2 className="text-xs font-semibold text-[#64748B] mb-3">
                Matching Folders ({matchingFolders.length})
              </h2>
              <div className="space-y-2">
                {matchingFolders.slice(0, 5).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onOpenLocation(f.bucketId, f.id)}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#F8FAFC] hover:bg-[#DBEAFE]/50 text-left transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Folder size={15} className="text-[#2563EB] shrink-0" />
                      <span className="text-sm font-medium text-[#172554] truncate">
                        {f.bucketName} / {f.name}
                      </span>
                    </span>
                    <ArrowUpRight size={14} className="text-[#64748B] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Document Search Results Table */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#172554]">Document Results</h2>
          {query ? (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              Clear query
            </button>
          ) : null}
        </div>

        {matchingFiles.length === 0 ? (
          <div className="p-12 text-center">
            <Search size={26} className="mx-auto text-[#64748B] mb-3" />
            <p className="text-sm font-semibold text-[#172554]">No matching documents</p>
            <p className="text-xs text-[#64748B] mt-1 max-w-sm mx-auto">
              {files.length === 0
                ? 'No files have been uploaded yet. Upload documents to test global search.'
                : 'Try adjusting your search keywords, bucket filter, or file format tab.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B]">
                  <th className="py-3 px-5">File Name</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Size</th>
                  <th className="py-3 px-4">Bucket Location</th>
                  <th className="py-3 px-4">Folder Location</th>
                  <th className="py-3 px-4 text-right">Upload Date</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {matchingFiles.map((file) => (
                  <tr key={file.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-5">
                      <button
                        type="button"
                        onClick={() => onOpenLocation(file.bucketId, file.folderId, file.id)}
                        className="flex items-center gap-3 text-left group cursor-pointer"
                      >
                        <FileTypeIcon format={file.format} size="sm" />
                        <span className="font-medium text-[#172554] group-hover:text-[#2563EB] break-all">
                          {file.name}
                        </span>
                      </button>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#64748B]">{file.format}</td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#64748B] whitespace-nowrap">
                      {formatBytes(file.sizeBytes)}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenLocation(file.bucketId)}
                        className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                      >
                        {file.bucketName}
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenLocation(file.bucketId, file.folderId, file.id)}
                        className="text-xs text-[#172554] hover:text-[#2563EB] hover:underline cursor-pointer"
                      >
                        {file.folderName}
                      </button>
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
                          onClick={() => onOpenLocation(file.bucketId, file.folderId, file.id)}
                          className="px-2.5 py-1.5 text-xs font-medium text-[#172554] bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#DBEAFE]/40 rounded-md cursor-pointer"
                        >
                          Folder
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(file)}
                          disabled={downloadingId === file.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#172554] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-md cursor-pointer disabled:opacity-50"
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
    </div>
  );
};
