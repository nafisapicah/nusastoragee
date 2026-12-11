import {
  Bell,
  ChevronDown,
  Database,
  Eye,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import type {Activity, Bucket, NavRoute, UserProfile} from '../types/storage';
import {getBucketPastelTheme} from '../utils/bucketTheme';
import {formatBytes, formatRelativeTime} from '../utils/formatters';
import {NusaLogo} from './NusaLogo';

interface AppShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  onOpenBucket: (bucketId: string) => void;
  buckets: Bucket[];
  activeBucketId?: string;
  totalUsedBytes: number;
  userProfile: UserProfile;
  isRealAdmin: boolean;
  effectiveIsAdmin: boolean;
  onTogglePreviewMode: () => void;
  activities: Activity[];
  globalSearchQuery: string;
  onGlobalSearchChange: (q: string) => void;
  onOpenUploadModal: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  route: NavRoute;
  label: string;
  adminOnly?: boolean;
  icon: React.ComponentType<{size?: number; className?: string}>;
}[] = [
  {route: 'dashboard', label: 'Dashboard', icon: LayoutDashboard},
  {route: 'buckets', label: 'Bucket Storage', adminOnly: true, icon: Database},
  {route: 'file-manager', label: 'File Manager', icon: FolderOpen},
  {route: 'search', label: 'Search Files', icon: Search},
  {route: 'settings', label: 'Settings', icon: Settings},
];

