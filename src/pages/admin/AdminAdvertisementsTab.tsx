import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Megaphone,
  MousePointerClick,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  TrendingUp,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdminAdvertisement,
  AdminAdvertisementAnalyticsResponse,
  ADVERTISEMENT_PLACEMENT_LABELS,
  ADVERTISEMENT_TYPE_LABELS,
  AdvertisementFormPayload,
  AdvertisementPlacement,
  AdvertisementStatus,
  AdvertisementSummary,
  AdvertisementType,
  approveAdminAdvertisement,
  createAdminAdvertisement,
  deleteAdminAdvertisement,
  fetchAdminAdvertisementAnalytics,
  fetchAdminAdvertisements,
  rejectAdminAdvertisement,
  updateAdminAdvertisement,
  updateAdminAdvertisementStatus,
  uploadAdminAdvertisementImage,
} from '../../services/advertisementApi';

interface AdminAdvertisementsTabProps {
  adminRoles: string[];
  adminPermissions: string[];
  onCountChange?: (total: number) => void;
}

const STATUS_BADGE_CLASSES: Record<AdvertisementStatus, string> = {
  ACTIVE: 'bg-emerald-50 border-emerald-300 text-emerald-800',
  APPROVED: 'bg-teal-50 border-teal-300 text-teal-800',
  SCHEDULED: 'bg-blue-50 border-blue-300 text-blue-800',
  PENDING: 'bg-amber-50 border-amber-300 text-amber-800',
  DRAFT: 'bg-stone-100 border-stone-300 text-stone-700',
  PAUSED: 'bg-orange-50 border-orange-300 text-orange-800',
  REJECTED: 'bg-red-50 border-red-300 text-red-800',
  EXPIRED: 'bg-gray-100 border-gray-300 text-gray-600',
};

function toDateTimeLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function getDefaultDateWindow(): { start: string; end: string } {
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  return {
    start: toDateTimeLocalInput(now.toISOString()),
    end: toDateTimeLocalInput(nextMonth.toISOString()),
  };
}

