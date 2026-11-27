import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  ArrowUpDown,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  Info,
  Megaphone,
  MousePointerClick,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Smartphone,
  Trash2,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdminAdvertisement,
  AdminAdvertisementAnalyticsResponse,
  ADVERTISEMENT_PLACEMENT_LABELS,
  ADVERTISEMENT_STATUS_LABELS,
  ADVERTISEMENT_TYPE_LABELS,
  AdvertisementFormPayload,
  AdvertisementPlacement,
  AdvertisementStatus,
  AdvertisementSummary,
  AdvertisementType,
  ALL_ADVERTISEMENT_PLACEMENTS,
  approveAdminAdvertisement,
  archiveAdminAdvertisement,
  createAdminAdvertisement,
  deleteAdminAdvertisement,
  downloadAdvertisementAnalyticsCsv,
  duplicateAdminAdvertisement,
  fetchAdminAdvertisementAnalytics,
  fetchAdminAdvertisements,
  pauseAdminAdvertisement,
  PRIMARY_ADVERTISEMENT_TYPES,
  publishAdminAdvertisement,
  rejectAdminAdvertisement,
  resumeAdminAdvertisement,
  scheduleAdminAdvertisement,
  updateAdminAdvertisement,
} from '../../services/advertisementApi';
import {
  AdConfirmDialog,
  AdDetailsModal,
  AdEditorModal,
  AdPreviewModal,
  AdRejectModal,
  AdScheduleModal,
  STATUS_BADGE_CLASSES,
} from './AdminAdModals';

interface AdminAdvertisementsTabProps {
  adminRoles: string[];
  adminPermissions: string[];
  onCountChange?: (total: number) => void;
}

const ALL_STATUSES: AdvertisementStatus[] = [
  'ACTIVE',
  'PENDING',
  'APPROVED',
  'SCHEDULED',
  'PAUSED',
  'DRAFT',
  'EXPIRED',
  'REJECTED',
  'ARCHIVED',
];

const EMPTY_SUMMARY: AdvertisementSummary = {
  total: 0,
  active: 0,
  pending: 0,
  scheduled: 0,
  paused: 0,
  draft: 0,
  expired: 0,
  rejected: 0,
  archived: 0,
  totalImpressions: 0,
  totalClicks: 0,
  overallCtr: 0,
};