export const AppShell: React.FC<AppShellProps> = ({
  activeRoute,
  onNavigate,
  onOpenBucket,
  buckets,
  activeBucketId,
  totalUsedBytes,
  userProfile,
  isRealAdmin,
  effectiveIsAdmin,
  onTogglePreviewMode,
  activities,
  globalSearchQuery,
  onGlobalSearchChange,
  onOpenUploadModal,
  onSignOut,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [lastSeenCount, setLastSeenCount] = useState(0);

  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || effectiveIsAdmin);
  const unreadCount = effectiveIsAdmin ? Math.max(0, activities.length - lastSeenCount) : 0;
  const quotaBytes = userProfile.storageQuotaBytes || 5 * 1024 * 1024 * 1024;
  const usagePct = Math.min(100, Math.max(0, (totalUsedBytes / quotaBytes) * 100));

  const initials = userProfile.displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-[#E2E8F0]">
      {/* Brand */}
      <div className="h-16 px-5 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            setMobileMenuOpen(false);
          }}
          className="text-left cursor-pointer"
        >
          <NusaLogo subtitle="Smart Cloud Storage" />
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[#64748B] hover:text-[#172554] cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X size={18} />
        </button>
      </div>

      {/* Role Status Strip */}
      <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {effectiveIsAdmin ? (
            <ShieldCheck size={15} className="text-[#2563EB] shrink-0" />
          ) : (
            <Eye size={15} className="text-[#047857] shrink-0" />
          )}
          <span className="text-xs font-semibold text-[#172554] truncate">
            {effectiveIsAdmin ? 'Admin / Dosen' : 'Pengguna (View & Download)'}
          </span>
        </div>
      </div>

      {/* Primary Navigation + My Buckets */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <nav aria-label="Main navigation" className="space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => {
                  onNavigate(item.route);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#DBEAFE] text-[#172554] font-semibold'
                    : 'text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC]'
                }`}
              >
                <Icon
                  size={18}
                  className={isActive ? 'text-[#2563EB] shrink-0' : 'text-[#64748B] shrink-0'}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div>
          <div className="px-3 mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-[#64748B]">
              {effectiveIsAdmin ? 'My Buckets' : 'Academic Buckets'}
            </span>
            <span className="text-xs font-mono tabular-nums text-[#64748B]">{buckets.length}</span>
          </div>
          <div className="space-y-1">
            {buckets.map((bucket, idx) => {
              const isSelected = activeRoute === 'file-manager' && activeBucketId === bucket.id;
              const theme = getBucketPastelTheme(bucket.name, idx);
              return (
                <button
                  key={bucket.id}
                  type="button"
                  onClick={() => {
                    onOpenBucket(bucket.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
                    isSelected
                      ? `${theme.softBg} text-[#172554] font-medium`
                      : 'text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{backgroundColor: theme.accentHex}}
                    />
                    <span className="truncate">{bucket.name}</span>
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#64748B] shrink-0">
                    {bucket.fileCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Storage Usage Footer */}
      <div className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="font-semibold text-[#172554]">Storage Usage</span>
          <span className="font-mono tabular-nums text-[#64748B]">{usagePct.toFixed(1)}%</span>
        </div>
        <div className="h-2 w-full bg-white border border-[#E2E8F0] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#2563EB] transition-all duration-300"
            style={{width: `${Math.max(usagePct > 0 ? 2 : 0, usagePct)}%`}}
          />
        </div>
        <p className="mt-2 text-xs font-mono tabular-nums text-[#64748B]">
          {formatBytes(totalUsedBytes)} of {formatBytes(quotaBytes)}
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#172554] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#172554]/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[272px] max-w-[85vw] h-full z-10">
            {renderSidebarContent()}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation */}
        <header className="h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onNavigate('search');
              }}
              className="relative flex-1"
            >
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
              />
              <input
                type="search"
                value={globalSearchQuery}
                onChange={(e) => {
                  onGlobalSearchChange(e.target.value);
                  if (activeRoute !== 'search' && e.target.value.trim().length > 0) {
                    onNavigate('search');
                  }
                }}
                placeholder="Search files, buckets, or folders..."
                aria-label="Global search"
                className="w-full pl-9 pr-4 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#172554] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#2563EB] transition-colors"
              />
            </form>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {isRealAdmin ? (
              <button
                type="button"
                onClick={onTogglePreviewMode}
                title={
                  effectiveIsAdmin
                    ? 'Switch to Pengguna (View & Download) preview'
                    : 'Return to Admin / Dosen full access'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  effectiveIsAdmin
                    ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8] hover:bg-[#DBEAFE]'
                    : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857] hover:bg-[#D1FAE5]'
                }`}
              >
                {effectiveIsAdmin ? <Eye size={14} /> : <ShieldCheck size={14} />}
                <span className="hidden md:inline">
                  {effectiveIsAdmin ? 'Preview: Pengguna' : 'Kembali ke Admin'}
                </span>
              </button>
            ) : null}

            {effectiveIsAdmin ? (
              <>
                <button
                  type="button"
                  onClick={onOpenUploadModal}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload size={15} />
                  <span className="hidden sm:inline">Upload File</span>
                </button>

                {/* Notifications (Admin / Dosen only) */}
                <div className="relative" ref={notifRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen((prev) => !prev);
                      setLastSeenCount(activities.length);
                    }}
                    className="relative p-2 rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    aria-label="Notifications"
                  >
                    <Bell size={18} />
                    {unreadCount > 0 ? (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-mono font-semibold flex items-center justify-center">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    ) : null}
                  </button>

                  {notifOpen ? (
                    <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden z-40">
                      <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#172554]">Recent Activity</span>
                        <span className="text-xs text-[#64748B] font-mono tabular-nums">
                          {activities.length} events
                        </span>
                      </div>
                      <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E8F0]">
                        {activities.length === 0 ? (
                          <p className="p-4 text-xs text-[#64748B]">No recent workspace activity.</p>
                        ) : (
                          activities.slice(0, 6).map((act) => (
                            <div key={act.id} className="px-4 py-3 hover:bg-[#F8FAFC]">
                              <p className="text-xs font-medium text-[#172554]">{act.details}</p>
                              <p className="text-[11px] text-[#64748B] mt-1 font-mono tabular-nums">
                                {formatRelativeTime(act.createdAt)}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              </>
            ) : null}

            {/* Profile Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((prev) => !prev)}
                className="flex items-center gap-2.5 pl-2 pr-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                aria-label="User profile menu"
              >
                {userProfile.photoURL ? (
                  <img
                    src={userProfile.photoURL}
                    alt={userProfile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-md object-cover border border-[#E2E8F0]"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-md bg-[#172554] text-white text-xs font-semibold flex items-center justify-center">
                    {initials}
                  </div>
                )}
                <div className="hidden md:block text-left">
                  <p className="text-xs font-semibold text-[#172554] leading-none truncate max-w-[120px]">
                    {userProfile.displayName}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5 leading-none">
                    {effectiveIsAdmin ? 'Admin / Dosen' : 'Pengguna · View & Download'}
                  </p>
                </div>
                <ChevronDown size={14} className="text-[#64748B] hidden md:block" />
              </button>

              {profileOpen ? (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
                    <p className="text-sm font-semibold text-[#172554] truncate">
                      {userProfile.displayName}
                    </p>
                    <p className="text-xs text-[#64748B] truncate">{userProfile.email}</p>
                    <p className="text-[11px] font-semibold text-[#2563EB] mt-1">
                      {effectiveIsAdmin ? 'Role: Admin / Dosen' : 'Role: Pengguna (Read-Only)'}
                    </p>
                  </div>
                  <div className="p-1.5">
                    {isRealAdmin ? (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          onTogglePreviewMode();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-[#172554] hover:bg-[#F8FAFC] rounded-lg transition-colors cursor-pointer"
                      >
                        {effectiveIsAdmin ? (
                          <Eye size={15} className="text-[#047857]" />
                        ) : (
                          <ShieldCheck size={15} className="text-[#2563EB]" />
                        )}
                        {effectiveIsAdmin ? 'Preview sebagai Pengguna' : 'Kembali ke Admin / Dosen'}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onNavigate('settings');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-[#172554] hover:bg-[#F8FAFC] rounded-lg transition-colors cursor-pointer"
                    >
                      <Settings size={15} className="text-[#64748B]" />
                      Account Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onSignOut();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <LogOut size={15} />
                      Sign Out
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {/* Active Page Viewport */}
        <main className="flex-1 p-5 sm:p-8 max-w-[1380px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};

