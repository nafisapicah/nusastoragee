import {Database, Eye, FolderTree, Lock, ShieldCheck, UserCheck} from 'lucide-react';
import React, {useState} from 'react';
import {NusaLogo} from './NusaLogo';

interface AuthGateProps {
  onSignIn: (selectedRole: 'member' | 'admin') => void;
  loading: boolean;
  error: string | null;
}

export const AuthGate: React.FC<AuthGateProps> = ({onSignIn, loading, error}) => {
  const [selectedRole, setSelectedRole] = useState<'member' | 'admin'>('member');

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center items-center p-6">
      <div className="w-full max-w-4xl bg-white border border-[#E2E8F0] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Informational Panel */}
        <div className="lg:col-span-7 p-8 sm:p-10 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] flex flex-col justify-between bg-[#FFFFFF]">
          <div>
            <NusaLogo subtitle="Smart Cloud Storage Management" />
            <h1 className="mt-8 font-display text-2xl sm:text-3xl font-bold text-[#172554] tracking-tight leading-snug text-balance">
              Academic Cloud Storage &amp; Document Management
            </h1>
            <p className="mt-3 text-sm text-[#64748B] leading-relaxed max-w-lg">
              Organize academic buckets, structured folder hierarchies, and verified institutional documents with role-based access for Pengguna and Admin / Dosen.
            </p>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="w-8 h-8 rounded-md bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center mb-2.5">
                  <Eye size={16} />
                </div>
                <p className="text-sm font-semibold text-[#172554]">Akses Pengguna (Read-Only)</p>
                <p className="text-xs text-[#64748B] mt-1">
                  Mahasiswa &amp; pengguna dapat membuka folder, melihat preview dokumen, dan mengunduh file akademik.
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="w-8 h-8 rounded-md bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center mb-2.5">
                  <Database size={16} />
                </div>
                <p className="text-sm font-semibold text-[#172554]">Akses Admin / Dosen</p>
                <p className="text-xs text-[#64748B] mt-1">
                  Kontrol penuh untuk membuat bucket &amp; folder, mengunggah, mengganti nama, serta menghapus file.
                </p>
              </div>
            </div>

            <div className="mt-4 p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-start gap-3">
              <div className="w-8 h-8 rounded-md bg-[#D1FAE5] text-[#047857] flex items-center justify-center shrink-0">
                <FolderTree size={16} />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#172554]">5 Academic Buckets &amp; 16 Folders</p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  bucket-akademik, bucket-dosen, bucket-materi, bucket-administrasi, dan bucket-arsip terisi dokumen siap akses.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[#E2E8F0] flex items-center gap-2 text-xs text-[#64748B]">
            <ShieldCheck size={15} className="text-[#2563EB] shrink-0" />
            <span>Protected by Firebase Authentication, RBAC Security Rules &amp; Backend Verification</span>
          </div>
        </div>

        {/* Right Sign-in Panel with 2-Role Access Selector */}
        <div className="lg:col-span-5 p-8 sm:p-10 bg-[#F8FAFC] flex flex-col justify-center">
          <div className="w-10 h-10 rounded-lg bg-[#172554] text-white flex items-center justify-center mb-4">
            <Lock size={18} />
          </div>
          <h2 className="font-display text-xl font-semibold text-[#172554]">
            Pilih Akses Masuk
          </h2>
          <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
            Pilih mode akses sebelum masuk menggunakan akun Google terverifikasi Anda.
          </p>

          {/* 2 Access Cards */}
          <div className="mt-5 space-y-2.5" role="radiogroup" aria-label="Pilih level akses">
            <button
              type="button"
              onClick={() => setSelectedRole('member')}
              className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                selectedRole === 'member'
                  ? 'bg-white border-[#2563EB] ring-2 ring-[#DBEAFE]'
                  : 'bg-white/70 border-[#E2E8F0] hover:border-[#93C5FD]'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                  selectedRole === 'member'
                    ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                    : 'bg-[#F1F5F9] text-[#64748B]'
                }`}
              >
                <Eye size={16} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#172554]">
                  Pengguna (Mahasiswa / Viewer)
                </p>
                <p className="text-xs text-[#64748B] mt-0.5 leading-snug">
                  Hanya akses folder untuk <strong>View</strong> dan <strong>Download</strong> file.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedRole('admin')}
              className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                selectedRole === 'admin'
                  ? 'bg-white border-[#2563EB] ring-2 ring-[#DBEAFE]'
                  : 'bg-white/70 border-[#E2E8F0] hover:border-[#93C5FD]'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                  selectedRole === 'admin'
                    ? 'bg-[#EDE9FE] text-[#6D28D9]'
                    : 'bg-[#F1F5F9] text-[#64748B]'
                }`}
              >
                <UserCheck size={16} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#172554]">
                  Admin / Dosen (Full Access)
                </p>
                <p className="text-xs text-[#64748B] mt-0.5 leading-snug">
                  Kelola bucket, folder, upload, rename, hapus file, dan pengaturan sistem.
                </p>
              </div>
            </button>
          </div>

          {error ? (
            <div className="mt-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
              {error}
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => onSignIn(selectedRole)}
            disabled={loading}
            className="mt-5 w-full inline-flex items-center justify-center gap-3 px-4 py-3 bg-[#172554] hover:bg-[#1E3A8A] text-white text-sm font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
              />
            </svg>
            {loading
              ? 'Authenticating...'
              : selectedRole === 'admin'
                ? 'Masuk sebagai Admin / Dosen'
                : 'Masuk sebagai Pengguna'}
          </button>

          <p className="mt-4 text-[11px] text-[#64748B] leading-relaxed">
            Hak akses Admin / Dosen diverifikasi di server &amp; Firestore Rules. Akun Google non-admin otomatis dibatasi ke akses View &amp; Download.
          </p>
        </div>
      </div>
    </div>
  );
};
