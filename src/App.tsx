import {onAuthStateChanged, signInWithPopup, signOut, type User} from 'firebase/auth';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {AppShell} from './components/AppShell';
import {AuthGate} from './components/AuthGate';
import {ErrorBoundary} from './components/ErrorBoundary';
import {FilePreviewModal} from './components/FilePreviewModal';
import {ToastContainer} from './components/ToastContainer';
import {UploadModal} from './components/UploadModal';
import {auth, googleProvider, isFirebaseConfigured} from './lib/firebase';
import {BucketsPage} from './pages/BucketsPage';
import {DashboardPage} from './pages/DashboardPage';
import {FileManagerPage} from './pages/FileManagerPage';
import {SearchPage} from './pages/SearchPage';
import {SettingsPage} from './pages/SettingsPage';
import {
  ensureUserProfile,
  initializeAcademicWorkspace,
  populateAcademicSampleFiles,
  subscribeToWorkspace,
} from './services/firestoreService';
import type {
  Activity,
  Bucket,
  Folder,
  NavRoute,
  StoredFile,
  ToastMessage,
  UserProfile,
} from './types/storage';

const PORTAL_STORAGE_KEY = 'nusastorage_intended_portal';

function NusaStorageApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [previewAsUser, setPreviewAsUser] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(PORTAL_STORAGE_KEY) === 'member';
    } catch {
      return false;
    }
  });

  const [buckets, setBuckets] = useState<Bucket[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [runtimeError, setRuntimeError] = useState<Error | null>(null);

  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [selectedBucketId, setSelectedBucketId] = useState<string>('');
  const [selectedFolderId, setSelectedFolderId] = useState<string>('');
  const [highlightedFileId, setHighlightedFileId] = useState<string | undefined>(undefined);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadDefaultBucketId, setUploadDefaultBucketId] = useState<string | undefined>(undefined);
  const [uploadDefaultFolderId, setUploadDefaultFolderId] = useState<string | undefined>(undefined);
  const [previewFile, setPreviewFile] = useState<StoredFile | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), {id, type, title, description}]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  if (runtimeError) {
    throw runtimeError;
  }

  const [bucketsLoaded, setBucketsLoaded] = useState(false);
  const [foldersLoaded, setFoldersLoaded] = useState(false);
  const [filesLoaded, setFilesLoaded] = useState(false);
  const dataLoading = !bucketsLoaded || !foldersLoaded || !filesLoaded;

  const isRealAdmin = userProfile?.role === 'admin';
  const effectiveIsAdmin = Boolean(isRealAdmin && !previewAsUser);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setUserProfile(null);
        setBuckets([]);
        setFolders([]);
        setFiles([]);
        setActivities([]);
        setBucketsLoaded(false);
        setFoldersLoaded(false);
        setFilesLoaded(false);
        setAuthReady(true);
        return;
      }

      try {
        const profile = await ensureUserProfile(user);
        let intended: string | null = null;
        try {
          intended = sessionStorage.getItem(PORTAL_STORAGE_KEY);
        } catch {
          intended = null;
        }

        if (profile.role === 'admin') {
          if (!profile.workspaceInitialized) {
            await initializeAcademicWorkspace(user.uid, user.email || '');
            profile.workspaceInitialized = true;
          }
          setPreviewAsUser(intended === 'member');
        } else {
          setPreviewAsUser(false);
          if (intended === 'admin') {
            try {
              sessionStorage.setItem(PORTAL_STORAGE_KEY, 'member');
            } catch {
              // ignore storage error
            }
            notify(
              'info',
              'Masuk sebagai Pengguna',
              'Akun Google Anda terdaftar sebagai Pengguna (hanya View & Download folder/file).'
            );
          }
        }
        setUserProfile(profile);
      } catch (err) {
        setRuntimeError(err instanceof Error ? err : new Error('Failed to load user workspace.'));
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, [notify]);

  const uid = firebaseUser?.uid || '';

  useEffect(() => {
    if (!authReady || !uid || !userProfile) return;
    setBucketsLoaded(false);
    setFoldersLoaded(false);
    setFilesLoaded(false);
    const unsubscribe = subscribeToWorkspace(uid, effectiveIsAdmin, {
      onBuckets: (nextBuckets) => {
        setBuckets(nextBuckets);
        setBucketsLoaded(true);
        setSelectedBucketId((prev) =>
          prev && nextBuckets.some((b) => b.id === prev) ? prev : nextBuckets[0]?.id || ''
        );
      },
      onFolders: (nextFolders) => {
        setFolders(nextFolders);
        setFoldersLoaded(true);
      },
      onFiles: (nextFiles) => {
        setFiles(nextFiles);
        setFilesLoaded(true);
      },
      onActivities: (nextActivities) => {
        setActivities(nextActivities);
      },
      onError: (err) => {
        setRuntimeError(err);
      },
    });
    return unsubscribe;
  }, [authReady, uid, userProfile, effectiveIsAdmin]);

  // Ensure Pengguna view cannot remain on Admin-only Bucket Management page
  useEffect(() => {
    if (!effectiveIsAdmin && activeRoute === 'buckets') {
      setActiveRoute('file-manager');
    }
  }, [effectiveIsAdmin, activeRoute]);

  const autoSeedInFlightRef = React.useRef<string>('');

  useEffect(() => {
    // Only verified Admin / Dosen accounts write initial academic documents
    if (!authReady || !uid || !userProfile || !isRealAdmin || dataLoading) return;
    if (buckets.length === 0 || folders.length === 0) return;

    const emptyFolders = folders.filter((fld) => !files.some((fl) => fl.folderId === fld.id));
    if (emptyFolders.length === 0) return;

    const storageFlag = `nusastorage_folders_filled_v3_${uid}`;
    if (autoSeedInFlightRef.current === uid || localStorage.getItem(storageFlag) === '1') {
      return;
    }

    autoSeedInFlightRef.current = uid;

    void (async () => {
      try {
        const added = await populateAcademicSampleFiles(
          uid,
          userProfile.email,
          buckets,
          folders,
          files
        );
        localStorage.setItem(storageFlag, '1');
        if (added > 0) {
          notify(
            'success',
            'All folders populated',
            `Added ${added} academic documents so every bucket & folder is ready.`
          );
        }
      } catch (err) {
        autoSeedInFlightRef.current = '';
        localStorage.removeItem(storageFlag);
        notify(
          'error',
          'Could not auto-populate folders',
          err instanceof Error ? err.message : 'Please try filling folders from File Manager.'
        );
      }
    })();
  }, [authReady, uid, userProfile, isRealAdmin, dataLoading, buckets, folders, files, notify]);

  const totalUsedBytes = useMemo(
    () => files.reduce((acc, f) => acc + f.sizeBytes, 0),
    [files]
  );

  const handleSignIn = async (selectedRole: 'member' | 'admin') => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      sessionStorage.setItem(PORTAL_STORAGE_KEY, selectedRole);
    } catch {
      // ignore storage error
    }
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setPreviewAsUser(false);
    try {
      sessionStorage.removeItem(PORTAL_STORAGE_KEY);
    } catch {
      // ignore
    }
    setActiveRoute('dashboard');
    setSelectedBucketId('');
    setSelectedFolderId('');
    setGlobalSearchQuery('');
    setPreviewFile(null);
  };

  const handleTogglePreviewMode = () => {
    if (!isRealAdmin) return;
    setPreviewAsUser((prev) => {
      const next = !prev;
      try {
        sessionStorage.setItem(PORTAL_STORAGE_KEY, next ? 'member' : 'admin');
      } catch {
        // ignore
      }
      notify(
        'info',
        next ? 'Mode Preview: Pengguna' : 'Mode Admin / Dosen Aktif',
        next
          ? 'Tampilan disimulasikan sebagai Pengguna (hanya View & Download folder/file).'
          : 'Akses penuh Admin / Dosen telah aktif kembali.'
      );
      return next;
    });
  };

  const handleOpenBucket = (bucketId: string) => {
    setSelectedBucketId(bucketId);
    setSelectedFolderId('');
    setHighlightedFileId(undefined);
    setActiveRoute('file-manager');
  };

  const handleOpenLocation = (bucketId: string, folderId?: string, highlightFileId?: string) => {
    setSelectedBucketId(bucketId);
    setSelectedFolderId(folderId || '');
    setHighlightedFileId(highlightFileId);
    setActiveRoute('file-manager');
  };

  const handleOpenUploadModal = (bucketId?: string, folderId?: string) => {
    if (!effectiveIsAdmin) return;
    setUploadDefaultBucketId(bucketId || selectedBucketId || buckets[0]?.id);
    setUploadDefaultFolderId(folderId || (activeRoute === 'file-manager' ? selectedFolderId : undefined));
    setUploadModalOpen(true);
  };

  if (!isFirebaseConfigured) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-[#E2E8F0] rounded-xl p-8">
          <h1 className="font-display text-xl font-bold text-[#172554]">
            Firebase Configuration Required
          </h1>
          <p className="mt-2 text-sm text-[#64748B] leading-relaxed">
            NusaStorage requires <code className="font-mono">firebase-applet-config.json</code> with a valid project ID and API key to connect to Firebase Authentication and Cloud Firestore.
          </p>
        </div>
      </div>
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="mt-3 text-sm font-medium text-[#64748B]">Loading NusaStorage workspace...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !userProfile) {
    return <AuthGate onSignIn={handleSignIn} loading={authLoading} error={authError} />;
  }

  return (
    <>
      <AppShell
        activeRoute={activeRoute}
        onNavigate={(route) => {
          if (!effectiveIsAdmin && route === 'buckets') {
            setActiveRoute('file-manager');
            return;
          }
          setHighlightedFileId(undefined);
          setActiveRoute(route);
        }}
        onOpenBucket={handleOpenBucket}
        buckets={buckets}
        activeBucketId={selectedBucketId}
        totalUsedBytes={totalUsedBytes}
        userProfile={userProfile}
        isRealAdmin={isRealAdmin}
        effectiveIsAdmin={effectiveIsAdmin}
        onTogglePreviewMode={handleTogglePreviewMode}
        activities={activities}
        globalSearchQuery={globalSearchQuery}
        onGlobalSearchChange={setGlobalSearchQuery}
        onOpenUploadModal={() => handleOpenUploadModal()}
        onSignOut={handleSignOut}
      >
        {activeRoute === 'dashboard' ? (
          <DashboardPage
            bucketsCount={buckets.length}
            foldersCount={folders.length}
            files={files}
            buckets={buckets}
            folders={folders}
            activities={activities}
            totalUsedBytes={totalUsedBytes}
            loading={dataLoading}
            canManage={effectiveIsAdmin}
            onNavigate={setActiveRoute}
            onOpenLocation={handleOpenLocation}
            onOpenUploadModal={() => handleOpenUploadModal()}
            onPreviewFile={setPreviewFile}
            onNotify={notify}
          />
        ) : activeRoute === 'buckets' && effectiveIsAdmin ? (
          <BucketsPage
            uid={userProfile.uid}
            email={userProfile.email}
            buckets={buckets}
            folders={folders}
            files={files}
            canManage={effectiveIsAdmin}
            onOpenBucket={handleOpenBucket}
            onNotify={notify}
          />
        ) : activeRoute === 'file-manager' || activeRoute === 'buckets' ? (
          <FileManagerPage
            uid={userProfile.uid}
            email={userProfile.email}
            buckets={buckets}
            folders={folders}
            files={files}
            selectedBucketId={selectedBucketId}
            selectedFolderId={selectedFolderId}
            highlightedFileId={highlightedFileId}
            storageEngine={userProfile.preferredStorageEngine}
            canManage={effectiveIsAdmin}
            onSelectBucket={setSelectedBucketId}
            onSelectFolder={setSelectedFolderId}
            onOpenUploadModal={handleOpenUploadModal}
            onPreviewFile={setPreviewFile}
            onNotify={notify}
          />
        ) : activeRoute === 'search' ? (
          <SearchPage
            query={globalSearchQuery}
            onQueryChange={setGlobalSearchQuery}
            buckets={buckets}
            folders={folders}
            files={files}
            onOpenLocation={handleOpenLocation}
            onPreviewFile={setPreviewFile}
            onNotify={notify}
          />
        ) : (
          <SettingsPage
            userProfile={userProfile}
            buckets={buckets}
            folders={folders}
            files={files}
            totalUsedBytes={totalUsedBytes}
            canManage={effectiveIsAdmin}
            isRealAdmin={isRealAdmin}
            onTogglePreviewMode={handleTogglePreviewMode}
            onProfileUpdated={(patch) =>
              setUserProfile((prev) => (prev ? {...prev, ...patch} : prev))
            }
            onSignOut={handleSignOut}
            onNotify={notify}
          />
        )}
      </AppShell>

      {effectiveIsAdmin ? (
        <UploadModal
          open={uploadModalOpen}
          uid={userProfile.uid}
          email={userProfile.email}
          buckets={buckets}
          folders={folders}
          defaultBucketId={uploadDefaultBucketId}
          defaultFolderId={uploadDefaultFolderId}
          storageEngine={userProfile.preferredStorageEngine}
          onClose={() => setUploadModalOpen(false)}
          onNotify={notify}
        />
      ) : null}

      <FilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
        onNotify={notify}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <NusaStorageApp />
    </ErrorBoundary>
  );
}
