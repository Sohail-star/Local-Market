import React, { useEffect, useState } from 'react';
import {
  Archive,
  CalendarClock,
  Check,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  Info,
  Megaphone,
  Monitor,
  ShieldAlert,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PRODUCT_CATEGORY_GROUP } from '../../data/categories';
import { PAKISTAN_LOCATIONS } from '../../data/locations';
import { ALL_SERVICE_CATEGORIES } from '../../data/marketplaceData';
import {
  AdminAdvertisement,
  AdminAdvertisementDetailResponse,
  ADVERTISEMENT_PLACEMENT_LABELS,
  ADVERTISEMENT_STATUS_LABELS,
  ADVERTISEMENT_TYPE_LABELS,
  AdvertisementFormPayload,
  AdvertisementPlacement,
  AdvertisementStatus,
  AdvertisementType,
  ALL_ADVERTISEMENT_PLACEMENTS,
  fetchAdminAdvertisementDetail,
  isSafeAdDestination,
  PRIMARY_ADVERTISEMENT_TYPES,
  TARGET_AUDIENCE_OPTIONS,
  TargetAudience,
  uploadAdminAdvertisementImage,
} from '../../services/advertisementApi';

export const STATUS_BADGE_CLASSES: Record<AdvertisementStatus, string> = {
  ACTIVE: 'bg-emerald-50 border-emerald-300 text-emerald-800',
  APPROVED: 'bg-teal-50 border-teal-300 text-teal-800',
  SCHEDULED: 'bg-blue-50 border-blue-300 text-blue-800',
  PENDING: 'bg-amber-50 border-amber-300 text-amber-800',
  DRAFT: 'bg-stone-100 border-stone-300 text-stone-700',
  PAUSED: 'bg-orange-50 border-orange-300 text-orange-800',
  REJECTED: 'bg-red-50 border-red-300 text-red-800',
  EXPIRED: 'bg-gray-100 border-gray-300 text-gray-600',
  ARCHIVED: 'bg-zinc-100 border-zinc-300 text-zinc-700',
};

const ALL_PROVINCES = PAKISTAN_LOCATIONS.map((entry) => entry.province);
const ALL_CITIES = PAKISTAN_LOCATIONS.flatMap((entry) => entry.cities.map((c) => c.city));
const ALL_PRODUCT_CATEGORIES = PRODUCT_CATEGORY_GROUP.items.map((item) => item.name);

export function toDateTimeLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function getDefaultDateWindow(): { start: string; end: string } {
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  return {
    start: toDateTimeLocalInput(now.toISOString()),
    end: toDateTimeLocalInput(nextMonth.toISOString()),
  };
}

function toggleStringItem(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

// =============================================================================
// 1. Create / Edit Advertisement Modal
// =============================================================================

interface AdEditorModalProps {
  open: boolean;
  editingAd: AdminAdvertisement | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: AdvertisementFormPayload) => Promise<void>;
}