export const AdminAdvertisementsTab: React.FC<AdminAdvertisementsTabProps> = ({
  adminRoles,
  adminPermissions,
  onCountChange,
}) => {
  const isSuperOrAdmin =
    adminRoles.includes('SUPER_ADMIN') || adminRoles.includes('ADMIN');
  const isModerator = adminRoles.includes('MODERATOR');

  const canCreateOrEdit =
    isSuperOrAdmin || adminPermissions.includes('admin:ads:create');
  const canApprove =
    isSuperOrAdmin || adminPermissions.includes('admin:ads:approve');
  const canModerate = isSuperOrAdmin || isModerator;
  const canDelete =
    isSuperOrAdmin || adminPermissions.includes('admin:ads:delete');

  const [subView, setSubView] = useState<'campaigns' | 'analytics'>('campaigns');
  const [ads, setAds] = useState<AdminAdvertisement[]>([]);
  const [summary, setSummary] = useState<AdvertisementSummary>(EMPTY_SUMMARY);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);

  // Filters & sorting
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [placementFilter, setPlacementFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('priority');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Analytics state
  const [analyticsDays, setAnalyticsDays] = useState<7 | 14 | 30 | 90>(30);
  const [analyticsFrom, setAnalyticsFrom] = useState('');
  const [analyticsTo, setAnalyticsTo] = useState('');
  const [analyticsPlacement, setAnalyticsPlacement] = useState('');
  const [analyticsType, setAnalyticsType] = useState('');
  const [analyticsGranularity, setAnalyticsGranularity] = useState<'daily' | 'weekly' | 'monthly'>(
    'daily'
  );
  const [analytics, setAnalytics] = useState<AdminAdvertisementAnalyticsResponse | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Modal states
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingAd, setEditingAd] = useState<AdminAdvertisement | null>(null);
  const [saving, setSaving] = useState(false);
  const [detailAdId, setDetailAdId] = useState<string | null>(null);
  const [previewAd, setPreviewAd] = useState<AdminAdvertisement | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<AdminAdvertisement | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminAdvertisement | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    kind: 'archive' | 'delete';
    ad: AdminAdvertisement;
  } | null>(null);
  const [busyAdId, setBusyAdId] = useState<string | null>(null);

  const loadAdvertisements = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchAdminAdvertisements({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        type: typeFilter || undefined,
        placement: placementFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        sortBy,
        sortDir,
        page,
        pageSize: 12,
      });
      setAds(data.advertisements);
      setSummary(data.summary);
      setTotalPages(data.pagination.totalPages);
      setTotalFiltered(data.pagination.total);
      onCountChange?.(data.summary.total);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load advertisements.';
      setLoadError(msg);
      setFeedback({ type: 'error', text: msg });
    } finally {
      setLoading(false);
    }
  }, [
    search,
    statusFilter,
    typeFilter,
    placementFilter,
    dateFrom,
    dateTo,
    sortBy,
    sortDir,
    page,
    onCountChange,
  ]);

  const loadAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    try {
      const data = await fetchAdminAdvertisementAnalytics({
        days: analyticsFrom || analyticsTo ? undefined : analyticsDays,
        from: analyticsFrom || undefined,
        to: analyticsTo || undefined,
        placement: analyticsPlacement || undefined,
        type: analyticsType || undefined,
      });
      setAnalytics(data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load advertisement analytics.',
      });
    } finally {
      setLoadingAnalytics(false);
    }
  }, [analyticsDays, analyticsFrom, analyticsTo, analyticsPlacement, analyticsType]);

  useEffect(() => {
    void loadAdvertisements();
  }, [loadAdvertisements]);

  useEffect(() => {
    if (subView === 'analytics') {
      void loadAnalytics();
    }
  }, [subView, loadAnalytics]);

  const hasFilters = Boolean(
    search.trim() || statusFilter || typeFilter || placementFilter || dateFrom || dateTo
  );

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('');
    setTypeFilter('');
    setPlacementFilter('');
    setDateFrom('');
    setDateTo('');
    setSortBy('priority');
    setSortDir('desc');
    setPage(1);
  };

  const handleSaveAdvertisement = async (payload: AdvertisementFormPayload) => {
    setSaving(true);
    setFeedback(null);
    try {
      if (editingAd) {
        await updateAdminAdvertisement(editingAd.id, payload);
        setFeedback({ type: 'success', text: `Advertisement "${payload.title}" updated.` });
      } else {
        await createAdminAdvertisement(payload);
        setFeedback({ type: 'success', text: `Advertisement "${payload.title}" created.` });
      }
      setEditorOpen(false);
      setEditingAd(null);
      await loadAdvertisements();
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (
    ad: AdminAdvertisement,
    actionFn: () => Promise<unknown>,
    successMsg: string
  ) => {
    setBusyAdId(ad.id);
    setFeedback(null);
    try {
      await actionFn();
      setFeedback({ type: 'success', text: successMsg });
      await loadAdvertisements();
      if (subView === 'analytics') void loadAnalytics();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Advertisement action failed.',
      });
    } finally {
      setBusyAdId(null);
    }
  };

  const handleScheduleConfirm = async (adId: string, startIso: string, endIso: string) => {
    if (!scheduleTarget) return;
    await runAction(
      scheduleTarget,
      async () => {
        await scheduleAdminAdvertisement(adId, startIso, endIso);
        setScheduleTarget(null);
      },
      `"${scheduleTarget.title}" schedule updated.`
    );
  };

  const handleRejectConfirm = async (ad: AdminAdvertisement, reason: string) => {
    await runAction(
      ad,
      async () => {
        await rejectAdminAdvertisement(ad.id, reason);
        setRejectTarget(null);
      },
      `"${ad.title}" marked REJECTED.`
    );
  };

  const handleConfirmArchiveOrDelete = async () => {
    if (!confirmDialog) return;
    const { kind, ad } = confirmDialog;
    await runAction(
      ad,
      async () => {
        if (kind === 'archive') {
          await archiveAdminAdvertisement(ad.id);
        } else {
          await deleteAdminAdvertisement(ad.id);
        }
        setConfirmDialog(null);
      },
      kind === 'archive'
        ? `"${ad.title}" archived and removed from public placements.`
        : `"${ad.title}" permanently deleted.`
    );
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setFeedback(null);
    try {
      await downloadAdvertisementAnalyticsCsv({
        days: analyticsFrom || analyticsTo ? undefined : analyticsDays,
        from: analyticsFrom || undefined,
        to: analyticsTo || undefined,
        placement: analyticsPlacement || undefined,
        type: analyticsType || undefined,
      });
      setFeedback({ type: 'success', text: 'Advertisement analytics CSV downloaded.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to export analytics CSV.',
      });
    } finally {
      setExportingCsv(false);
    }
  };

  const timeSeriesRows =
    !analytics
      ? []
      : analyticsGranularity === 'daily'
      ? analytics.daily.map((d) => ({
          key: d.date,
          label: d.date,
          impressions: d.impressions,
          clicks: d.clicks,
          ctr: d.ctr,
        }))
      : analyticsGranularity === 'weekly'
      ? analytics.weekly.map((w) => ({
          key: w.weekStart,
          label: w.label,
          impressions: w.impressions,
          clicks: w.clicks,
          ctr: w.ctr,
        }))
      : analytics.monthly.map((m) => ({
          key: m.month,
          label: m.month,
          impressions: m.impressions,
          clicks: m.clicks,
          ctr: m.ctr,
        }));

  const maxTimeSeriesImpressions = Math.max(
    1,
    ...timeSeriesRows.map((row) => row.impressions)
  );

  return (
    <div className="space-y-5">
      {/* Header + Mode Switcher + Create CTA */}
      <div className="bg-white rounded-2xl border border-[#EADBC2] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-extrabold text-[#593B2A] inline-flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#C98A09]" />
            <span>Advertisement Management &amp; Analytics</span>
          </h2>
          <p className="text-xs text-[#6E5644] mt-0.5">
            Create, target, schedule, publish, pause, archive, and measure campaigns across all 9
            LocalMarket placements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-[#FFF9ED] border border-[#EADBC2]">
            <button
              type="button"
              onClick={() => setSubView('campaigns')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                subView === 'campaigns' ? 'bg-[#593B2A] text-white' : 'text-[#593B2A]'
              }`}
            >
              Campaigns
            </button>
            <button
              type="button"
              onClick={() => setSubView('analytics')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                subView === 'analytics' ? 'bg-[#593B2A] text-white' : 'text-[#593B2A]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Analytics &amp; Export</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              void loadAdvertisements();
              if (subView === 'analytics') void loadAnalytics();
            }}
            className="px-3 py-2 rounded-xl border border-[#EADBC2] bg-white hover:bg-[#FFF9ED] text-xs font-bold text-[#593B2A] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>

          {canCreateOrEdit && (
            <button
              type="button"
              onClick={() => {
                setEditingAd(null);
                setEditorOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#F5B82E] hover:bg-[#E5A71D] text-[#382619] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Create Advertisement</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold border flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Real Database KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-2.5">
        {[
          {
            label: 'Total Ads',
            value: summary.total,
            sub: `${summary.draft} draft · ${summary.archived} archived`,
            accent: 'text-[#593B2A]',
          },
          { label: 'Active', value: summary.active, accent: 'text-emerald-700' },
          { label: 'Pending', value: summary.pending, accent: 'text-amber-700' },
          { label: 'Scheduled', value: summary.scheduled, accent: 'text-blue-700' },
          { label: 'Paused', value: summary.paused, accent: 'text-orange-700' },
          { label: 'Expired', value: summary.expired, accent: 'text-gray-600' },
          { label: 'Rejected', value: summary.rejected, accent: 'text-red-700' },
          {
            label: 'Impressions',
            value: summary.totalImpressions.toLocaleString(),
            accent: 'text-[#593B2A]',
          },
          {
            label: `Clicks (${summary.overallCtr}%)`,
            value: summary.totalClicks.toLocaleString(),
            accent: 'text-[#C98A09]',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-xl border border-[#EADBC2] p-3 shadow-2xs"
          >
            <p className="text-[11px] font-semibold text-[#6E5644] truncate">{card.label}</p>
            <p className={`text-lg font-extrabold tabular-nums mt-0.5 ${card.accent}`}>
              {card.value}
            </p>
            {card.sub && (
              <p className="text-[10px] text-[#8A7158] truncate tabular-nums mt-0.5">{card.sub}</p>
            )}
          </div>
        ))}
      </div>

      {subView === 'campaigns' ? (
        <div className="bg-white rounded-2xl border border-[#EADBC2] overflow-hidden">
          {/* Search, Filter & Sort Toolbar */}
          <div className="p-4 border-b border-[#EADBC2] bg-[#FFFDF9] space-y-2.5">
            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#8A7158] absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search title, advertiser, category, or destination URL..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619] focus:outline-none focus:ring-2 focus:ring-[#F5B82E]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by status"
                  className="px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs font-semibold text-[#593B2A]"
                >
                  <option value="">All Statuses</option>
                  {ALL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {ADVERTISEMENT_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>

                <select
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by type"
                  className="px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs font-semibold text-[#593B2A]"
                >
                  <option value="">All Types</option>
                  {PRIMARY_ADVERTISEMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {ADVERTISEMENT_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>

                <select
                  value={placementFilter}
                  onChange={(e) => {
                    setPlacementFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by placement"
                  className="px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs font-semibold text-[#593B2A]"
                >
                  <option value="">All 9 Placements</option>
                  {ALL_ADVERTISEMENT_PLACEMENTS.map((key) => (
                    <option key={key} value={key}>
                      {ADVERTISEMENT_PLACEMENT_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6E5644]">
                  <span>From:</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setPage(1);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[#EADBC2] bg-white text-xs text-[#382619]"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6E5644]">
                  <span>To:</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setPage(1);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[#EADBC2] bg-white text-xs text-[#382619]"
                  />
                </label>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-2.5 py-1.5 rounded-lg border border-[#EADBC2] bg-white hover:bg-[#FFF9ED] text-[11px] font-bold text-[#593B2A] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[#6E5644]">Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Sort advertisements"
                  className="px-2.5 py-1.5 rounded-lg border border-[#EADBC2] bg-white text-xs font-semibold text-[#593B2A]"
                >
                  <option value="priority">Priority</option>
                  <option value="sortOrder">Sort Order</option>
                  <option value="createdAt">Newest Created</option>
                  <option value="startDate">Start Date</option>
                  <option value="endDate">End Date</option>
                  <option value="impressions">Impressions</option>
                  <option value="clicks">Clicks</option>
                  <option value="title">Title</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                  title={`Order: ${sortDir.toUpperCase()}`}
                  className="px-2.5 py-1.5 rounded-lg border border-[#EADBC2] bg-white hover:bg-[#FFF9ED] text-xs font-bold text-[#593B2A] inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>{sortDir === 'desc' ? 'Desc' : 'Asc'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Management Table */}
          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-xs text-[#6E5644]">
                Loading advertisements from database...
              </div>
            ) : loadError ? (
              <div className="p-8 text-center space-y-2.5">
                <p className="text-xs font-semibold text-red-800">{loadError}</p>
                <button
                  type="button"
                  onClick={() => void loadAdvertisements()}
                  className="px-4 py-2 rounded-xl bg-[#593B2A] text-white text-xs font-bold cursor-pointer"
                >
                  Retry Loading
                </button>
              </div>
            ) : ads.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Megaphone className="w-10 h-10 text-[#C98A09]/60 mx-auto" />
                <div>
                  <p className="text-sm font-bold text-[#593B2A]">No advertisements found</p>
                  <p className="text-xs text-[#6E5644] mt-1">
                    {hasFilters
                      ? 'No campaigns matched your search or filter criteria.'
                      : 'Create your first campaign to promote products, services, or featured deals across LocalMarket.'}
                  </p>
                </div>
                {canCreateOrEdit && !hasFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAd(null);
                      setEditorOpen(true);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#F5B82E] hover:bg-[#E5A71D] text-[#382619] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Advertisement</span>
                  </button>
                )}
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FFF9ED] border-b border-[#EADBC2] text-[#593B2A]">
                  <tr>
                    <th className="px-4 py-3 font-bold">Banner &amp; Campaign</th>
                    <th className="px-3 py-3 font-bold">Type &amp; Placements</th>
                    <th className="px-3 py-3 font-bold">Schedule</th>
                    <th className="px-3 py-3 font-bold">Status</th>
                    <th className="px-3 py-3 font-bold text-right">Impressions</th>
                    <th className="px-3 py-3 font-bold text-right">Clicks</th>
                    <th className="px-3 py-3 font-bold text-right">CTR</th>
                    <th className="px-4 py-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADBC2]">
                  {ads.map((ad) => {
                    const isBusy = busyAdId === ad.id;
                    const primaryPlacementLabel =
                      ADVERTISEMENT_PLACEMENT_LABELS[ad.placements[0] || ad.placement];
                    const extraPlacements = Math.max(0, ad.placements.length - 1);

                    return (
                      <tr key={ad.id} className="hover:bg-[#FFFDF9]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3 min-w-[230px]">
                            <div className="relative shrink-0">
                              <img
                                src={ad.imageUrl}
                                alt={ad.title}
                                className="w-16 h-10 rounded-lg object-cover border border-[#EADBC2] bg-[#382619]"
                              />
                              {ad.mobileImageUrl && (
                                <span
                                  title="Includes dedicated mobile banner"
                                  className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#593B2A] text-[#F5B82E] flex items-center justify-center border border-white"
                                >
                                  <Smartphone className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-[#382619] truncate max-w-[205px]">
                                {ad.title}
                              </p>
                              <p className="text-[11px] text-[#6E5644] truncate max-w-[205px] tabular-nums">
                                {ad.advertiserName ? `${ad.advertiserName} · ` : ''}
                                Pri {ad.priority} · Ord {ad.sortOrder}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-[#593B2A]">
                            {ADVERTISEMENT_TYPE_LABELS[ad.type]}
                          </p>
                          <p className="text-[11px] text-[#6E5644]">
                            {primaryPlacementLabel}
                            {extraPlacements > 0 && (
                              <span className="font-bold text-[#9A5D0A]">
                                {' '}
                                +{extraPlacements} more
                              </span>
                            )}
                          </p>
                          {(ad.targetCities.length > 0 || ad.targetProvinces.length > 0) && (
                            <p className="text-[10px] text-[#8A7158] truncate max-w-[190px]">
                              Geo:{' '}
                              {[...ad.targetCities, ...ad.targetProvinces].slice(0, 3).join(', ')}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-[11px] text-[#593B2A] tabular-nums">
                          <div>Start: {new Date(ad.startDate).toLocaleDateString()}</div>
                          <div className="text-[#6E5644]">
                            End: {new Date(ad.endDate).toLocaleDateString()}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${
                              STATUS_BADGE_CLASSES[ad.status]
                            }`}
                          >
                            {ad.status}
                          </span>
                          {ad.status === 'REJECTED' && ad.rejectionReason && (
                            <p
                              className="text-[10px] text-red-700 mt-1 max-w-[130px] truncate"
                              title={ad.rejectionReason}
                            >
                              {ad.rejectionReason}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-[#382619]">
                          {ad.impressions.toLocaleString()}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-[#382619]">
                          {ad.clicks.toLocaleString()}
                        </td>
                        <td className="px-3 py-3 text-right font-bold tabular-nums text-[#C98A09]">
                          {ad.ctr}%
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1 flex-wrap max-w-[230px] ml-auto">
                            <button
                              type="button"
                              onClick={() => setDetailAdId(ad.id)}
                              title="View full details & audit history"
                              className="p-1.5 rounded-lg border border-[#EADBC2] text-[#593B2A] hover:bg-[#FFF9ED] cursor-pointer"
                            >
                              <Info className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setPreviewAd(ad)}
                              title="Preview banner (Desktop / Mobile / Card)"
                              className="p-1.5 rounded-lg border border-[#EADBC2] text-[#593B2A] hover:bg-[#FFF9ED] cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            {canCreateOrEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAd(ad);
                                  setEditorOpen(true);
                                }}
                                title="Edit advertisement"
                                className="p-1.5 rounded-lg border border-[#EADBC2] text-[#593B2A] hover:bg-[#FFF9ED] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {canApprove &&
                              (ad.status === 'PENDING' ||
                                ad.status === 'DRAFT' ||
                                ad.status === 'REJECTED') && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void runAction(
                                      ad,
                                      () => approveAdminAdvertisement(ad.id),
                                      `"${ad.title}" approved.`
                                    )
                                  }
                                  title="Approve advertisement"
                                  className="p-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                              )}

                            {canApprove &&
                              ad.status !== 'ACTIVE' &&
                              ad.status !== 'EXPIRED' &&
                              ad.status !== 'ARCHIVED' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void runAction(
                                      ad,
                                      () => publishAdminAdvertisement(ad.id),
                                      `"${ad.title}" published.`
                                    )
                                  }
                                  title="Publish now"
                                  className="p-1.5 rounded-lg border border-teal-300 bg-teal-50 text-teal-700 hover:bg-teal-100 cursor-pointer disabled:opacity-50"
                                >
                                  <Rocket className="w-3.5 h-3.5" />
                                </button>
                              )}

                            {canModerate && ad.status === 'ACTIVE' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void runAction(
                                    ad,
                                    () => pauseAdminAdvertisement(ad.id),
                                    `"${ad.title}" paused.`
                                  )
                                }
                                title="Pause advertisement"
                                className="p-1.5 rounded-lg border border-orange-300 bg-orange-50 text-orange-700 hover:bg-orange-100 cursor-pointer disabled:opacity-50"
                              >
                                <PauseCircle className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {canApprove && ad.status === 'PAUSED' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void runAction(
                                    ad,
                                    () => resumeAdminAdvertisement(ad.id),
                                    `"${ad.title}" resumed.`
                                  )
                                }
                                title="Resume advertisement"
                                className="p-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                              >
                                <PlayCircle className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {canCreateOrEdit && ad.status !== 'ARCHIVED' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setScheduleTarget(ad)}
                                title="Schedule start & end dates"
                                className="p-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer disabled:opacity-50"
                              >
                                <CalendarClock className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {canCreateOrEdit && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void runAction(
                                    ad,
                                    () => duplicateAdminAdvertisement(ad.id),
                                    `Duplicated "${ad.title}" as a new DRAFT.`
                                  )
                                }
                                title="Duplicate as draft"
                                className="p-1.5 rounded-lg border border-[#EADBC2] text-[#593B2A] hover:bg-[#FFF9ED] cursor-pointer disabled:opacity-50"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {canModerate && ad.status !== 'REJECTED' && ad.status !== 'ARCHIVED' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setRejectTarget(ad)}
                                title="Reject advertisement"
                                className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer disabled:opacity-50"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {canCreateOrEdit && ad.status !== 'ARCHIVED' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDialog({ kind: 'archive', ad })}
                                title="Archive advertisement"
                                className="p-1.5 rounded-lg border border-zinc-300 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 cursor-pointer disabled:opacity-50"
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {canDelete && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDialog({ kind: 'delete', ad })}
                                title="Delete advertisement permanently"
                                className="p-1.5 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination Footer */}
          {totalFiltered > 0 && (
            <div className="px-4 py-3 border-t border-[#EADBC2] bg-[#FFFDF9] flex items-center justify-between text-xs text-[#6E5644]">
              <span className="tabular-nums">
                Showing {ads.length} of {totalFiltered} advertisements (Page {page} of {totalPages})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg border border-[#EADBC2] bg-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg border border-[#EADBC2] bg-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Analytics & CSV Export Panel */
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-[#EADBC2] p-5 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#593B2A] inline-flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#C98A09]" />
                  <span>Live Advertisement Analytics</span>
                </h3>
                <p className="text-xs text-[#6E5644]">
                  Deduplicated impressions, clicks, and CTR tracked across all 9 placements in
                  PostgreSQL.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-1 rounded-xl bg-[#FFF9ED] border border-[#EADBC2]">
                  {([7, 14, 30, 90] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setAnalyticsFrom('');
                        setAnalyticsTo('');
                        setAnalyticsDays(d);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        !analyticsFrom && !analyticsTo && analyticsDays === d
                          ? 'bg-[#593B2A] text-white'
                          : 'text-[#593B2A]'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={exportingCsv}
                  onClick={() => void handleExportCsv()}
                  className="px-3.5 py-2 rounded-xl bg-[#F5B82E] hover:bg-[#E5A71D] disabled:opacity-60 text-[#382619] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportingCsv ? 'Exporting...' : 'Export CSV'}</span>
                </button>
              </div>
            </div>

            {/* Analytics Filters */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#F0E3CC]">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6E5644]">
                <span>From:</span>
                <input
                  type="date"
                  value={analyticsFrom}
                  onChange={(e) => setAnalyticsFrom(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#EADBC2] bg-white text-xs text-[#382619]"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6E5644]">
                <span>To:</span>
                <input
                  type="date"
                  value={analyticsTo}
                  onChange={(e) => setAnalyticsTo(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#EADBC2] bg-white text-xs text-[#382619]"
                />
              </label>
              <select
                value={analyticsPlacement}
                onChange={(e) => setAnalyticsPlacement(e.target.value)}
                aria-label="Filter analytics by placement"
                className="px-3 py-1.5 rounded-lg border border-[#EADBC2] bg-white text-xs font-semibold text-[#593B2A]"
              >
                <option value="">All Placements</option>
                {ALL_ADVERTISEMENT_PLACEMENTS.map((p) => (
                  <option key={p} value={p}>
                    {ADVERTISEMENT_PLACEMENT_LABELS[p]}
                  </option>
                ))}
              </select>
              <select
                value={analyticsType}
                onChange={(e) => setAnalyticsType(e.target.value)}
                aria-label="Filter analytics by type"
                className="px-3 py-1.5 rounded-lg border border-[#EADBC2] bg-white text-xs font-semibold text-[#593B2A]"
              >
                <option value="">All Ad Types</option>
                {PRIMARY_ADVERTISEMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {ADVERTISEMENT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
              {(analyticsFrom || analyticsTo || analyticsPlacement || analyticsType) && (
                <button
                  type="button"
                  onClick={() => {
                    setAnalyticsFrom('');
                    setAnalyticsTo('');
                    setAnalyticsPlacement('');
                    setAnalyticsType('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#EADBC2] bg-[#FFF9ED] text-[11px] font-bold text-[#593B2A] cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            {loadingAnalytics || !analytics ? (
              <p className="text-xs text-[#6E5644] py-8 text-center">
                Loading live analytics from PostgreSQL...
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl bg-[#FFF9ED] border border-[#EADBC2] p-4 flex items-center gap-3">
                    <Eye className="w-6 h-6 text-[#593B2A]" />
                    <div>
                      <p className="text-[11px] font-semibold text-[#6E5644]">
                        Impressions ({analytics.days}d)
                      </p>
                      <p className="text-xl font-extrabold text-[#382619] tabular-nums">
                        {analytics.totals.impressions.toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FFF9ED] border border-[#EADBC2] p-4 flex items-center gap-3">
                    <MousePointerClick className="w-6 h-6 text-[#C98A09]" />
                    <div>
                      <p className="text-[11px] font-semibold text-[#6E5644]">
                        Clicks ({analytics.days}d)
                      </p>
                      <p className="text-xl font-extrabold text-[#382619] tabular-nums">
                        {analytics.totals.clicks.toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FFF9ED] border border-[#EADBC2] p-4 flex items-center gap-3">
                    <TrendingUp className="w-6 h-6 text-emerald-700" />
                    <div>
                      <p className="text-[11px] font-semibold text-[#6E5644]">
                        Average CTR ({analytics.days}d)
                      </p>
                      <p className="text-xl font-extrabold text-emerald-700 tabular-nums">
                        {analytics.totals.ctr}%
                      </p>
                    </div>
                  </div>
                </div>

                {/* Time-Series Breakdown (Daily / Weekly / Monthly) */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#593B2A] inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#C98A09]" />
                      <span>Performance Over Time</span>
                    </h4>
                    <div className="inline-flex p-0.5 rounded-lg bg-[#FFF9ED] border border-[#EADBC2]">
                      {(['daily', 'weekly', 'monthly'] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setAnalyticsGranularity(g)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold capitalize cursor-pointer ${
                            analyticsGranularity === g
                              ? 'bg-[#593B2A] text-white'
                              : 'text-[#593B2A]'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border border-[#EADBC2] rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FFF9ED] border-b border-[#EADBC2] text-[#593B2A] sticky top-0">
                        <tr>
                          <th className="px-4 py-2 font-bold">Period</th>
                          <th className="px-3 py-2 font-bold w-40">Volume</th>
                          <th className="px-3 py-2 font-bold text-right">Impressions</th>
                          <th className="px-3 py-2 font-bold text-right">Clicks</th>
                          <th className="px-4 py-2 font-bold text-right">CTR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EADBC2]">
                        {timeSeriesRows.slice(-30).map((row) => {
                          const widthPct = Math.round(
                            (row.impressions / maxTimeSeriesImpressions) * 100
                          );
                          return (
                            <tr key={row.key}>
                              <td className="px-4 py-2 font-semibold text-[#382619] tabular-nums">
                                {row.label}
                              </td>
                              <td className="px-3 py-2">
                                <div className="w-full h-2 rounded-full bg-[#FFF4D6] overflow-hidden">
                                  <div
                                    className="h-full bg-[#F5B82E] rounded-full"
                                    style={{ width: `${Math.max(row.impressions > 0 ? 4 : 0, widthPct)}%` }}
                                  />
                                </div>
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {row.impressions.toLocaleString()}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {row.clicks.toLocaleString()}
                              </td>
                              <td className="px-4 py-2 text-right font-bold text-[#C98A09] tabular-nums">
                                {row.ctr}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Performance by Placement & by Type */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="border border-[#EADBC2] rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-[#FFF9ED] border-b border-[#EADBC2]">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#593B2A]">
                        Performance by Placement
                      </h4>
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FFFDF9] border-b border-[#EADBC2] text-[#6E5644]">
                        <tr>
                          <th className="px-3 py-2 font-bold">Placement</th>
                          <th className="px-2 py-2 font-bold text-right">Ads</th>
                          <th className="px-2 py-2 font-bold text-right">Imp</th>
                          <th className="px-2 py-2 font-bold text-right">Clicks</th>
                          <th className="px-3 py-2 font-bold text-right">CTR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EADBC2]">
                        {analytics.byPlacement.map((row) => (
                          <tr key={row.placement}>
                            <td className="px-3 py-2 font-semibold text-[#382619]">
                              {ADVERTISEMENT_PLACEMENT_LABELS[row.placement]}
                            </td>
                            <td className="px-2 py-2 text-right tabular-nums text-[#6E5644]">
                              {row.adCount}
                            </td>
                            <td className="px-2 py-2 text-right tabular-nums">
                              {row.impressions.toLocaleString()}
                            </td>
                            <td className="px-2 py-2 text-right tabular-nums">
                              {row.clicks.toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-[#C98A09] tabular-nums">
                              {row.ctr}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="border border-[#EADBC2] rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-[#FFF9ED] border-b border-[#EADBC2]">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#593B2A]">
                        Performance by Advertisement Type
                      </h4>
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FFFDF9] border-b border-[#EADBC2] text-[#6E5644]">
                        <tr>
                          <th className="px-3 py-2 font-bold">Type</th>
                          <th className="px-2 py-2 font-bold text-right">Ads</th>
                          <th className="px-2 py-2 font-bold text-right">Imp</th>
                          <th className="px-2 py-2 font-bold text-right">Clicks</th>
                          <th className="px-3 py-2 font-bold text-right">CTR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EADBC2]">
                        {analytics.byType.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-6 text-center text-[#6E5644]">
                              No campaigns recorded in this window.
                            </td>
                          </tr>
                        ) : (
                          analytics.byType.map((row) => (
                            <tr key={row.type}>
                              <td className="px-3 py-2 font-semibold text-[#382619]">
                                {ADVERTISEMENT_TYPE_LABELS[row.type]}
                              </td>
                              <td className="px-2 py-2 text-right tabular-nums text-[#6E5644]">
                                {row.adCount}
                              </td>
                              <td className="px-2 py-2 text-right tabular-nums">
                                {row.impressions.toLocaleString()}
                              </td>
                              <td className="px-2 py-2 text-right tabular-nums">
                                {row.clicks.toLocaleString()}
                              </td>
                              <td className="px-3 py-2 text-right font-bold text-[#C98A09] tabular-nums">
                                {row.ctr}%
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Per-Ad Breakdown */}
                <div className="overflow-x-auto border border-[#EADBC2] rounded-xl">
                  <div className="px-4 py-2.5 bg-[#FFF9ED] border-b border-[#EADBC2]">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#593B2A]">
                      Performance by Advertisement
                    </h4>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FFFDF9] border-b border-[#EADBC2] text-[#593B2A]">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Advertisement</th>
                        <th className="px-3 py-2.5 font-bold">Type &amp; Placements</th>
                        <th className="px-3 py-2.5 font-bold">Status</th>
                        <th className="px-3 py-2.5 font-bold text-right">Impressions</th>
                        <th className="px-3 py-2.5 font-bold text-right">Clicks</th>
                        <th className="px-4 py-2.5 font-bold text-right">CTR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EADBC2]">
                      {analytics.byAdvertisement.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center text-[#6E5644]">
                            No advertisements recorded yet.
                          </td>
                        </tr>
                      ) : (
                        analytics.byAdvertisement.map((row) => (
                          <tr key={row.id}>
                            <td className="px-4 py-2.5">
                              <p className="font-bold text-[#382619]">{row.title}</p>
                              {row.advertiserName && (
                                <p className="text-[11px] text-[#6E5644]">{row.advertiserName}</p>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-[#6E5644]">
                              <p className="font-semibold text-[#593B2A]">
                                {ADVERTISEMENT_TYPE_LABELS[row.type]}
                              </p>
                              <p className="text-[11px]">
                                {ADVERTISEMENT_PLACEMENT_LABELS[row.placements[0] || row.placement]}
                                {row.placements.length > 1
                                  ? ` +${row.placements.length - 1} more`
                                  : ''}
                              </p>
                            </td>
                            <td className="px-3 py-2.5">
                              <span
                                className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                                  STATUS_BADGE_CLASSES[row.status]
                                }`}
                              >
                                {row.status}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums">
                              {row.impressions.toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums">
                              {row.clicks.toLocaleString()}
                            </td>
                            <td className="px-4 py-2.5 text-right font-bold text-[#C98A09] tabular-nums">
                              {row.ctr}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      <AdEditorModal
        open={editorOpen}
        editingAd={editingAd}
        saving={saving}
        onClose={() => {
          setEditorOpen(false);
          setEditingAd(null);
        }}
        onSubmit={handleSaveAdvertisement}
      />

      <AdDetailsModal
        adId={detailAdId}
        onClose={() => setDetailAdId(null)}
        onEdit={(ad) => {
          setEditingAd(ad);
          setEditorOpen(true);
        }}
      />

      <AdPreviewModal ad={previewAd} onClose={() => setPreviewAd(null)} />

      <AdScheduleModal
        ad={scheduleTarget}
        busy={Boolean(scheduleTarget && busyAdId === scheduleTarget.id)}
        onClose={() => setScheduleTarget(null)}
        onConfirm={handleScheduleConfirm}
      />

      <AdRejectModal
        ad={rejectTarget}
        busy={Boolean(rejectTarget && busyAdId === rejectTarget.id)}
        onClose={() => setRejectTarget(null)}
        onConfirm={handleRejectConfirm}
      />

      <AdConfirmDialog
        kind={confirmDialog?.kind ?? null}
        ad={confirmDialog?.ad ?? null}
        busy={Boolean(confirmDialog && busyAdId === confirmDialog.ad.id)}
        onClose={() => setConfirmDialog(null)}
        onConfirm={handleConfirmArchiveOrDelete}
      />
    </div>
  );
};
