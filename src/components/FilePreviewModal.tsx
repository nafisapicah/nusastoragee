import {
  Calendar,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardDrive,
  Loader2,
  X,
} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {downloadObjectFromCloud, fetchObjectPreviewBlob} from '../services/storageService';
import type {StoredFile} from '../types/storage';
import {formatBytes, formatDate} from '../utils/formatters';
import {FileTypeIcon} from './FileTypeIcon';

interface FilePreviewModalProps {
  file: StoredFile | null;
  onClose: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({file, onClose, onNotify}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [verifiedBytes, setVerifiedBytes] = useState<number | null>(null);

  useEffect(() => {
    if (!file) {
      setBlobUrl(null);
      setPreviewError(null);
      setVerifiedBytes(null);
      return;
    }

    let cancelled = false;
    let revokeFn: (() => void) | null = null;

    setLoadingPreview(true);
    setPreviewError(null);
    setBlobUrl(null);
    setVerifiedBytes(null);

    void (async () => {
      try {
        const res = await fetchObjectPreviewBlob({
          storageKey: file.storageKey,
          storageProvider: file.storageProvider,
          downloadUrl: file.downloadUrl,
          fileName: file.name,
        });
        if (cancelled) {
          res.revoke();
          return;
        }
        revokeFn = res.revoke;
        setBlobUrl(res.blobUrl);
        setVerifiedBytes(res.sizeBytes);
      } catch (err) {
        if (!cancelled) {
          setPreviewError(
            err instanceof Error ? err.message : 'Unable to load document preview.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingPreview(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (revokeFn) {
        revokeFn();
      }
    };
  }, [file]);

  if (!file) return null;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadObjectFromCloud({
        storageKey: file.storageKey,
        storageProvider: file.storageProvider,
        downloadUrl: file.downloadUrl,
        fileName: file.name,
      });
      onNotify('success', 'Download complete', `Saved "${file.name}" to your device.`);
    } catch (err) {
      onNotify(
        'error',
        'Download failed',
        err instanceof Error ? err.message : 'Unable to download document.'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#172554]/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="file-preview-title"
    >
      <div className="w-full max-w-4xl bg-white border border-[#E2E8F0] rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4 bg-[#F8FAFC]">
          <div className="flex items-center gap-3 min-w-0">
            <FileTypeIcon format={file.format} size="md" />
            <div className="min-w-0">
              <h2
                id="file-preview-title"
                className="font-display text-base font-semibold text-[#172554] truncate"
              >
                {file.name}
              </h2>
              <p className="text-xs text-[#64748B] truncate font-mono">
                {file.bucketName} / {file.folderName} · {file.format} · {formatBytes(file.sizeBytes)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download size={14} />
              {downloading ? 'Downloading...' : 'Download'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-[#64748B] hover:text-[#172554] hover:bg-white border border-transparent hover:border-[#E2E8F0] transition-colors cursor-pointer"
              aria-label="Close document preview"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-[#F8FAFC]">
          {loadingPreview ? (
            <div className="h-[52vh] bg-white border border-[#E2E8F0] rounded-xl flex flex-col items-center justify-center text-center p-6">
              <Loader2 size={28} className="text-[#2563EB] animate-spin mb-3" />
              <p className="text-sm font-semibold text-[#172554]">Loading secure document preview...</p>
              <p className="text-xs text-[#64748B] mt-1">
                Verifying access token and streaming object from NusaStorage vault.
              </p>
            </div>
          ) : previewError ? (
            <div className="h-[42vh] bg-white border border-red-200 rounded-xl flex flex-col items-center justify-center text-center p-6">
              <p className="text-sm font-semibold text-red-700">Unable to preview file</p>
              <p className="text-xs text-[#64748B] mt-1 max-w-md">{previewError}</p>
              <button
                type="button"
                onClick={handleDownload}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#172554] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Download size={14} />
                Download Instead
              </button>
            </div>
          ) : file.format === 'JPG' && blobUrl ? (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col items-center justify-center">
              <img
                src={blobUrl}
                alt={file.name}
                className="max-h-[64vh] w-auto object-contain rounded-lg border border-[#E2E8F0]"
              />
            </div>
          ) : file.format === 'PDF' && blobUrl ? (
            <div className="space-y-2.5">
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                <iframe
                  src={blobUrl}
                  title={file.name}
                  className="w-full h-[64vh] bg-white"
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[#64748B] px-1">
                <span>PDF rendered securely via authenticated stream</span>
                <a
                  href={blobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#2563EB] hover:underline"
                >
                  <ExternalLink size={12} />
                  Open in new tab
                </a>
              </div>
            </div>
          ) : (
            /* DOCX / XLSX Structured Academic Document Inspector */
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 max-w-2xl mx-auto">
              <div className="flex items-start gap-4 pb-5 border-b border-[#E2E8F0]">
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                    file.format === 'XLSX'
                      ? 'bg-[#D1FAE5] text-[#047857]'
                      : 'bg-[#DBEAFE] text-[#1D4ED8]'
                  }`}
                >
                  {file.format === 'XLSX' ? <FileSpreadsheet size={24} /> : <FileText size={24} />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#2563EB]">
                    {file.format === 'XLSX'
                      ? 'Microsoft Excel Workbook (.xlsx)'
                      : 'Microsoft Word Document (.docx)'}
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#172554] break-all mt-0.5">
                    {file.name}
                  </h3>
                  <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                    <CheckCircle2 size={14} />
                    <span>
                      Verified in Cloud Storage ({formatBytes(verifiedBytes ?? file.sizeBytes)})
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 py-5 text-xs">
                <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center gap-3">
                  <Database size={16} className="text-[#2563EB] shrink-0" />
                  <div className="min-w-0">
                    <span className="block text-[#64748B]">Bucket</span>
                    <span className="font-semibold text-[#172554] truncate block">{file.bucketName}</span>
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center gap-3">
                  <FolderOpen size={16} className="text-[#2563EB] shrink-0" />
                  <div className="min-w-0">
                    <span className="block text-[#64748B]">Folder</span>
                    <span className="font-semibold text-[#172554] truncate block">{file.folderName}</span>
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center gap-3">
                  <HardDrive size={16} className="text-[#2563EB] shrink-0" />
                  <div className="min-w-0">
                    <span className="block text-[#64748B]">File Size</span>
                    <span className="font-mono font-semibold tabular-nums text-[#172554]">
                      {formatBytes(file.sizeBytes)}
                    </span>
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center gap-3">
                  <Calendar size={16} className="text-[#2563EB] shrink-0" />
                  <div className="min-w-0">
                    <span className="block text-[#64748B]">Upload Date</span>
                    <span className="font-mono font-semibold tabular-nums text-[#172554]">
                      {formatDate(file.createdAt)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#1E3A8A] leading-relaxed">
                  Office documents ({file.format}) open in Microsoft Office, LibreOffice, or Google Docs after downloading.
                </p>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={downloading}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#172554] hover:bg-[#1E3A8A] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Download size={14} />
                  {downloading ? 'Downloading...' : `Download ${file.format}`}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
