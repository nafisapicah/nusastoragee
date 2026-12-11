import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  Database,
  HardDrive,
  LogOut,
  RefreshCw,
  Server,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {firebaseConfig} from '../lib/firebase';
import {
  initializeAcademicWorkspace,
  populateAcademicSampleFiles,
  updateUserSettings,
} from '../services/firestoreService';
import {checkBackendHealth, fetchBackendStorageStats} from '../services/storageService';
import type {Bucket, Folder, StorageEngine, StoredFile, UserProfile} from '../types/storage';
import {formatBytes} from '../utils/formatters';

interface SettingsPageProps {
  userProfile: UserProfile;
  buckets: Bucket[];
  folders: Folder[];
  files: StoredFile[];
  totalUsedBytes: number;
  canManage: boolean;
  isRealAdmin: boolean;
  onTogglePreviewMode: () => void;
  onProfileUpdated: (updated: Partial<UserProfile>) => void;
  onSignOut: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  userProfile,
  buckets,
  folders,
  files,
  totalUsedBytes,
  canManage,
  isRealAdmin,
  onTogglePreviewMode,
  onProfileUpdated,
  onSignOut,
  onNotify,
}) => {
  const [displayName, setDisplayName] = useState(userProfile.displayName);
  const [savingProfile, setSavingProfile] = useState(false);
  const [restoringBuckets, setRestoringBuckets] = useState(false);
  const [seedingFiles, setSeedingFiles] = useState(false);
  const [backendStats, setBackendStats] = useState<{objectCount: number; totalBytes: number} | null>(
    null
  );
  const [healthInfo, setHealthInfo] = useState<{
    ok: boolean;
    firebaseProjectId: string | null;
    firestoreDatabaseId: string | null;
    storageBucket: string | null;
    objectStorageReady: boolean;
  } | null>(null);

  useEffect(() => {
    setDisplayName(userProfile.displayName);
  }, [userProfile.displayName]);

  useEffect(() => {
    void (async () => {
      const h = await checkBackendHealth();
      setHealthInfo(h);
      if (canManage) {
        const s = await fetchBackendStorageStats();
        setBackendStats(s);
      } else {
        setBackendStats(null);
      }
    })();
  }, [files.length, canManage]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) return;
    setSavingProfile(true);
    try {
      await updateUserSettings(userProfile.uid, {displayName: trimmed});
      onProfileUpdated({displayName: trimmed});
      onNotify('success', 'Profile updated', 'Administrator display name saved.');
    } catch (err) {
      onNotify(
        'error',
        'Update failed',
        err instanceof Error ? err.message : 'Unable to save profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleEngineChange = async (engine: StorageEngine) => {
    try {
      await updateUserSettings(userProfile.uid, {preferredStorageEngine: engine});
      onProfileUpdated({preferredStorageEngine: engine});
      onNotify(
        'info',
        'Storage engine updated',
        engine === 'firebase-storage'
          ? 'Switched to Firebase Cloud Storage (ensure storage.rules are deployed in Firebase Console).'
          : 'Switched to Express Cloud Object Storage API.'
      );
    } catch (err) {
      onNotify(
        'error',
        'Could not update engine',
        err instanceof Error ? err.message : 'Failed to update preference.'
      );
    }
  };

  const handleRestoreDefaults = async () => {
    setRestoringBuckets(true);
    try {
      const existingNames = new Set(buckets.map((b) => b.name.toLowerCase()));
      const created = await initializeAcademicWorkspace(
        userProfile.uid,
        userProfile.email,
        existingNames
      );
      if (created) {
        onNotify(
          'success',
          'Default academic buckets restored',
          'Missing initial buckets and folders have been provisioned.'
        );
      } else {
        onNotify(
          'info',
          'All default buckets present',
          'The 5 required academic buckets are already in your workspace.'
        );
      }
    } catch (err) {
      onNotify(
        'error',
        'Restore failed',
        err instanceof Error ? err.message : 'Unable to restore default buckets.'
      );
    } finally {
      setRestoringBuckets(false);
    }
  };

  const handleSeedSamples = async () => {
    setSeedingFiles(true);
    try {
      const added = await populateAcademicSampleFiles(
        userProfile.uid,
        userProfile.email,
        buckets,
        folders,
        files
      );
      if (added > 0) {
        onNotify(
          'success',
          `${added} academic files added`,
          'Every default bucket and folder now contains real downloadable documents.'
        );
      } else {
        onNotify(
          'info',
          'All sample files already present',
          'Your buckets already contain the default academic document set.'
        );
      }
    } catch (err) {
      onNotify(
        'error',
        'Population failed',
        err instanceof Error ? err.message : 'Unable to populate sample documents.'
      );
    } finally {
      setSeedingFiles(false);
    }
  };

  const quotaBytes = userProfile.storageQuotaBytes || 5 * 1024 * 1024 * 1024;
  const usagePct = Math.min(100, (totalUsedBytes / quotaBytes) * 100);

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172554]">Settings</h1>
        <p className="text-sm text-[#64748B] mt-1">
          {canManage
            ? 'Admin / Dosen profile, storage capacity diagnostics, and cloud backend configuration.'
            : 'Informasi akun Pengguna, hak akses View & Download, dan kapasitas arsip akademik.'}
        </p>
      </div>

      {/* Profile + Account Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-6">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-9 h-9 rounded-lg bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center">
              <UserIcon size={18} />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#172554]">
                {canManage ? 'Admin / Dosen Profile' : 'Pengguna Profile'}
              </h2>
              <p className="text-xs text-[#64748B]">Authenticated Google account details</p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="flex items-center gap-4 p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              {userProfile.photoURL ? (
                <img
                  src={userProfile.photoURL}
                  alt={userProfile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg object-cover border border-[#E2E8F0]"
                />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-[#172554] text-white font-semibold flex items-center justify-center">
                  {userProfile.displayName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#172554] truncate">
                  {userProfile.displayName}
                </p>
                <p className="text-xs text-[#64748B] truncate">
                  {userProfile.email} · {canManage ? 'Admin / Dosen (Full Access)' : 'Pengguna (View & Download)'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="admin-display-name" className="block text-xs font-semibold text-[#172554] mb-1.5">
                  Display Name
                </label>
                <input
                  id="admin-display-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#172554] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172554] mb-1.5">
                  Account UID
                </label>
                <input
                  type="text"
                  readOnly
                  value={userProfile.uid}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#64748B]"
                />
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={savingProfile}
                className="px-4 py-2 text-sm font-medium text-white bg-[#172554] hover:bg-[#1E3A8A] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
              >
                <LogOut size={15} />
                Sign Out
              </button>
            </div>
          </form>
        </section>

        {/* Storage Information */}
        <section className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-5">
              <div className="w-9 h-9 rounded-lg bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center">
                <HardDrive size={18} />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-[#172554]">
                  Storage Information
                </h2>
                <p className="text-xs text-[#64748B]">Real-time quota &amp; object telemetry</p>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="flex items-baseline justify-between">
                <span className="font-display text-xl font-bold text-[#172554] tabular-nums">
                  {formatBytes(totalUsedBytes)}
                </span>
                <span className="text-xs font-mono tabular-nums text-[#64748B]">
                  of {formatBytes(quotaBytes)} ({usagePct.toFixed(2)}%)
                </span>
              </div>
              <div className="mt-2.5 h-2.5 w-full bg-white border border-[#E2E8F0] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2563EB]"
                  style={{width: `${Math.max(usagePct > 0 ? 2 : 0, usagePct)}%`}}
                />
              </div>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-[#E2E8F0]">
                <span className="text-[#64748B]">Academic Documents Available</span>
                <span className="font-mono tabular-nums font-semibold text-[#172554]">
                  {files.length} files
                </span>
              </div>
              {canManage ? (
                <div className="flex justify-between py-1.5 border-b border-[#E2E8F0]">
                  <span className="text-[#64748B]">Server Object Store Verified</span>
                  <span className="font-mono tabular-nums font-semibold text-[#172554]">
                    {backendStats ? `${backendStats.objectCount} objects (${formatBytes(backendStats.totalBytes)})` : 'Checking...'}
                  </span>
                </div>
              ) : (
                <div className="flex justify-between py-1.5 border-b border-[#E2E8F0]">
                  <span className="text-[#64748B]">Hak Akses Folder &amp; File</span>
                  <span className="font-semibold text-[#047857]">View &amp; Download Only</span>
                </div>
              )}
            </div>
          </div>

          {canManage ? (
            <div className="mt-5 pt-4 border-t border-[#E2E8F0] space-y-2.5">
              <button
                type="button"
                onClick={handleRestoreDefaults}
                disabled={restoringBuckets}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#172554] bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#DBEAFE]/40 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={14} className={restoringBuckets ? 'animate-spin' : ''} />
                {restoringBuckets ? 'Checking Buckets...' : 'Ensure 5 Default Academic Buckets'}
              </button>

              <button
                type="button"
                onClick={handleSeedSamples}
                disabled={seedingFiles}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Database size={14} />
                {seedingFiles ? 'Populating Files...' : 'Populate Sample Academic Files'}
              </button>
            </div>
          ) : (
            <div className="mt-5 pt-4 border-t border-[#E2E8F0] space-y-2.5">
              <p className="text-xs text-[#64748B] leading-relaxed">
                Akun Pengguna dapat membuka seluruh folder akademik, melihat preview dokumen, dan mengunduh file tanpa izin ubah atau hapus.
              </p>
              {isRealAdmin ? (
                <button
                  type="button"
                  onClick={onTogglePreviewMode}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#172554] hover:bg-[#1E3A8A] rounded-lg transition-colors cursor-pointer"
                >
                  <Shield size={14} />
                  Kembali ke Mode Admin / Dosen
                </button>
              ) : null}
            </div>
          )}
        </section>
      </div>

      {/* Application & Cloud Service Diagnostics (Admin / Dosen only) */}
      {canManage ? (
        <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center">
              <Cloud size={18} />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#172554]">
                Application &amp; Cloud Integration
              </h2>
              <p className="text-xs text-[#64748B]">
                NusaStorage · Smart Cloud Storage Management
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-semibold text-[#172554]">Cloud Firestore</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <CheckCircle2 size={13} />
                  Connected
                </span>
              </div>
              <p className="font-mono text-[11px] text-[#64748B] break-all">
                Project: {firebaseConfig.projectId}
              </p>
              <p className="font-mono text-[11px] text-[#64748B] break-all mt-0.5">
                DB: {firebaseConfig.firestoreDatabaseId}
              </p>
            </div>

            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-semibold text-[#172554]">Backend Object Storage</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <CheckCircle2 size={13} />
                  {healthInfo?.objectStorageReady ? 'Ready' : 'Active'}
                </span>
              </div>
              <p className="text-[#64748B] leading-relaxed">
                Authenticated Express binary storage API with magic-byte validation and path confinement.
              </p>
            </div>

            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-semibold text-[#172554]">Firebase Storage Bucket</span>
                <span className="text-[#64748B] font-medium">Configured</span>
              </div>
              <p className="font-mono text-[11px] text-[#64748B] break-all">
                {firebaseConfig.storageBucket}
              </p>
              <p className="text-[11px] text-[#64748B] mt-1">
                Requires Storage activation &amp; <code className="font-mono">storage.rules</code> deploy in Firebase Console.
              </p>
            </div>
          </div>

          {/* Storage Engine Selector */}
          <div className="pt-2">
            <p className="text-xs font-semibold text-[#172554] mb-2.5">
              Active Object Storage Engine
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleEngineChange('backend-object-storage')}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  userProfile.preferredStorageEngine === 'backend-object-storage'
                    ? 'border-[#2563EB] bg-[#DBEAFE]/30'
                    : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                }`}
              >
                <p className="text-sm font-semibold text-[#172554]">
                  Express Cloud Object Storage (Recommended)
                </p>
                <p className="text-xs text-[#64748B] mt-1">
                  Verified out-of-the-box binary storage through the authenticated Express backend.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleEngineChange('firebase-storage')}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  userProfile.preferredStorageEngine === 'firebase-storage'
                    ? 'border-[#2563EB] bg-[#DBEAFE]/30'
                    : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                }`}
              >
                <p className="text-sm font-semibold text-[#172554]">Firebase Cloud Storage</p>
                <p className="text-xs text-[#64748B] mt-1">
                  Direct browser upload to <span className="font-mono">{firebaseConfig.storageBucket}</span> (requires Storage enabled in Firebase Console).
                </p>
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* System Architecture Diagram for UAS Documentation */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-6">
        <h2 className="font-display text-base font-semibold text-[#172554]">
          System Architecture Flow
        </h2>
        <p className="text-xs text-[#64748B] mt-0.5 mb-5">
          End-to-end cloud computing architecture connecting authentication, metadata persistence, and object storage.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-7 items-center gap-3">
          <div className="md:col-span-1 p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-center">
            <Shield size={18} className="mx-auto text-[#172554] mb-1.5" />
            <p className="text-xs font-semibold text-[#172554]">Administrator</p>
            <p className="text-[11px] text-[#64748B]">Google Auth</p>
          </div>
          <div className="hidden md:flex justify-center text-[#64748B]">
            <ArrowRight size={16} />
          </div>
          <div className="md:col-span-1 p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-center">
            <Cloud size={18} className="mx-auto text-[#2563EB] mb-1.5" />
            <p className="text-xs font-semibold text-[#172554]">Web App</p>
            <p className="text-[11px] text-[#64748B]">React + TS</p>
          </div>
          <div className="hidden md:flex justify-center text-[#64748B]">
            <ArrowRight size={16} />
          </div>
          <div className="md:col-span-1 p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-center">
            <Server size={18} className="mx-auto text-[#172554] mb-1.5" />
            <p className="text-xs font-semibold text-[#172554]">Backend API</p>
            <p className="text-[11px] text-[#64748B]">Express + Token</p>
          </div>
          <div className="hidden md:flex justify-center text-[#64748B]">
            <ArrowRight size={16} />
          </div>
          <div className="md:col-span-1 p-3.5 rounded-lg bg-[#DBEAFE]/50 border border-blue-200 text-center">
            <Database size={18} className="mx-auto text-[#2563EB] mb-1.5" />
            <p className="text-xs font-semibold text-[#172554]">Firestore &amp; Object Store</p>
            <p className="text-[11px] text-[#64748B]">Metadata + Files</p>
          </div>
        </div>
      </section>
    </div>
  );
};