const EMPTY_SUMMARY: AdvertisementSummary = {
  total: 0,
  active: 0,
  pending: 0,
  scheduled: 0,
  paused: 0,
  draft: 0,
  expired: 0,
  rejected: 0,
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

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [placementFilter, setPlacementFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Analytics state
  const [analyticsDays, setAnalyticsDays] = useState<7 | 14 | 30 | 90>(30);
  const [analytics, setAnalytics] = useState<AdminAdvertisementAnalyticsResponse | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Create/Edit modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingAd, setEditingAd] = useState<AdminAdvertisement | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const defaults = getDefaultDateWindow();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageStorageKey, setImageStorageKey] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imageSizeBytes, setImageSizeBytes] = useState<number | null>(null);
  const [type, setType] = useState<AdvertisementType>('HOMEPAGE_MAIN_BANNER');
  const [placement, setPlacement] = useState<AdvertisementPlacement>('HOMEPAGE_TOP_CAROUSEL');
  const [targetCategory, setTargetCategory] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('/buy-sell');
  const [ctaText, setCtaText] = useState('Explore Now');
  const [startDate, setStartDate] = useState(defaults.start);
  const [endDate, setEndDate] = useState(defaults.end);
  const [priority, setPriority] = useState(10);
  const [status, setStatus] = useState<AdvertisementStatus>('ACTIVE');

  // Preview, Reject & Delete modal states
  const [previewAd, setPreviewAd] = useState<AdminAdvertisement | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminAdvertisement | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminAdvertisement | null>(null);
  const [busyAdId, setBusyAdId] = useState<string | null>(null);

  const loadAdvertisements = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminAdvertisements({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        placement: placementFilter || undefined,
        page,
        pageSize: 12,
      });
      setAds(data.advertisements);
      setSummary(data.summary);
      setTotalPages(data.pagination.totalPages);
      setTotalFiltered(data.pagination.total);
      onCountChange?.(data.summary.total);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load advertisements.',
      });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, placementFilter, page, onCountChange]);

  const loadAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    try {
      const data = await fetchAdminAdvertisementAnalytics(analyticsDays);
      setAnalytics(data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load advertisement analytics.',
      });
    } finally {
      setLoadingAnalytics(false);
    }
  }, [analyticsDays]);

  useEffect(() => {
    void loadAdvertisements();
  }, [loadAdvertisements]);

  useEffect(() => {
    if (subView === 'analytics') {
      void loadAnalytics();
    }
  }, [subView, loadAnalytics]);

  const openCreateModal = () => {
    const win = getDefaultDateWindow();
    setEditingAd(null);
    setTitle('');
    setDescription('');
    setImageUrl('');
    setImageStorageKey(null);
    setImageMimeType(null);
    setImageSizeBytes(null);
    setType('HOMEPAGE_MAIN_BANNER');
    setPlacement('HOMEPAGE_TOP_CAROUSEL');
    setTargetCategory('');
    setDestinationUrl('/buy-sell');
    setCtaText('Explore Now');
    setStartDate(win.start);
    setEndDate(win.end);
    setPriority(10);
    setStatus('ACTIVE');
    setFeedback(null);
    setEditorOpen(true);
  };

  const openEditModal = (ad: AdminAdvertisement) => {
    setEditingAd(ad);
    setTitle(ad.title);
    setDescription(ad.description ?? '');
    setImageUrl(ad.imageUrl);
    setImageStorageKey(ad.imageStorageKey);
    setImageMimeType(ad.imageMimeType);
    setImageSizeBytes(ad.imageSizeBytes);
    setType(ad.type);
    setPlacement(ad.placement);
    setTargetCategory(ad.targetCategory ?? '');
    setDestinationUrl(ad.destinationUrl);
    setCtaText(ad.ctaText);
    setStartDate(toDateTimeLocalInput(ad.startDate));
    setEndDate(toDateTimeLocalInput(ad.endDate));
    setPriority(ad.priority);
    setStatus(ad.status);
    setFeedback(null);
    setEditorOpen(true);
  };

  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingImage(true);
    setFeedback(null);
    try {
      const uploaded = await uploadAdminAdvertisementImage(file);
      setImageUrl(uploaded.imageUrl);
      setImageStorageKey(uploaded.imageStorageKey);
      setImageMimeType(uploaded.imageMimeType);
      setImageSizeBytes(uploaded.imageSizeBytes);
      setFeedback({
        type: 'success',
        text: `Banner image uploaded securely (${(uploaded.imageSizeBytes / 1024).toFixed(0)} KB).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Banner image upload failed.',
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveAdvertisement = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!imageUrl.trim()) {
      setFeedback({
        type: 'error',
        text: 'Please upload a banner image before saving this advertisement.',
      });
      return;
    }

    const startIso = new Date(startDate).toISOString();
    const endIso = new Date(endDate).toISOString();
    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      setFeedback({ type: 'error', text: 'End date must be later than start date.' });
      return;
    }

    const payload: AdvertisementFormPayload = {
      title: title.trim(),
      description: description.trim() || null,
      imageUrl: imageUrl.trim(),
      imageStorageKey,
      imageMimeType,
      imageSizeBytes,
      type,
      placement,
      targetCategory: targetCategory.trim() || null,
      destinationUrl: destinationUrl.trim(),
      ctaText: ctaText.trim() || 'Explore Now',
      startDate: startIso,
      endDate: endIso,
      priority: Number(priority) || 0,
      status,
    };

    setSaving(true);
    try {
      if (editingAd) {
        await updateAdminAdvertisement(editingAd.id, payload);
        setFeedback({ type: 'success', text: `Advertisement "${payload.title}" updated.` });
      } else {
        await createAdminAdvertisement(payload);
        setFeedback({ type: 'success', text: `Advertisement "${payload.title}" created.` });
      }
      setEditorOpen(false);
      await loadAdvertisements();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save advertisement.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (ad: AdminAdvertisement) => {
    setBusyAdId(ad.id);
    setFeedback(null);
    try {
      const res = await approveAdminAdvertisement(ad.id);
      setFeedback({
        type: 'success',
        text: `"${ad.title}" approved (${res.advertisement.status}).`,
      });
      await loadAdvertisements();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Approval failed.',
      });
    } finally {
      setBusyAdId(null);
    }
  };

  const handleTogglePauseActivate = async (ad: AdminAdvertisement) => {
    const nextStatus: AdvertisementStatus = ad.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    setBusyAdId(ad.id);
    setFeedback(null);
    try {
      await updateAdminAdvertisementStatus(ad.id, nextStatus);
      setFeedback({
        type: 'success',
        text: `"${ad.title}" status updated to ${nextStatus}.`,
      });
      await loadAdvertisements();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Status update failed.',
      });
    } finally {
      setBusyAdId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget || rejectReason.trim().length < 3) return;
    setBusyAdId(rejectTarget.id);
    setFeedback(null);
    try {
      await rejectAdminAdvertisement(rejectTarget.id, rejectReason.trim());
      setFeedback({ type: 'success', text: `"${rejectTarget.title}" marked REJECTED.` });
      setRejectTarget(null);
      setRejectReason('');
      await loadAdvertisements();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Rejection failed.',
      });
    } finally {
      setBusyAdId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyAdId(deleteTarget.id);
    setFeedback(null);
    try {
      await deleteAdminAdvertisement(deleteTarget.id);
      setFeedback({
        type: 'success',
        text: `"${deleteTarget.title}" permanently deleted along with its banner asset.`,
      });
      setDeleteTarget(null);
      await loadAdvertisements();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Deletion failed.',
      });
    } finally {
      setBusyAdId(null);
    }
  };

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
            Create, schedule, approve, pause, and measure homepage banners and sponsored marketplace
            placements.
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
              <span>Analytics</span>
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
              onClick={openCreateModal}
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

      {/* Real Database KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
        {[
          { label: 'Total Ads', value: summary.total, accent: 'text-[#593B2A]' },
          { label: 'Active', value: summary.active, accent: 'text-emerald-700' },
          { label: 'Pending', value: summary.pending, accent: 'text-amber-700' },
          { label: 'Scheduled', value: summary.scheduled, accent: 'text-blue-700' },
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
          </div>
        ))}
      </div>

      {subView === 'campaigns' ? (
        <div className="bg-white rounded-2xl border border-[#EADBC2] overflow-hidden">
          {/* Filters Toolbar */}
          <div className="p-4 border-b border-[#EADBC2] bg-[#FFFDF9] flex flex-col md:flex-row md:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8A7158] absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search title, category, or destination URL..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619] focus:outline-none focus:ring-2 focus:ring-[#F5B82E]"
              />
            </div>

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
              <option value="ACTIVE">Active</option>
              <option value="PENDING">Pending</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="PAUSED">Paused</option>
              <option value="DRAFT">Draft</option>
              <option value="REJECTED">Rejected</option>
              <option value="EXPIRED">Expired</option>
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
              <option value="">All Placements</option>
              {(Object.keys(ADVERTISEMENT_PLACEMENT_LABELS) as AdvertisementPlacement[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {ADVERTISEMENT_PLACEMENT_LABELS[key]}
                  </option>
                )
              )}
            </select>
          </div>

          {/* Management Table */}
          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-xs text-[#6E5644]">
                Loading advertisements from database...
              </div>
            ) : ads.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Megaphone className="w-10 h-10 text-[#C98A09]/60 mx-auto" />
                <div>
                  <p className="text-sm font-bold text-[#593B2A]">No advertisements found</p>
                  <p className="text-xs text-[#6E5644] mt-1">
                    {search || statusFilter || placementFilter
                      ? 'Try clearing your search or filter criteria.'
                      : 'Create your first homepage banner or sponsored marketplace placement.'}
                  </p>
                </div>
                {canCreateOrEdit && !search && !statusFilter && !placementFilter && (
                  <button
                    type="button"
                    onClick={openCreateModal}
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
                    <th className="px-4 py-3 font-bold">Banner &amp; Title</th>
                    <th className="px-3 py-3 font-bold">Type &amp; Placement</th>
                    <th className="px-3 py-3 font-bold">Schedule</th>
                    <th className="px-3 py-3 font-bold">Status</th>
                    <th className="px-3 py-3 font-bold text-right">Impressions</th>
                    <th className="px-3 py-3 font-bold text-right">Clicks</th>
                    <th className="px-3 py-3 font-bold text-right">CTR</th>
                    <th className="px-4 py-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADBC2]">
                  {ads.map((ad) => (
                    <tr key={ad.id} className="hover:bg-[#FFFDF9]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          <img
                            src={ad.imageUrl}
                            alt={ad.title}
                            className="w-16 h-10 rounded-lg object-cover border border-[#EADBC2] bg-[#382619] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-[#382619] truncate max-w-[200px]">
                              {ad.title}
                            </p>
                            <p className="text-[11px] text-[#6E5644] truncate max-w-[200px]">
                              Priority {ad.priority} · CTA: {ad.ctaText}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-[#593B2A]">
                          {ADVERTISEMENT_TYPE_LABELS[ad.type]}
                        </p>
                        <p className="text-[11px] text-[#6E5644]">
                          {ADVERTISEMENT_PLACEMENT_LABELS[ad.placement]}
                        </p>
                        {ad.targetCategory && (
                          <p className="text-[10px] font-semibold text-[#9A5D0A]">
                            Category: {ad.targetCategory}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-[11px] text-[#593B2A]">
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
                            className="text-[10px] text-red-700 mt-1 max-w-[140px] truncate"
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
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewAd(ad)}
                            title="Preview banner"
                            className="p-1.5 rounded-lg border border-[#EADBC2] text-[#593B2A] hover:bg-[#FFF9ED] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {canCreateOrEdit && (
                            <button
                              type="button"
                              onClick={() => openEditModal(ad)}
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
                                disabled={busyAdId === ad.id}
                                onClick={() => void handleApprove(ad)}
                                title="Approve advertisement"
                                className="p-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            )}

                          {canModerate && ad.status === 'ACTIVE' && (
                            <button
                              type="button"
                              disabled={busyAdId === ad.id}
                              onClick={() => void handleTogglePauseActivate(ad)}
                              title="Pause advertisement"
                              className="p-1.5 rounded-lg border border-orange-300 bg-orange-50 text-orange-700 hover:bg-orange-100 cursor-pointer disabled:opacity-50"
                            >
                              <PauseCircle className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {canApprove && ad.status === 'PAUSED' && (
                            <button
                              type="button"
                              disabled={busyAdId === ad.id}
                              onClick={() => void handleTogglePauseActivate(ad)}
                              title="Activate advertisement"
                              className="p-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                            >
                              <PlayCircle className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {canModerate && ad.status !== 'REJECTED' && (
                            <button
                              type="button"
                              disabled={busyAdId === ad.id}
                              onClick={() => {
                                setRejectTarget(ad);
                                setRejectReason(ad.rejectionReason ?? '');
                              }}
                              title="Reject advertisement"
                              className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              disabled={busyAdId === ad.id}
                              onClick={() => setDeleteTarget(ad)}
                              title="Delete advertisement"
                              className="p-1.5 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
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
        /* Analytics Panel */
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-[#EADBC2] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#593B2A] inline-flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#C98A09]" />
                  <span>Real Advertisement Performance</span>
                </h3>
                <p className="text-xs text-[#6E5644]">
                  Live impressions, clicks, and click-through rates recorded from marketplace
                  visitors.
                </p>
              </div>
              <div className="inline-flex p-1 rounded-xl bg-[#FFF9ED] border border-[#EADBC2]">
                {([7, 14, 30, 90] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setAnalyticsDays(d)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      analyticsDays === d ? 'bg-[#593B2A] text-white' : 'text-[#593B2A]'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            {loadingAnalytics || !analytics ? (
              <p className="text-xs text-[#6E5644] py-6 text-center">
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

                {/* Per-Ad Breakdown */}
                <div className="overflow-x-auto border border-[#EADBC2] rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FFF9ED] border-b border-[#EADBC2] text-[#593B2A]">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Advertisement</th>
                        <th className="px-3 py-2.5 font-bold">Placement</th>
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
                            <td className="px-4 py-2.5 font-bold text-[#382619]">{row.title}</td>
                            <td className="px-3 py-2.5 text-[#6E5644]">
                              {ADVERTISEMENT_PLACEMENT_LABELS[row.placement]}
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

                {/* Date-wise Summary (last 10 active or recent days) */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#593B2A] mb-2 inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#C98A09]" />
                    <span>Daily Activity (Recent 14 Days)</span>
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {analytics.daily.slice(-14).map((day) => (
                      <div
                        key={day.date}
                        className="rounded-lg border border-[#EADBC2] bg-[#FFFDF9] p-2.5 text-xs"
                      >
                        <p className="text-[10px] font-bold text-[#6E5644]">{day.date}</p>
                        <p className="text-xs font-bold text-[#382619] mt-1 tabular-nums">
                          {day.impressions} imp
                        </p>
                        <p className="text-[11px] font-semibold text-[#C98A09] tabular-nums">
                          {day.clicks} clicks ({day.ctr}%)
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Create / Edit Advertisement Modal with Live Banner Preview */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={editingAd ? 'Edit Advertisement' : 'Create Advertisement'}
        >
          <div className="bg-white rounded-2xl border border-[#EADBC2] shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 z-10 bg-white border-b border-[#EADBC2] px-5 py-4 flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold text-[#593B2A]">
                {editingAd ? 'Edit Advertisement' : 'Create New Advertisement'}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[#FFF9ED] text-[#593B2A] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAdvertisement} className="p-5 space-y-5">
              {/* Live Banner Preview */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#593B2A]">
                  Live Banner Preview
                </p>
                <div className="relative rounded-xl overflow-hidden border border-[#EADBC2] bg-[#2D1D13] min-h-[160px] flex items-end">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt={title || 'Banner preview'}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-[#EADBC2]/70 gap-1.5">
                      <ImageIcon className="w-8 h-8" />
                      <span className="text-xs font-medium">Upload a banner image below</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-r from-[#20130B]/90 via-[#2F1D12]/65 to-transparent" />
                  <span className="absolute top-2.5 left-3 px-2 py-0.5 rounded bg-black/55 text-[#F7DC94] text-[10px] font-bold uppercase tracking-wider">
                    Sponsored
                  </span>
                  <div className="relative z-10 w-full p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="max-w-md pt-4">
                      <p className="font-display text-lg font-extrabold text-white leading-tight">
                        {title.trim() || 'Your Campaign Headline Here'}
                      </p>
                      <p className="text-xs text-[#F5E9D4] mt-1 line-clamp-2">
                        {description.trim() ||
                          'Short promotional summary shown to LocalMarket visitors.'}
                      </p>
                    </div>
                    <span className="px-4 py-2 rounded-lg bg-[#F5B82E] text-[#382619] text-xs font-extrabold whitespace-nowrap self-start sm:self-end">
                      {ctaText.trim() || 'Explore Now'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Secure Image Upload */}
              <div className="rounded-xl border border-dashed border-[#D8C5A5] bg-[#FFF9ED] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-[#593B2A]">
                    Banner Image Upload <span className="text-red-600">*</span>
                  </p>
                  <p className="text-[11px] text-[#6E5644]">
                    JPG, PNG, or WEBP up to 5 MB. Stored securely on server storage (1200×400
                    recommended).
                  </p>
                  {imageUrl && (
                    <p className="text-[11px] font-semibold text-emerald-700 truncate max-w-md">
                      Ready: {imageUrl}
                    </p>
                  )}
                </div>

                <label className="px-4 py-2 rounded-xl bg-[#593B2A] hover:bg-[#3B2518] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5 text-[#F5B82E]" />
                  <span>{uploadingImage ? 'Uploading...' : 'Choose Image'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingImage}
                    onChange={handleImageFileSelect}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#593B2A] mb-1">
                    Title <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={140}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Summer AC Maintenance & Inverter Deals in Peshawar"
                    className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-[#FFFDF9] text-xs text-[#382619]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#593B2A] mb-1">
                    Short Description
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief offer or highlight displayed on the banner..."
                    className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-[#FFFDF9] text-xs text-[#382619]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#593B2A] mb-1">
                    Advertisement Type
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as AdvertisementType)}
                    className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619]"
                  >
                    {(Object.keys(ADVERTISEMENT_TYPE_LABELS) as AdvertisementType[]).map((k) => (
                      <option key={k} value={k}>
                        {ADVERTISEMENT_TYPE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#593B2A] mb-1">
                    Placement Location
                  </label>
                  <select
                    value={placement}
                    onChange={(e) => setPlacement(e.target.value as AdvertisementPlacement)}
                    className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619]"
                  >
                    {(
                      Object.keys(ADVERTISEMENT_PLACEMENT_LABELS) as AdvertisementPlacement[]
                    ).map((k) => (
                      <option key={k} value={k}>
                        {ADVERTISEMENT_PLACEMENT_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#593B2A] mb-1">
                    Destination URL <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={destinationUrl}
                    onChange={(e) => setDestinationUrl(e.target.value)}
                    placeholder="/buy-sell, /services, or https://..."
                    className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-[#FFFDF9] text-xs text-[#382619]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#593B2A] mb-1">
                    CTA Button Text
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    value={ctaText}
                    onChange={(e) => setCtaText(e.target.value)}
                    placeholder="Explore Now"
                    className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-[#FFFDF9] text-xs text-[#382619]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#593B2A] mb-1">
                    Target Category <span className="font-normal text-[#8A7158]">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={targetCategory}
                    onChange={(e) => setTargetCategory(e.target.value)}
                    placeholder="e.g. Vehicles, Property, Electrician"
                    className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-[#FFFDF9] text-xs text-[#382619]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#593B2A] mb-1">
                      Priority (0–1000)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={priority}
                      onChange={(e) => setPriority(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-[#FFFDF9] text-xs tabular-nums text-[#382619]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#593B2A] mb-1">Status</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as AdvertisementStatus)}
                      className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619]"
                    >
                      <option value="ACTIVE">Active (Publish)</option>
                      <option value="SCHEDULED">Scheduled</option>
                      <option value="PENDING">Pending Approval</option>
                      <option value="DRAFT">Draft</option>
                      <option value="PAUSED">Paused</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#593B2A] mb-1">
                    Start Date &amp; Time <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-[#FFFDF9] text-xs text-[#382619]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#593B2A] mb-1">
                    End Date &amp; Time <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-[#FFFDF9] text-xs text-[#382619]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EADBC2]">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#EADBC2] text-xs font-bold text-[#593B2A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingImage}
                  className="px-5 py-2 rounded-xl bg-[#593B2A] hover:bg-[#3B2518] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : editingAd
                      ? 'Save Changes'
                      : 'Create Advertisement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewAd && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setPreviewAd(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#EADBC2] shadow-2xl max-w-2xl w-full p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold text-[#593B2A]">
                Advertisement Preview
              </h3>
              <button
                type="button"
                onClick={() => setPreviewAd(null)}
                className="p-1 text-[#593B2A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative rounded-xl overflow-hidden border border-[#EADBC2] bg-[#2D1D13] min-h-[200px] flex items-end">
              <img
                src={previewAd.imageUrl}
                alt={previewAd.title}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#20130B]/90 via-[#2F1D12]/65 to-transparent" />
              <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/55 text-[#F7DC94] text-[10px] font-bold uppercase tracking-wider">
                Sponsored
              </span>
              <div className="relative z-10 w-full p-5 flex items-end justify-between gap-4">
                <div>
                  <p className="font-display text-xl font-extrabold text-white">
                    {previewAd.title}
                  </p>
                  {previewAd.description && (
                    <p className="text-xs text-[#F5E9D4] mt-1">{previewAd.description}</p>
                  )}
                </div>
                <span className="px-4 py-2 rounded-lg bg-[#F5B82E] text-[#382619] text-xs font-extrabold whitespace-nowrap">
                  {previewAd.ctaText}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs text-[#6E5644]">
              <div>
                <strong className="text-[#593B2A]">Placement:</strong>{' '}
                {ADVERTISEMENT_PLACEMENT_LABELS[previewAd.placement]}
              </div>
              <div>
                <strong className="text-[#593B2A]">Status:</strong> {previewAd.status}
              </div>
              <div className="flex items-center gap-1 truncate">
                <strong className="text-[#593B2A]">URL:</strong>
                <span className="truncate">{previewAd.destinationUrl}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setRejectTarget(null)}
        >
          <form
            onSubmit={handleConfirmReject}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-[#EADBC2] shadow-2xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center gap-2 text-red-700">
              <ShieldAlert className="w-5 h-5" />
              <h3 className="font-display text-base font-extrabold">Reject Advertisement</h3>
            </div>
            <p className="text-xs text-[#6E5644]">
              Provide a clear reason for rejecting <strong>{rejectTarget.title}</strong>. This will
              be logged in AdminAuditLog.
            </p>
            <textarea
              required
              minLength={3}
              maxLength={300}
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Banner violates LocalMarket ad guidelines or invalid destination link"
              className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] text-xs text-[#382619]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-[#EADBC2] text-xs font-bold text-[#593B2A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAdId === rejectTarget.id}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Confirm Reject
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 2-Step Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-red-200 shadow-2xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center gap-2 text-red-700">
              <Trash2 className="w-5 h-5" />
              <h3 className="font-display text-base font-extrabold">Delete Advertisement?</h3>
            </div>
            <p className="text-xs text-[#6E5644] leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <strong className="text-[#382619]">{deleteTarget.title}</strong>? Its analytics
              history and uploaded banner file will also be removed. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-[#EADBC2] text-xs font-bold text-[#593B2A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAdId === deleteTarget.id}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {busyAdId === deleteTarget.id ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