export const AdEditorModal: React.FC<AdEditorModalProps> = ({
  open,
  editingAd,
  saving,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [fullDescription, setFullDescription] = useState('');
  const [advertiserName, setAdvertiserName] = useState('');
  const [advertiserContact, setAdvertiserContact] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('/buy-sell');
  const [ctaText, setCtaText] = useState('Explore Now');

  const [type, setType] = useState<AdvertisementType>('GENERAL_ADVERTISEMENT');
  const [placements, setPlacements] = useState<AdvertisementPlacement[]>(['HOMEPAGE_TOP_CAROUSEL']);
  const [targetAudiences, setTargetAudiences] = useState<TargetAudience[]>(['ALL_VISITORS']);
  const [targetProvinces, setTargetProvinces] = useState<string[]>([]);
  const [targetCities, setTargetCities] = useState<string[]>([]);
  const [targetProductCategories, setTargetProductCategories] = useState<string[]>([]);
  const [targetServiceCategories, setTargetServiceCategories] = useState<string[]>([]);
  const [targetCategory, setTargetCategory] = useState('');

  const [imageUrl, setImageUrl] = useState('');
  const [imageStorageKey, setImageStorageKey] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imageSizeBytes, setImageSizeBytes] = useState<number | null>(null);
  const [mobileImageUrl, setMobileImageUrl] = useState('');
  const [mobileImageStorageKey, setMobileImageStorageKey] = useState<string | null>(null);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [priority, setPriority] = useState(10);
  const [sortOrder, setSortOrder] = useState(0);
  const [status, setStatus] = useState<AdvertisementStatus>('ACTIVE');

  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [uploadingDesktop, setUploadingDesktop] = useState(false);
  const [uploadingMobile, setUploadingMobile] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setUploadNotice(null);
    setPreviewDevice('desktop');

    if (editingAd) {
      setTitle(editingAd.title);
      setDescription(editingAd.description ?? '');
      setFullDescription(editingAd.fullDescription ?? '');
      setAdvertiserName(editingAd.advertiserName ?? '');
      setAdvertiserContact(editingAd.advertiserContact ?? '');
      setDestinationUrl(editingAd.destinationUrl);
      setCtaText(editingAd.ctaText || 'Explore Now');
      setType(editingAd.type);
      setPlacements(
        editingAd.placements && editingAd.placements.length > 0
          ? editingAd.placements
          : [editingAd.placement]
      );
      setTargetAudiences(
        editingAd.targetAudiences && editingAd.targetAudiences.length > 0
          ? editingAd.targetAudiences
          : ['ALL_VISITORS']
      );
      setTargetProvinces(editingAd.targetProvinces ?? []);
      setTargetCities(editingAd.targetCities ?? []);
      setTargetProductCategories(editingAd.targetProductCategories ?? []);
      setTargetServiceCategories(editingAd.targetServiceCategories ?? []);
      setTargetCategory(editingAd.targetCategory ?? '');
      setImageUrl(editingAd.imageUrl);
      setImageStorageKey(editingAd.imageStorageKey);
      setImageMimeType(editingAd.imageMimeType);
      setImageSizeBytes(editingAd.imageSizeBytes);
      setMobileImageUrl(editingAd.mobileImageUrl ?? '');
      setMobileImageStorageKey(editingAd.mobileImageStorageKey ?? null);
      setStartDate(toDateTimeLocalInput(editingAd.startDate));
      setEndDate(toDateTimeLocalInput(editingAd.endDate));
      setPriority(editingAd.priority);
      setSortOrder(editingAd.sortOrder ?? 0);
      setStatus(editingAd.status);
    } else {
      const win = getDefaultDateWindow();
      setTitle('');
      setDescription('');
      setFullDescription('');
      setAdvertiserName('');
      setAdvertiserContact('');
      setDestinationUrl('/buy-sell');
      setCtaText('Explore Now');
      setType('GENERAL_ADVERTISEMENT');
      setPlacements(['HOMEPAGE_TOP_CAROUSEL']);
      setTargetAudiences(['ALL_VISITORS']);
      setTargetProvinces([]);
      setTargetCities([]);
      setTargetProductCategories([]);
      setTargetServiceCategories([]);
      setTargetCategory('');
      setImageUrl('');
      setImageStorageKey(null);
      setImageMimeType(null);
      setImageSizeBytes(null);
      setMobileImageUrl('');
      setMobileImageStorageKey(null);
      setStartDate(win.start);
      setEndDate(win.end);
      setPriority(10);
      setSortOrder(0);
      setStatus('ACTIVE');
    }
  }, [open, editingAd]);

  if (!open) return null;

  const togglePlacement = (p: AdvertisementPlacement) => {
    setPlacements((prev) =>
      prev.includes(p) ? prev.filter((item) => item !== p) : [...prev, p]
    );
  };

  const toggleAudience = (audience: TargetAudience) => {
    if (audience === 'ALL_VISITORS') {
      setTargetAudiences(['ALL_VISITORS']);
      return;
    }
    setTargetAudiences((prev) => {
      const withoutAll = prev.filter((item) => item !== 'ALL_VISITORS');
      const next = withoutAll.includes(audience)
        ? withoutAll.filter((item) => item !== audience)
        : [...withoutAll, audience];
      return next.length > 0 ? next : ['ALL_VISITORS'];
    });
  };

  const handleUploadBanner = async (
    e: React.ChangeEvent<HTMLInputElement>,
    variant: 'desktop' | 'mobile'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFormError(null);
    setUploadNotice(null);
    if (variant === 'desktop') setUploadingDesktop(true);
    else setUploadingMobile(true);

    try {
      const uploaded = await uploadAdminAdvertisementImage(file);
      if (variant === 'desktop') {
        setImageUrl(uploaded.imageUrl);
        setImageStorageKey(uploaded.imageStorageKey);
        setImageMimeType(uploaded.imageMimeType);
        setImageSizeBytes(uploaded.imageSizeBytes);
        setUploadNotice(
          `Desktop banner uploaded (${Math.max(1, Math.round(uploaded.imageSizeBytes / 1024))} KB).`
        );
      } else {
        setMobileImageUrl(uploaded.imageUrl);
        setMobileImageStorageKey(uploaded.imageStorageKey);
        setUploadNotice(
          `Mobile banner uploaded (${Math.max(1, Math.round(uploaded.imageSizeBytes / 1024))} KB).`
        );
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Banner image upload failed.');
    } finally {
      if (variant === 'desktop') setUploadingDesktop(false);
      else setUploadingMobile(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (title.trim().length < 3) {
      setFormError('Advertisement title must be at least 3 characters.');
      return;
    }
    if (!imageUrl.trim()) {
      setFormError('Please upload a desktop banner image before saving.');
      return;
    }
    if (placements.length === 0) {
      setFormError('Please select at least one placement location.');
      return;
    }
    if (!isSafeAdDestination(destinationUrl)) {
      setFormError('Destination URL must be an internal route (e.g. /buy-sell) or valid http(s) URL.');
      return;
    }
    const startMs = new Date(startDate).getTime();
    const endMs = new Date(endDate).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      setFormError('End date and time must be later than start date and time.');
      return;
    }

    const payload: AdvertisementFormPayload = {
      title: title.trim(),
      description: description.trim() || null,
      fullDescription: fullDescription.trim() || null,
      advertiserName: advertiserName.trim() || null,
      advertiserContact: advertiserContact.trim() || null,
      imageUrl: imageUrl.trim(),
      imageStorageKey,
      imageMimeType,
      imageSizeBytes,
      mobileImageUrl: mobileImageUrl.trim() || null,
      mobileImageStorageKey: mobileImageUrl.trim() ? mobileImageStorageKey : null,
      type,
      placement: placements[0],
      placements,
      targetCategory: targetCategory.trim() || null,
      targetAudiences,
      targetProvinces,
      targetCities,
      targetProductCategories,
      targetServiceCategories,
      destinationUrl: destinationUrl.trim(),
      ctaText: ctaText.trim() || 'Explore Now',
      startDate: new Date(startMs).toISOString(),
      endDate: new Date(endMs).toISOString(),
      priority: Math.max(0, Math.min(1000, Number(priority) || 0)),
      sortOrder: Math.max(0, Math.min(1000, Number(sortOrder) || 0)),
      status,
    };

    try {
      await onSubmit(payload);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save advertisement.');
    }
  };

  const activePreviewImg =
    previewDevice === 'mobile' && mobileImageUrl ? mobileImageUrl : imageUrl;

  const selectableTypes: AdvertisementType[] = PRIMARY_ADVERTISEMENT_TYPES.includes(type)
    ? PRIMARY_ADVERTISEMENT_TYPES
    : [type, ...PRIMARY_ADVERTISEMENT_TYPES];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={editingAd ? 'Edit Advertisement' : 'Create Advertisement'}
    >
      <div className="bg-white rounded-2xl border border-[#EADBC2] shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-20 bg-white border-b border-[#EADBC2] px-5 py-4 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-extrabold text-[#593B2A]">
              {editingAd ? 'Edit Advertisement' : 'Create New Advertisement'}
            </h3>
            <p className="text-[11px] text-[#6E5644]">
              Configure creative banners, placements, audience/location targeting, and active schedule.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#FFF9ED] text-[#593B2A] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-6">
          {formError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-900">
              {formError}
            </div>
          )}
          {uploadNotice && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
              {uploadNotice}
            </div>
          )}

          {/* Live Banner Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#593B2A]">
                Live Banner Preview
              </p>
              <div className="inline-flex p-0.5 rounded-lg bg-[#FFF9ED] border border-[#EADBC2]">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                    previewDevice === 'desktop' ? 'bg-[#593B2A] text-white' : 'text-[#593B2A]'
                  }`}
                >
                  <Monitor className="w-3 h-3" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                    previewDevice === 'mobile' ? 'bg-[#593B2A] text-white' : 'text-[#593B2A]'
                  }`}
                >
                  <Smartphone className="w-3 h-3" />
                  <span>Mobile</span>
                </button>
              </div>
            </div>

            <div
              className={`relative rounded-xl overflow-hidden border border-[#EADBC2] bg-[#2D1D13] flex items-end mx-auto transition-all ${
                previewDevice === 'mobile' ? 'max-w-[360px] min-h-[160px]' : 'w-full min-h-[165px]'
              }`}
            >
              {activePreviewImg ? (
                <img
                  src={activePreviewImg}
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
              <span className="absolute top-2.5 left-3 px-2 py-0.5 rounded bg-black/60 text-[#F7DC94] text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1">
                <Megaphone className="w-3 h-3 text-[#F5B82E]" />
                <span>Sponsored</span>
              </span>
              <div className="relative z-10 w-full p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="max-w-md pt-5">
                  {advertiserName.trim() && (
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#F7DC94]">
                      {advertiserName.trim()}
                    </p>
                  )}
                  <p className="font-display text-lg font-extrabold text-white leading-tight">
                    {title.trim() || 'Your Campaign Headline Here'}
                  </p>
                  <p className="text-xs text-[#F5E9D4] mt-1 line-clamp-2">
                    {description.trim() ||
                      'Short promotional summary shown to LocalMarket visitors.'}
                  </p>
                </div>
                <span className="px-4 py-2 rounded-xl bg-[#F5B82E] text-[#382619] text-xs font-extrabold whitespace-nowrap self-start sm:self-end">
                  {ctaText.trim() || 'Explore Now'}
                </span>
              </div>
            </div>
          </div>

          {/* Section 1: Basic Information */}
          <section className="rounded-xl border border-[#EADBC2] bg-[#FFFDF9] p-4 space-y-3.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#593B2A]">
              1. Basic Information
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#593B2A] mb-1">
                  Advertisement Title *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Summer Mobile & AC Service Deals in Peshawar"
                  className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#593B2A] mb-1">
                  Short Description (shown on banners &amp; cards)
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Concise one-line value proposition for shoppers..."
                  className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#593B2A] mb-1">
                  Full Campaign Description / Internal Notes
                </label>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={fullDescription}
                  onChange={(e) => setFullDescription(e.target.value)}
                  placeholder="Detailed campaign terms, offer highlights, or fulfillment details..."
                  className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#593B2A] mb-1">
                  Destination URL *
                </label>
                <input
                  type="text"
                  required
                  value={destinationUrl}
                  onChange={(e) => setDestinationUrl(e.target.value)}
                  placeholder="/buy-sell or https://example.com"
                  className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619]"
                />
                {destinationUrl.trim() && !isSafeAdDestination(destinationUrl) && (
                  <p className="text-[11px] text-red-700 font-semibold mt-1">
                    Must start with &quot;/&quot; or &quot;https://&quot; / &quot;http://&quot;.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#593B2A] mb-1">
                  Call-To-Action (CTA) Text *
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  placeholder="Explore Now"
                  className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#593B2A] mb-1">
                  Advertiser / Business Name
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={advertiserName}
                  onChange={(e) => setAdvertiserName(e.target.value)}
                  placeholder="e.g. Khyber Electronics or LocalMarket"
                  className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#593B2A] mb-1">
                  Advertiser Contact (Phone / Email)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={advertiserContact}
                  onChange={(e) => setAdvertiserContact(e.target.value)}
                  placeholder="0300-1234567 or ads@business.pk"
                  className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619]"
                />
              </div>
            </div>
          </section>

          {/* Section 2: Type & Placement Locations */}
          <section className="rounded-xl border border-[#EADBC2] bg-[#FFFDF9] p-4 space-y-3.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#593B2A]">
              2. Advertisement Type &amp; Placement Locations
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-[#593B2A] mb-1">
                  Advertisement Type *
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as AdvertisementType)}
                  className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs font-semibold text-[#382619]"
                >
                  {selectableTypes.map((key) => (
                    <option key={key} value={key}>
                      {ADVERTISEMENT_TYPE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#593B2A] mb-1">
                  General Category Tag (Optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={targetCategory}
                  onChange={(e) => setTargetCategory(e.target.value)}
                  placeholder="e.g. Mobiles, Vehicles, Electrician"
                  className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#593B2A]">
                  Placement Locations * ({placements.length} selected)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setPlacements(
                      placements.length === ALL_ADVERTISEMENT_PLACEMENTS.length
                        ? ['HOMEPAGE_TOP_CAROUSEL']
                        : [...ALL_ADVERTISEMENT_PLACEMENTS]
                    )
                  }
                  className="text-[11px] font-bold text-[#9A5D0A] hover:underline cursor-pointer"
                >
                  {placements.length === ALL_ADVERTISEMENT_PLACEMENTS.length
                    ? 'Select Hero Only'
                    : 'Select All 9 Placements'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {ALL_ADVERTISEMENT_PLACEMENTS.map((slot) => {
                  const selected = placements.includes(slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => togglePlacement(slot)}
                      className={`text-left px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#FFF4D6] border-[#F5B82E] text-[#382619]'
                          : 'bg-white border-[#EADBC2] text-[#6E5644] hover:border-[#C98A09]'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          selected
                            ? 'bg-[#593B2A] border-[#593B2A] text-white'
                            : 'bg-white border-[#D8C5A5]'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3" />}
                      </span>
                      <span className="leading-tight">{ADVERTISEMENT_PLACEMENT_LABELS[slot]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Section 3: Target Audience, Geo & Category Rules */}
          <section className="rounded-xl border border-[#EADBC2] bg-[#FFFDF9] p-4 space-y-4">
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#593B2A]">
                3. Audience, Location &amp; Category Targeting
              </h4>
              <p className="text-[11px] text-[#6E5644] mt-0.5">
                Leave provinces, cities, or categories unselected to display nationwide across all categories.
              </p>
            </div>

            {/* Target Audiences */}
            <div>
              <label className="block text-xs font-bold text-[#593B2A] mb-1.5">
                Target Audience
              </label>
              <div className="flex flex-wrap gap-2">
                {TARGET_AUDIENCE_OPTIONS.map((opt) => {
                  const active = targetAudiences.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleAudience(opt.value)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#593B2A] border-[#593B2A] text-white'
                          : 'bg-white border-[#EADBC2] text-[#593B2A] hover:bg-[#FFF9ED]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target Provinces */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#593B2A]">
                  Target Provinces ({targetProvinces.length === 0 ? 'All Pakistan' : targetProvinces.length})
                </label>
                {targetProvinces.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTargetProvinces([])}
                    className="text-[11px] font-bold text-[#9A5D0A] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_PROVINCES.map((prov) => {
                  const active = targetProvinces.includes(prov);
                  return (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => setTargetProvinces((prev) => toggleStringItem(prev, prov))}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#F5B82E] border-[#E0A11B] text-[#382619] font-bold'
                          : 'bg-white border-[#EADBC2] text-[#593B2A] hover:bg-[#FFF9ED]'
                      }`}
                    >
                      {prov}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target Cities */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#593B2A]">
                  Target Cities ({targetCities.length === 0 ? 'All Cities' : targetCities.length})
                </label>
                {targetCities.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTargetCities([])}
                    className="text-[11px] font-bold text-[#9A5D0A] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_CITIES.map((city) => {
                  const active = targetCities.includes(city);
                  return (
                    <button
                      key={city}
                      type="button"
                      onClick={() => setTargetCities((prev) => toggleStringItem(prev, city))}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#F5B82E] border-[#E0A11B] text-[#382619] font-bold'
                          : 'bg-white border-[#EADBC2] text-[#593B2A] hover:bg-[#FFF9ED]'
                      }`}
                    >
                      {city}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target Product Categories */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#593B2A]">
                  Target Product Categories (
                  {targetProductCategories.length === 0 ? 'All' : targetProductCategories.length})
                </label>
                {targetProductCategories.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTargetProductCategories([])}
                    className="text-[11px] font-bold text-[#9A5D0A] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_PRODUCT_CATEGORIES.map((cat) => {
                  const active = targetProductCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setTargetProductCategories((prev) => toggleStringItem(prev, cat))
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#593B2A] border-[#593B2A] text-white'
                          : 'bg-white border-[#EADBC2] text-[#593B2A] hover:bg-[#FFF9ED]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target Service Categories */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#593B2A]">
                  Target Service Categories (
                  {targetServiceCategories.length === 0 ? 'All' : targetServiceCategories.length})
                </label>
                {targetServiceCategories.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTargetServiceCategories([])}
                    className="text-[11px] font-bold text-[#9A5D0A] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                {ALL_SERVICE_CATEGORIES.map((cat) => {
                  const active = targetServiceCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setTargetServiceCategories((prev) => toggleStringItem(prev, cat))
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#593B2A] border-[#593B2A] text-white'
                          : 'bg-white border-[#EADBC2] text-[#593B2A] hover:bg-[#FFF9ED]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Section 4: Banners, Schedule & Display Settings */}
          <section className="rounded-xl border border-[#EADBC2] bg-[#FFFDF9] p-4 space-y-4">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#593B2A]">
              4. Banner Media, Schedule &amp; Display Settings
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Desktop Banner Upload */}
              <div className="rounded-xl border border-dashed border-[#D8C5A5] bg-white p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#593B2A]">
                    Desktop Banner Image *
                  </span>
                  <span className="text-[10px] text-[#6E5644]">JPG/PNG/WEBP · max 5MB</span>
                </div>
                <label className="w-full py-2.5 px-3 rounded-lg bg-[#FFF9ED] hover:bg-[#FFF2D6] border border-[#EADBC2] text-xs font-bold text-[#593B2A] flex items-center justify-center gap-2 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#C98A09]" />
                  <span>
                    {uploadingDesktop
                      ? 'Uploading Desktop Banner...'
                      : imageUrl
                      ? 'Replace Desktop Banner'
                      : 'Upload Desktop Banner'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingDesktop}
                    onChange={(e) => void handleUploadBanner(e, 'desktop')}
                    className="hidden"
                  />
                </label>
                {imageUrl && (
                  <p className="text-[10px] text-emerald-700 font-semibold truncate">
                    Ready: {imageUrl}
                  </p>
                )}
              </div>

              {/* Optional Mobile Banner Upload */}
              <div className="rounded-xl border border-dashed border-[#D8C5A5] bg-white p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#593B2A]">
                    Mobile Banner Image (Optional)
                  </span>
                  {mobileImageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileImageUrl('');
                        setMobileImageStorageKey(null);
                      }}
                      className="text-[10px] font-bold text-red-700 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <label className="w-full py-2.5 px-3 rounded-lg bg-[#FFF9ED] hover:bg-[#FFF2D6] border border-[#EADBC2] text-xs font-bold text-[#593B2A] flex items-center justify-center gap-2 cursor-pointer">
                  <Smartphone className="w-3.5 h-3.5 text-[#C98A09]" />
                  <span>
                    {uploadingMobile
                      ? 'Uploading Mobile Banner...'
                      : mobileImageUrl
                      ? 'Replace Mobile Banner'
                      : 'Upload Mobile Banner'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingMobile}
                    onChange={(e) => void handleUploadBanner(e, 'mobile')}
                    className="hidden"
                  />
                </label>
                {mobileImageUrl ? (
                  <p className="text-[10px] text-emerald-700 font-semibold truncate">
                    Ready: {mobileImageUrl}
                  </p>
                ) : (
                  <p className="text-[10px] text-[#6E5644]">
                    Falls back to desktop banner automatically on small screens.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#593B2A] mb-1">
                  Start Date &amp; Time *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#593B2A] mb-1">
                  End Date &amp; Time *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs text-[#382619]"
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
                    className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs tabular-nums text-[#382619]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#593B2A] mb-1">
                    Sort Order (0–1000)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs tabular-nums text-[#382619]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#593B2A] mb-1">
                  Status *
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AdvertisementStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] bg-white text-xs font-semibold text-[#382619]"
                >
                  {(
                    ['ACTIVE', 'SCHEDULED', 'DRAFT', 'PENDING', 'APPROVED', 'PAUSED', 'ARCHIVED'] as AdvertisementStatus[]
                  ).map((st) => (
                    <option key={st} value={st}>
                      {ADVERTISEMENT_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#EADBC2]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#EADBC2] text-xs font-bold text-[#593B2A] hover:bg-[#FFF9ED] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingDesktop || uploadingMobile}
              className="px-5 py-2 rounded-xl bg-[#593B2A] hover:bg-[#3B2518] disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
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
  );
};

// =============================================================================
// 2. Advertisement Details & Audit History Modal
// =============================================================================

interface AdDetailsModalProps {
  adId: string | null;
  onClose: () => void;
  onEdit: (ad: AdminAdvertisement) => void;
}

export const AdDetailsModal: React.FC<AdDetailsModalProps> = ({ adId, onClose, onEdit }) => {
  const [detail, setDetail] = useState<AdminAdvertisementDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!adId) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    fetchAdminAdvertisementDetail(adId)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load advertisement details.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [adId]);

  if (!adId) return null;

  const ad = detail?.advertisement;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Advertisement Details"
    >
      <div className="bg-white rounded-2xl border border-[#EADBC2] shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-[#EADBC2] px-5 py-4 flex items-center justify-between">
          <h3 className="font-display text-base font-extrabold text-[#593B2A] inline-flex items-center gap-2">
            <Info className="w-4 h-4 text-[#C98A09]" />
            <span>Advertisement Details &amp; Audit History</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#FFF9ED] text-[#593B2A] cursor-pointer"
            aria-label="Close details"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {loading ? (
            <p className="text-xs text-[#6E5644] py-8 text-center">
              Loading full campaign record from PostgreSQL...
            </p>
          ) : error ? (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs font-semibold text-red-900">
              {error}
            </div>
          ) : ad ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl overflow-hidden border border-[#EADBC2] bg-[#382619]">
                  <img
                    src={ad.imageUrl}
                    alt={ad.title}
                    className="w-full h-40 object-cover"
                  />
                  <p className="px-3 py-1.5 bg-[#FFF9ED] text-[11px] font-bold text-[#593B2A]">
                    Desktop Banner
                  </p>
                </div>
                {ad.mobileImageUrl ? (
                  <div className="rounded-xl overflow-hidden border border-[#EADBC2] bg-[#382619]">
                    <img
                      src={ad.mobileImageUrl}
                      alt={`${ad.title} mobile`}
                      className="w-full h-40 object-cover"
                    />
                    <p className="px-3 py-1.5 bg-[#FFF9ED] text-[11px] font-bold text-[#593B2A]">
                      Mobile Banner
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#EADBC2] bg-[#FFFDF9] p-4 flex flex-col justify-center items-center text-center text-xs text-[#6E5644]">
                    <Smartphone className="w-6 h-6 text-[#C98A09]/60 mb-1" />
                    <p className="font-semibold text-[#593B2A]">No Separate Mobile Banner</p>
                    <p className="text-[11px]">Responsive desktop image is used on mobile.</p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-extrabold ${
                        STATUS_BADGE_CLASSES[ad.status]
                      }`}
                    >
                      {ad.status}
                    </span>
                    <span className="text-xs font-semibold text-[#6E5644]">
                      {ADVERTISEMENT_TYPE_LABELS[ad.type]}
                    </span>
                  </div>
                  <h4 className="font-display text-lg font-extrabold text-[#382619] mt-1">
                    {ad.title}
                  </h4>
                  {ad.description && (
                    <p className="text-xs text-[#5C432D] mt-1">{ad.description}</p>
                  )}
                  {ad.fullDescription && (
                    <p className="text-xs text-[#6E5644] mt-1.5 leading-relaxed">
                      {ad.fullDescription}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(ad);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#F5B82E] hover:bg-[#E5A71D] text-[#382619] text-xs font-extrabold cursor-pointer"
                >
                  Edit Campaign
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#FFF9ED] border border-[#EADBC2] p-3">
                  <p className="text-[11px] font-semibold text-[#6E5644]">Impressions</p>
                  <p className="text-lg font-extrabold text-[#382619] tabular-nums">
                    {ad.impressions.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FFF9ED] border border-[#EADBC2] p-3">
                  <p className="text-[11px] font-semibold text-[#6E5644]">Clicks</p>
                  <p className="text-lg font-extrabold text-[#382619] tabular-nums">
                    {ad.clicks.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FFF9ED] border border-[#EADBC2] p-3">
                  <p className="text-[11px] font-semibold text-[#6E5644]">CTR</p>
                  <p className="text-lg font-extrabold text-[#C98A09] tabular-nums">{ad.ctr}%</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#FFFDF9] border border-[#EADBC2] rounded-xl p-4">
                <div>
                  <p className="font-bold text-[#593B2A]">Destination &amp; CTA</p>
                  <p className="text-[#382619] break-all mt-0.5">{ad.destinationUrl}</p>
                  <p className="text-[#6E5644] mt-0.5">CTA: {ad.ctaText}</p>
                </div>
                <div>
                  <p className="font-bold text-[#593B2A]">Advertiser</p>
                  <p className="text-[#382619] mt-0.5">{ad.advertiserName || 'LocalMarket'}</p>
                  <p className="text-[#6E5644] mt-0.5">{ad.advertiserContact || '—'}</p>
                </div>
                <div>
                  <p className="font-bold text-[#593B2A]">Schedule &amp; Ordering</p>
                  <p className="text-[#382619] mt-0.5">
                    {new Date(ad.startDate).toLocaleString()} → {new Date(ad.endDate).toLocaleString()}
                  </p>
                  <p className="text-[#6E5644] mt-0.5 tabular-nums">
                    Priority {ad.priority} · Sort Order {ad.sortOrder}
                  </p>
                </div>
                <div>
                  <p className="font-bold text-[#593B2A]">Placements ({ad.placements.length})</p>
                  <p className="text-[#382619] mt-0.5">
                    {ad.placements.map((p) => ADVERTISEMENT_PLACEMENT_LABELS[p]).join(', ')}
                  </p>
                </div>
                <div className="sm:col-span-2 pt-2 border-t border-[#EADBC2]">
                  <p className="font-bold text-[#593B2A]">Targeting Rules</p>
                  <p className="text-[#382619] mt-0.5">
                    Audiences: {ad.targetAudiences.join(', ')} · Provinces:{' '}
                    {ad.targetProvinces.length > 0 ? ad.targetProvinces.join(', ') : 'All'} · Cities:{' '}
                    {ad.targetCities.length > 0 ? ad.targetCities.join(', ') : 'All'}
                  </p>
                  {(ad.targetProductCategories.length > 0 ||
                    ad.targetServiceCategories.length > 0 ||
                    ad.targetCategory) && (
                    <p className="text-[#6E5644] mt-0.5">
                      Categories:{' '}
                      {[
                        ...(ad.targetCategory ? [ad.targetCategory] : []),
                        ...ad.targetProductCategories,
                        ...ad.targetServiceCategories,
                      ].join(', ')}
                    </p>
                  )}
                </div>
              </div>

              {/* Audit Logs */}
              <div>
                <h5 className="text-xs font-extrabold uppercase tracking-wider text-[#593B2A] mb-2 inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#C98A09]" />
                  <span>Recent Audit Activity</span>
                </h5>
                {detail.auditLogs.length === 0 ? (
                  <p className="text-xs text-[#6E5644]">No audit entries logged yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {detail.auditLogs.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-lg border border-[#EADBC2] bg-[#FFFDF9] px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-bold text-[#593B2A]">{entry.action}</span>
                          {entry.actor && (
                            <span className="text-[#6E5644]">
                              {' '}
                              by {entry.actor.fullName} ({entry.actorRoleCode})
                            </span>
                          )}
                          {entry.reason && (
                            <span className="text-[#9A5D0A]"> — {entry.reason}</span>
                          )}
                        </div>
                        <span className="text-[#8A7158] tabular-nums">
                          {new Date(entry.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 3. Live Preview Modal (Desktop Hero / Mobile Hero / Sponsored Card)
// =============================================================================

interface AdPreviewModalProps {
  ad: AdminAdvertisement | null;
  onClose: () => void;
}

export const AdPreviewModal: React.FC<AdPreviewModalProps> = ({ ad, onClose }) => {
  const [mode, setMode] = useState<'desktop' | 'mobile' | 'card'>('desktop');
  if (!ad) return null;

  const bannerSrc = mode === 'mobile' && ad.mobileImageUrl ? ad.mobileImageUrl : ad.imageUrl;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Advertisement Preview"
    >
      <div className="bg-white rounded-2xl border border-[#EADBC2] shadow-2xl w-full max-w-3xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EADBC2] flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-extrabold text-[#593B2A] inline-flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#C98A09]" />
            <span>Preview: {ad.title}</span>
          </h3>
          <div className="flex items-center gap-2">
            <div className="inline-flex p-0.5 rounded-lg bg-[#FFF9ED] border border-[#EADBC2]">
              {(
                [
                  { id: 'desktop', label: 'Desktop Hero' },
                  { id: 'mobile', label: 'Mobile Hero' },
                  { id: 'card', label: 'Sponsored Card' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                    mode === tab.id ? 'bg-[#593B2A] text-white' : 'text-[#593B2A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-[#FFF9ED] text-[#593B2A] cursor-pointer"
              aria-label="Close preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 bg-[#FFF9ED]/50 space-y-3">
          {mode === 'card' ? (
            <div className="bg-white rounded-2xl border border-[#EADBC2] overflow-hidden shadow-xs grid grid-cols-1 md:grid-cols-12">
              <div className="md:col-span-5 relative min-h-[160px] bg-[#382619]">
                <img src={ad.imageUrl} alt={ad.title} className="w-full h-full object-cover" />
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/65 text-[#F7DC94] text-[10px] font-bold">
                  Sponsored
                </span>
              </div>
              <div className="md:col-span-7 p-4 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-[#8A7158]">
                    Advertisement {ad.advertiserName ? `· ${ad.advertiserName}` : ''}
                  </p>
                  <h4 className="font-display text-lg font-extrabold text-[#382619] mt-1">
                    {ad.title}
                  </h4>
                  {ad.description && (
                    <p className="text-xs text-[#6F5643] mt-1 line-clamp-2">{ad.description}</p>
                  )}
                </div>
                <div className="flex justify-end">
                  <span className="px-4 py-2 rounded-xl bg-[#593B2A] text-white text-xs font-bold inline-flex items-center gap-1.5">
                    <span>{ad.ctaText}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#F5B82E]" />
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`relative rounded-2xl overflow-hidden border border-[#EADBC2] bg-[#2D1D13] flex items-end mx-auto ${
                mode === 'mobile' ? 'max-w-[360px] min-h-[200px]' : 'w-full min-h-[220px]'
              }`}
            >
              <img
                src={bannerSrc}
                alt={ad.title}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#20130B]/90 via-[#2F1D12]/65 to-transparent" />
              <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/60 text-[#F7DC94] text-[10px] font-bold uppercase tracking-wider">
                Sponsored
              </span>
              <div className="relative z-10 w-full p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="max-w-lg pt-6">
                  <h4 className="font-display text-xl font-extrabold text-white">{ad.title}</h4>
                  {ad.description && (
                    <p className="text-xs text-[#F5E9D4] mt-1">{ad.description}</p>
                  )}
                </div>
                <span className="px-4 py-2 rounded-xl bg-[#F5B82E] text-[#382619] text-xs font-extrabold whitespace-nowrap">
                  {ad.ctaText}
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E5644] pt-1">
            <span>Destination: {ad.destinationUrl}</span>
            <span>
              {ad.placements.length} placement{ad.placements.length === 1 ? '' : 's'} · Status:{' '}
              <strong className="text-[#593B2A]">{ad.status}</strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 4. Schedule Modal
// =============================================================================

interface AdScheduleModalProps {
  ad: AdminAdvertisement | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (adId: string, startIso: string, endIso: string) => Promise<void>;
}

export const AdScheduleModal: React.FC<AdScheduleModalProps> = ({
  ad,
  busy,
  onClose,
  onConfirm,
}) => {
  const [startVal, setStartVal] = useState('');
  const [endVal, setEndVal] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ad) return;
    setError(null);
    setStartVal(toDateTimeLocalInput(ad.startDate));
    setEndVal(toDateTimeLocalInput(ad.endDate));
  }, [ad]);

  if (!ad) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const s = new Date(startVal).getTime();
    const en = new Date(endVal).getTime();
    if (!Number.isFinite(s) || !Number.isFinite(en) || en <= s) {
      setError('End date must be later than start date.');
      return;
    }
    await onConfirm(ad.id, new Date(s).toISOString(), new Date(en).toISOString());
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Schedule Advertisement"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-[#EADBC2] shadow-2xl w-full max-w-md p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-extrabold text-[#593B2A] inline-flex items-center gap-1.5">
            <CalendarClock className="w-4 h-4 text-[#C98A09]" />
            <span>Schedule Campaign Window</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-[#FFF9ED] text-[#593B2A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#6E5644]">
          Set active start and end date/time for <strong>{ad.title}</strong>. Future start dates
          automatically mark the ad <strong>SCHEDULED</strong>; current windows mark it{' '}
          <strong>ACTIVE</strong>.
        </p>

        {error && (
          <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800 font-semibold">
            {error}
          </p>
        )}

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-[#593B2A] mb-1">Start Date &amp; Time</label>
            <input
              type="datetime-local"
              required
              value={startVal}
              onChange={(e) => setStartVal(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] text-xs text-[#382619]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#593B2A] mb-1">End Date &amp; Time</label>
            <input
              type="datetime-local"
              required
              value={endVal}
              onChange={(e) => setEndVal(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] text-xs text-[#382619]"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-[#EADBC2] text-xs font-bold text-[#593B2A] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-xl bg-[#593B2A] hover:bg-[#3B2518] disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
          >
            {busy ? 'Scheduling...' : 'Save Schedule'}
          </button>
        </div>
      </form>
    </div>
  );
};

// =============================================================================
// 5. Reject Modal & Sensitive Action Confirmation Modal
// =============================================================================

interface AdRejectModalProps {
  ad: AdminAdvertisement | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (ad: AdminAdvertisement, reason: string) => Promise<void>;
}

export const AdRejectModal: React.FC<AdRejectModalProps> = ({
  ad,
  busy,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (ad) setReason(ad.rejectionReason ?? '');
  }, [ad]);

  if (!ad) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Reject Advertisement"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim().length < 3) return;
          void onConfirm(ad, reason.trim());
        }}
        className="bg-white rounded-2xl border border-[#EADBC2] shadow-2xl w-full max-w-md p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-extrabold text-red-800 inline-flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4" />
            <span>Reject Advertisement</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-[#FFF9ED] text-[#593B2A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-[#6E5644]">
          Provide a moderation reason for rejecting <strong>{ad.title}</strong>.
        </p>
        <textarea
          required
          minLength={3}
          maxLength={300}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Banner text is unreadable on mobile or destination link is invalid."
          className="w-full px-3 py-2 rounded-xl border border-[#EADBC2] text-xs text-[#382619]"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-[#EADBC2] text-xs font-bold text-[#593B2A] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || reason.trim().length < 3}
            className="px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
          >
            {busy ? 'Rejecting...' : 'Confirm Reject'}
          </button>
        </div>
      </form>
    </div>
  );
};

interface AdConfirmDialogProps {
  kind: 'archive' | 'delete' | null;
  ad: AdminAdvertisement | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export const AdConfirmDialog: React.FC<AdConfirmDialogProps> = ({
  kind,
  ad,
  busy,
  onClose,
  onConfirm,
}) => {
  if (!kind || !ad) return null;
  const isDelete = kind === 'delete';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isDelete ? 'Delete Advertisement' : 'Archive Advertisement'}
    >
      <div className="bg-white rounded-2xl border border-[#EADBC2] shadow-2xl w-full max-w-md p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3
            className={`font-display text-sm font-extrabold inline-flex items-center gap-1.5 ${
              isDelete ? 'text-red-800' : 'text-[#593B2A]'
            }`}
          >
            {isDelete ? <Trash2 className="w-4 h-4" /> : <Archive className="w-4 h-4 text-[#C98A09]" />}
            <span>{isDelete ? 'Permanently Delete Advertisement' : 'Archive Advertisement'}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-[#FFF9ED] text-[#593B2A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-[#6E5644] leading-relaxed">
          {isDelete ? (
            <>
              Are you sure you want to permanently delete <strong>{ad.title}</strong>? This removes
              its analytics history and unreferenced uploaded banner files from storage.
            </>
          ) : (
            <>
              Archive <strong>{ad.title}</strong>? It will immediately stop appearing on all public
              marketplace placements while preserving its analytics and audit history.
            </>
          )}
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-[#EADBC2] text-xs font-bold text-[#593B2A] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            className={`px-4 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 ${
              isDelete ? 'bg-red-700 hover:bg-red-800' : 'bg-[#593B2A] hover:bg-[#3B2518]'
            }`}
          >
            {busy
              ? isDelete
                ? 'Deleting...'
                : 'Archiving...'
              : isDelete
              ? 'Delete Permanently'
              : 'Confirm Archive'}
          </button>
        </div>
      </div>
    </div>
  );
};
