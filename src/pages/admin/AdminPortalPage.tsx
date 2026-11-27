import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Flag,
  FolderTree,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Package,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Tv,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  AdminAccountRow,
  AdminAnalyticsData,
  AdminAuditLogRow,
  AdminBookingRow,
  AdminCategoryRow,
  AdminLocationRow,
  AdminOrderRow,
  AdminOverviewData,
  AdminProductRow,
  AdminProfile,
  AdminProviderRow,
  AdminReportRow,
  AdminServiceRow,
  MarketplaceUserRow,
  PlatformAnnouncementRow,
  PlatformSettingsData,
  apiAdminLogin,
  apiAdminLogout,
  apiAdminMe,
  apiGetAdminAnalytics,
  apiGetAdminOverview,
  apiGetAdminSetupStatus,
  apiGetPlatformSettings,
  apiListAdminAccounts,
  apiListAdminAuditLogs,
  apiListAdminBookings,
  apiListAdminCategories,
  apiListAdminLocations,
  apiListAdminOrders,
  apiListAdminProducts,
  apiListAdminProviders,
  apiListAdminReports,
  apiListAdminServices,
  apiListAnnouncements,
  apiListMarketplaceUsers,
} from '../../services/adminControlApi';
import { AdminAdvertisementsTab } from './AdminAdvertisementsTab';
import { AdminCatalogGovernanceTab } from './AdminCatalogGovernanceTab';
import { AdminOrdersBookingsTab } from './AdminOrdersBookingsTab';
import { AdminOverviewTab } from './AdminOverviewTab';
import { AdminReportsAnnouncementsTab } from './AdminReportsAnnouncementsTab';
import { AdminSettingsTab } from './AdminSettingsTab';
import { AdminStaffAuditTab } from './AdminStaffAuditTab';
import { AdminUsersProvidersTab } from './AdminUsersProvidersTab';

type AdminTabId =
  | 'overview'
  | 'users'
  | 'providers'
  | 'products'
  | 'services'
  | 'orders'
  | 'bookings'
  | 'advertisements'
  | 'taxonomy'
  | 'admins'
  | 'reports'
  | 'announcements'
  | 'settings'
  | 'audit';

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

export const AdminPortalPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  // Auth state
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [superAdminExists, setSuperAdminExists] = useState(true);

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Workspace navigation state
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);

  // Notification toast & confirmation modal
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmRunning, setConfirmRunning] = useState(false);

  // Data state (100% real PostgreSQL)
  const [loadingData, setLoadingData] = useState(false);
  const [rangeDays, setRangeDays] = useState(30);
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);
  const [users, setUsers] = useState<MarketplaceUserRow[]>([]);
  const [providers, setProviders] = useState<AdminProviderRow[]>([]);
  const [products, setProducts] = useState<AdminProductRow[]>([]);
  const [services, setServices] = useState<AdminServiceRow[]>([]);
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [bookings, setBookings] = useState<AdminBookingRow[]>([]);
  const [categories, setCategories] = useState<AdminCategoryRow[]>([]);
  const [locations, setLocations] = useState<AdminLocationRow[]>([]);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccountRow[]>([]);
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [announcements, setAnnouncements] = useState<PlatformAnnouncementRow[]>([]);
  const [settingsBundle, setSettingsBundle] = useState<{
    settings: PlatformSettingsData | null;
    lastUpdatedAt: string | null;
    lastUpdatedBy: { id: string; fullName: string; email: string } | null;
  }>({ settings: null, lastUpdatedAt: null, lastUpdatedBy: null });
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRow[]>([]);
  const [adsCount, setAdsCount] = useState<number | null>(null);

  const showNotice = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Verify existing admin session cookie on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [status, me] = await Promise.all([
          apiGetAdminSetupStatus().catch(() => ({
            superAdminExists: true,
            oneTimeSetupAvailable: false,
          })),
          apiAdminMe().catch(() => null),
        ]);
        if (!active) return;
        setSuperAdminExists(status.superAdminExists);
        setAdmin(me);
        if (me && location.pathname === '/admin/login') {
          navigate('/admin', { replace: true });
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [location.pathname, navigate]);

  const roles = admin?.roles ?? [];
  const isSuperAdmin = roles.includes('SUPER_ADMIN');
  const isAdminOrSuper = isSuperAdmin || roles.includes('ADMIN');
  const isModOrHigher = isAdminOrSuper || roles.includes('MODERATOR');
  const isSupportOrHigher = isAdminOrSuper || roles.includes('SUPPORT');

  const refreshAllData = useCallback(
    async (daysOverride?: number) => {
      if (!admin) return;
      const days = daysOverride ?? rangeDays;
      setLoadingData(true);
      try {
        const tasks: Array<Promise<void>> = [
          apiGetAdminOverview()
            .then(setOverview)
            .catch(() => undefined),
          apiGetAdminAnalytics(days)
            .then(setAnalytics)
            .catch(() => undefined),
          apiListAdminProviders()
            .then(setProviders)
            .catch(() => undefined),
          apiListAdminReports()
            .then(setReports)
            .catch(() => undefined),
          apiListAnnouncements()
            .then(setAnnouncements)
            .catch(() => undefined),
        ];

        if (isSupportOrHigher) {
          tasks.push(
            apiListMarketplaceUsers()
              .then(setUsers)
              .catch(() => undefined),
            apiListAdminOrders()
              .then(setOrders)
              .catch(() => undefined),
            apiListAdminBookings()
              .then(setBookings)
              .catch(() => undefined)
          );
        }

        if (isModOrHigher) {
          tasks.push(
            apiListAdminProducts()
              .then(setProducts)
              .catch((err) => {
                showNotice(
                  'error',
                  err instanceof Error
                    ? `Products sync failed: ${err.message}`
                    : 'Failed to load marketplace products from database.'
                );
              }),
            apiListAdminServices()
              .then(setServices)
              .catch(() => undefined),
            apiListAdminCategories()
              .then(setCategories)
              .catch(() => undefined),
            apiListAdminLocations()
              .then(setLocations)
              .catch(() => undefined)
          );
        }

        if (isAdminOrSuper) {
          tasks.push(
            apiListAdminAccounts()
              .then(setAdminAccounts)
              .catch(() => undefined),
            apiGetPlatformSettings()
              .then(setSettingsBundle)
              .catch(() => undefined),
            apiListAdminAuditLogs()
              .then(setAuditLogs)
              .catch(() => undefined)
          );
        }

        await Promise.all(tasks);
      } finally {
        setLoadingData(false);
      }
    },
    [admin, rangeDays, isAdminOrSuper, isModOrHigher, isSupportOrHigher, showNotice]
  );

  useEffect(() => {
    if (admin) {
      void refreshAllData();
    }
  }, [admin, refreshAllData]);

  // Keep Products & Overview synchronized when navigating into the Products tab or returning to the browser tab
  useEffect(() => {
    if (!admin || !isModOrHigher) return;

    const refreshCatalogSnapshot = () => {
      void apiListAdminProducts()
        .then(setProducts)
        .catch(() => undefined);
      void apiGetAdminOverview()
        .then(setOverview)
        .catch(() => undefined);
    };

    if (activeTab === 'products') {
      refreshCatalogSnapshot();
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible' && activeTab === 'products') {
        refreshCatalogSnapshot();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [admin, isModOrHigher, activeTab]);

  const handleRangeChange = async (days: number) => {
    setRangeDays(days);
    try {
      const data = await apiGetAdminAnalytics(days);
      setAnalytics(data);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to refresh analytics.');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (!email.trim() || !password) {
      setLoginError('Please enter your administrator email and password.');
      return;
    }
    setLoggingIn(true);
    try {
      const loggedInAdmin = await apiAdminLogin(email.trim(), password);
      setAdmin(loggedInAdmin);
      setPassword('');
      navigate('/admin', { replace: true });
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Administrator authentication failed.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiAdminLogout();
    } catch {
      // Clear local session regardless
    }
    setAdmin(null);
    setProfileMenuOpen(false);
    navigate('/admin/login', { replace: true });
  };

  const executeConfirmedAction = async () => {
    if (!confirmState) return;
    setConfirmRunning(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setConfirmRunning(false);
    }
  };

  const navGroups = useMemo(() => {
    const groups: Array<{
      label: string;
      items: Array<{
        id: AdminTabId;
        label: string;
        icon: React.ComponentType<{ className?: string }>;
        badge?: number;
        visible: boolean;
      }>;
    }> = [
      {
        label: 'Overview',
        items: [
          {
            id: 'overview',
            label: 'Overview & Analytics',
            icon: LayoutDashboard,
            visible: true,
          },
        ],
      },
      {
        label: 'People & Access',
        items: [
          {
            id: 'users',
            label: 'Users',
            icon: Users,
            badge: overview?.kpis.totalUsers,
            visible: isSupportOrHigher,
          },
          {
            id: 'providers',
            label: 'Service Providers',
            icon: Wrench,
            badge: overview?.kpis.totalServiceProviders,
            visible: true,
          },
          {
            id: 'admins',
            label: 'Admin & Staff',
            icon: ShieldCheck,
            badge: overview?.kpis.activeAdministrators,
            visible: isAdminOrSuper,
          },
        ],
      },
      {
        label: 'Marketplace',
        items: [
          {
            id: 'products',
            label: 'Products',
            icon: Package,
            badge: overview?.kpis.totalProducts,
            visible: isModOrHigher,
          },
          {
            id: 'services',
            label: 'Services',
            icon: Wrench,
            badge: overview?.kpis.totalServices,
            visible: isModOrHigher,
          },
          {
            id: 'advertisements',
            label: 'Advertisements',
            icon: Tv,
            badge: adsCount ?? overview?.alerts.activeAdvertisements,
            visible: true,
          },
          {
            id: 'taxonomy',
            label: 'Categories & Locations',
            icon: FolderTree,
            badge: overview?.kpis.totalCategories,
            visible: isModOrHigher,
          },
        ],
      },
      {
        label: 'Operations',
        items: [
          {
            id: 'orders',
            label: 'Orders',
            icon: ShoppingCart,
            badge: overview?.kpis.totalOrders,
            visible: isSupportOrHigher,
          },
          {
            id: 'bookings',
            label: 'Service Bookings',
            icon: CalendarCheck,
            badge: overview?.kpis.totalBookings,
            visible: isSupportOrHigher,
          },
          {
            id: 'reports',
            label: 'Reports & Complaints',
            icon: Flag,
            badge: overview?.alerts.openReports,
            visible: true,
          },
          {
            id: 'announcements',
            label: 'Announcements',
            icon: Megaphone,
            visible: true,
          },
        ],
      },
      {
        label: 'Governance',
        items: [
          {
            id: 'settings',
            label: 'Platform Settings',
            icon: Settings,
            visible: isAdminOrSuper,
          },
          {
            id: 'audit',
            label: 'Audit Logs',
            icon: History,
            visible: isAdminOrSuper,
          },
        ],
      },
    ];
    return groups
      .map((g) => ({ ...g, items: g.items.filter((i) => i.visible) }))
      .filter((g) => g.items.length > 0);
  }, [overview, adsCount, isAdminOrSuper, isModOrHigher, isSupportOrHigher]);

  const currentTabTitle =
    navGroups.flatMap((g) => g.items).find((i) => i.id === activeTab)?.label ??
    'Overview & Analytics';

  const totalActionAlerts =
    (overview?.alerts.pendingProductApprovals ?? 0) +
    (overview?.alerts.pendingServiceApprovals ?? 0) +
    (overview?.alerts.openReports ?? 0) +
    (overview?.alerts.pendingAdvertisements ?? 0);

  // Loading splash while checking cookie session
  if (checkingSession) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center bg-[#FFF9ED] px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#593B2A] text-[#F5B82E] flex items-center justify-center">
            <ShieldCheck className="w-6 h-6 animate-pulse" />
          </div>
          <p className="text-sm font-bold text-[#382619]">
            Verifying LocalMarket Administrator Session...
          </p>
        </div>
      </div>
    );
  }

  // Dedicated Admin Sign-In Screen (Unauthenticated /admin or /admin/login)
  if (!admin) {
    return (
      <div className="min-h-[78vh] bg-[#FFF9ED] py-10 px-4 sm:px-6 flex items-center justify-center">
        <div className="w-full max-w-md space-y-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#593B2A] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to LocalMarket Storefront</span>
          </Link>

          <div className="bg-white rounded-2xl border border-[#EADBC2] overflow-hidden shadow-sm">
            <div className="bg-[#593B2A] px-6 py-5 text-white">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/10 text-[#F5B82E] text-[11px] font-extrabold mb-3">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Restricted Administrative Portal</span>
              </div>
              <h1 className="font-display text-xl font-extrabold">
                LocalMarket Administration
              </h1>
              <p className="text-xs text-[#EADBC2] mt-1">
                Sign in with your authorized administrator credentials. Public registration is
                disabled for admin accounts.
              </p>
            </div>

            <form onSubmit={handleLogin} className="p-6 space-y-4">
              {!superAdminExists && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                  Initial SUPER_ADMIN account is not provisioned yet. Configure secure bootstrap
                  environment variables or run initial server provisioning.
                </div>
              )}

              {loginError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 flex items-start gap-2 text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#382619] mb-1.5">
                  Administrator Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#8C7055] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@localmarket.pk"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#D8C5A5] bg-[#FFFDF8] text-sm text-[#382619] focus:outline-none focus:border-[#593B2A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#382619] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8C7055] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter administrator password"
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-[#D8C5A5] bg-[#FFFDF8] text-sm text-[#382619] focus:outline-none focus:border-[#593B2A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6F5643] hover:text-[#382619] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loggingIn}
                className="w-full py-3 rounded-xl bg-[#593B2A] hover:bg-[#3B2518] disabled:opacity-60 text-[#F5B82E] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{loggingIn ? 'Authenticating...' : 'Secure Sign In'}</span>
              </button>

              <div className="pt-3 border-t border-[#F0E3CC] flex items-center justify-between text-[11px] text-[#6F5643]">
                <span>HTTP-only JWT session · RBAC enforced</span>
                <Link to="/login" className="font-bold text-[#593B2A] hover:underline">
                  Marketplace User Login
                </Link>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const hasMarketplaceCaps =
    admin.ordinaryCapabilities.buy ||
    admin.ordinaryCapabilities.sell ||
    admin.ordinaryCapabilities.offerServices ||
    admin.ordinaryCapabilities.hireProviders;

  const renderSidebarNav = () => (
    <div className="flex flex-col h-full bg-[#382619] text-[#F5E6CC]">
      {/* Brand Block */}
      <div className="px-4 py-4 border-b border-[#593B2A] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#F5B82E] text-[#382619] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-extrabold text-white truncate">
              LocalMarket
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#F5B82E]">
              Administration
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg hover:bg-white/10 text-white cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-[#C8B290] mb-1.5">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F5B82E] text-[#382619]'
                        : 'text-[#EADBC2] hover:bg-[#593B2A] hover:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-extrabold tabular-nums shrink-0 ${
                          active
                            ? 'bg-[#382619] text-[#F5B82E]'
                            : 'bg-[#593B2A] text-[#F5B82E]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-[#593B2A] space-y-2">
        <div className="rounded-lg bg-[#2A1B11] px-3 py-2.5 text-[11px]">
          <div className="flex items-center justify-between gap-1.5">
            <span className="font-bold text-white truncate">{admin.fullName}</span>
            <span className="px-1.5 py-0.5 rounded bg-[#F5B82E] text-[#382619] text-[9px] font-extrabold shrink-0">
              {admin.activeRole}
            </span>
          </div>
          <p className="text-[10px] text-[#C8B290] truncate mt-0.5">{admin.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full py-2 rounded-lg border border-[#593B2A] hover:bg-red-900/40 text-xs font-bold text-[#EADBC2] hover:text-white inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Secure Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FFF9ED] flex overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarNav()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-68 max-w-[82vw] h-full shadow-xl">{renderSidebarNav()}</div>
          <button
            type="button"
            aria-label="Close sidebar overlay"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-black/50"
          />
        </div>
      )}

      {/* Main Admin Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Header */}
        <header className="sticky top-0 z-30 bg-white border-b border-[#EADBC2] px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#EADBC2] text-[#593B2A] hover:bg-[#FFF9ED] cursor-pointer"
              aria-label="Open admin navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#8C7055]">
                <span className="truncate">LocalMarket Administration</span>
                <span>/</span>
                <span className="text-[#593B2A] truncate">{currentTabTitle}</span>
              </div>
              <h1 className="font-display text-base font-extrabold text-[#382619] truncate">
                {currentTabTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Refresh Button */}
            <button
              type="button"
              onClick={() => refreshAllData()}
              disabled={loadingData}
              className="p-2 rounded-lg border border-[#EADBC2] hover:bg-[#FFF9ED] text-[#593B2A] cursor-pointer"
              title="Refresh PostgreSQL data"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
            </button>

            {/* Notifications Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifPopoverOpen((o) => !o);
                  setProfileMenuOpen(false);
                }}
                className="relative p-2 rounded-lg border border-[#EADBC2] hover:bg-[#FFF9ED] text-[#593B2A] cursor-pointer"
                title="Administrative action queues"
              >
                <Bell className="w-4 h-4" />
                {totalActionAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-mono font-extrabold flex items-center justify-center tabular-nums">
                    {totalActionAlerts}
                  </span>
                )}
              </button>

              {notifPopoverOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl bg-white border border-[#EADBC2] shadow-lg p-3 space-y-2 z-40 text-xs">
                  <p className="font-extrabold text-[#382619] border-b border-[#F0E3CC] pb-1.5">
                    Pending Moderation Queues
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('products');
                      setNotifPopoverOpen(false);
                    }}
                    className="w-full flex justify-between py-1.5 px-2 rounded-lg hover:bg-[#FFF9ED] cursor-pointer"
                  >
                    <span>Pending Product Reviews</span>
                    <strong className="font-mono">{overview?.alerts.pendingProductApprovals ?? 0}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('services');
                      setNotifPopoverOpen(false);
                    }}
                    className="w-full flex justify-between py-1.5 px-2 rounded-lg hover:bg-[#FFF9ED] cursor-pointer"
                  >
                    <span>Pending Service Reviews</span>
                    <strong className="font-mono">{overview?.alerts.pendingServiceApprovals ?? 0}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('reports');
                      setNotifPopoverOpen(false);
                    }}
                    className="w-full flex justify-between py-1.5 px-2 rounded-lg hover:bg-[#FFF9ED] cursor-pointer"
                  >
                    <span>Open Abuse Reports</span>
                    <strong className="font-mono">{overview?.alerts.openReports ?? 0}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('advertisements');
                      setNotifPopoverOpen(false);
                    }}
                    className="w-full flex justify-between py-1.5 px-2 rounded-lg hover:bg-[#FFF9ED] cursor-pointer"
                  >
                    <span>Pending Ad Approvals</span>
                    <strong className="font-mono">{overview?.alerts.pendingAdvertisements ?? 0}</strong>
                  </button>
                </div>
              )}
            </div>

            {/* Admin Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((o) => !o);
                  setNotifPopoverOpen(false);
                }}
                className="inline-flex items-center gap-2 pl-2.5 pr-2 py-1.5 rounded-xl border border-[#EADBC2] bg-[#FFF9ED] hover:bg-[#FFF2D4] cursor-pointer"
              >
                <span className="px-2 py-0.5 rounded-md bg-[#593B2A] text-[#F5B82E] text-[10px] font-extrabold whitespace-nowrap">
                  {admin.activeRole}
                </span>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-extrabold text-[#382619] max-w-[140px] truncate">
                    {admin.fullName}
                  </p>
                  <p className="text-[10px] text-[#6F5643] max-w-[140px] truncate">
                    {admin.email}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[#593B2A]" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl bg-white border border-[#EADBC2] shadow-lg p-3 space-y-2.5 z-40 text-xs">
                  <div className="border-b border-[#F0E3CC] pb-2">
                    <p className="font-extrabold text-[#382619]">{admin.fullName}</p>
                    <p className="text-[11px] text-[#6F5643] break-all">{admin.email}</p>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {admin.roles.map((r) => (
                        <span
                          key={r}
                          className="px-1.5 py-0.5 rounded bg-[#593B2A] text-[#F5B82E] text-[9px] font-extrabold"
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>
                  <Link
                    to="/"
                    className="block w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#FFF9ED] text-[#593B2A] font-bold"
                  >
                    View Marketplace Storefront
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-red-50 text-red-700 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out of Admin Portal</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-4">
          {/* Feedback Toast */}
          {toast && (
            <div
              className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs font-bold ${
                toast.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {toast.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{toast.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="p-0.5 rounded hover:bg-black/5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Non-destructive Role Separation Informational Notice if existing Super Admin also has marketplace caps */}
          {activeTab === 'overview' && hasMarketplaceCaps && (
            <div className="rounded-xl border border-[#EADBC2] bg-white px-4 py-3 flex items-start gap-2.5 text-xs text-[#593B2A]">
              <ShieldAlert className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
              <div>
                <span className="font-extrabold">Admin &amp; Marketplace Separation Active:</span>{' '}
                Your existing account preserves prior marketplace data untouched, while all newly
                provisioned administrator accounts are strictly admin-only without automatic
                buyer/seller/provider capabilities.
              </div>
            </div>
          )}

          {/* Active Section */}
          {activeTab === 'overview' && (
            <AdminOverviewTab
              overview={overview}
              analytics={analytics}
              rangeDays={rangeDays}
              onRangeDaysChange={handleRangeChange}
              loading={loadingData}
              onNavigateTab={(t) => setActiveTab(t as AdminTabId)}
            />
          )}

          {(activeTab === 'users' || activeTab === 'providers') && (
            <AdminUsersProvidersTab
              mode={activeTab}
              users={users}
              providers={providers}
              currentAdminId={admin.id}
              canEditStatus={isAdminOrSuper}
              onRefresh={() => refreshAllData()}
              onNotify={showNotice}
              onConfirmAction={setConfirmState}
            />
          )}

          {(activeTab === 'products' || activeTab === 'services' || activeTab === 'taxonomy') && (
            <AdminCatalogGovernanceTab
              mode={activeTab}
              products={products}
              services={services}
              categories={categories}
              locations={locations}
              canDelete={isAdminOrSuper}
              onRefresh={() => refreshAllData()}
              onNotify={showNotice}
              onConfirmAction={setConfirmState}
            />
          )}

          {(activeTab === 'orders' || activeTab === 'bookings') && (
            <AdminOrdersBookingsTab
              mode={activeTab}
              orders={orders}
              bookings={bookings}
              canManage={isAdminOrSuper}
              onRefresh={() => refreshAllData()}
              onNotify={showNotice}
            />
          )}

          {activeTab === 'advertisements' && (
            <AdminAdvertisementsTab
              adminRoles={admin.roles}
              adminPermissions={admin.permissions}
              onCountChange={(total) => setAdsCount(total)}
            />
          )}

          {(activeTab === 'reports' || activeTab === 'announcements') && (
            <AdminReportsAnnouncementsTab
              mode={activeTab}
              reports={reports}
              adminAccounts={adminAccounts}
              announcements={announcements}
              canBroadcast={isAdminOrSuper}
              onRefresh={() => refreshAllData()}
              onNotify={showNotice}
            />
          )}

          {activeTab === 'settings' && (
            <AdminSettingsTab
              initialSettings={settingsBundle.settings}
              lastUpdatedAt={settingsBundle.lastUpdatedAt}
              lastUpdatedBy={settingsBundle.lastUpdatedBy}
              isSuperAdmin={isSuperAdmin}
              onRefresh={() => refreshAllData()}
              onNotify={showNotice}
              onConfirmAction={setConfirmState}
            />
          )}

          {(activeTab === 'admins' || activeTab === 'audit') && (
            <AdminStaffAuditTab
              mode={activeTab}
              accounts={adminAccounts}
              auditLogs={auditLogs}
              currentAdminId={admin.id}
              isSuperAdmin={isSuperAdmin}
              onRefresh={() => refreshAllData()}
              onNotify={showNotice}
              onConfirmAction={setConfirmState}
            />
          )}
        </main>
      </div>

      {/* Reusable Confirmation Modal for Sensitive Administrative Actions */}
      {confirmState && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EADBC2] w-full max-w-md overflow-hidden shadow-xl">
            <div
              className={`px-5 py-3.5 text-white flex items-center justify-between ${
                confirmState.destructive ? 'bg-red-800' : 'bg-[#593B2A]'
              }`}
            >
              <h3 className="text-sm font-extrabold">{confirmState.title}</h3>
              <button
                type="button"
                disabled={confirmRunning}
                onClick={() => setConfirmState(null)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-[#382619] leading-relaxed">{confirmState.message}</p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={confirmRunning}
                  onClick={() => setConfirmState(null)}
                  className="px-4 py-2 rounded-lg border border-[#EADBC2] font-bold text-[#593B2A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={confirmRunning}
                  onClick={executeConfirmedAction}
                  className={`px-4 py-2 rounded-lg font-extrabold cursor-pointer disabled:opacity-60 ${
                    confirmState.destructive
                      ? 'bg-red-700 hover:bg-red-800 text-white'
                      : 'bg-[#593B2A] hover:bg-[#3B2518] text-[#F5B82E]'
                  }`}
                >
                  {confirmRunning ? 'Processing...' : confirmState.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
