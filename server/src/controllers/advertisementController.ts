import crypto from 'node:crypto';
import {
  AdvertisementEventType,
  AdvertisementPlacement,
  AdvertisementStatus,
  AdvertisementType,
  type Prisma,
} from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { getPrismaClient } from '../config/prisma.ts';
import {
  deleteAdImageFile,
  saveAdImageFromBase64,
} from '../services/adStorageService.ts';
import {
  extractRequestAuditMeta,
  recordAdminAuditLog,
} from '../services/auditLogService.ts';
import type { AuthenticatedRequest } from '../types/api.ts';
import { sendError, sendSuccess } from '../utils/apiResponse.ts';

// =============================================================================
// Validation Constants & Helpers
// =============================================================================

export const advertisementTypeValues = [
  'GENERAL_ADVERTISEMENT',
  'PRODUCT_PROMOTION',
  'SERVICE_PROMOTION',
  'BUSINESS_PROMOTION',
  'SPONSORED_CATEGORY',
  'SPECIAL_CAMPAIGN',
  // Legacy types preserved for backwards compatibility
  'HOMEPAGE_MAIN_BANNER',
  'PROMOTIONAL_BANNER',
  'CATEGORY_BANNER',
  'SPONSORED_SECTION',
  'FEATURED_CAMPAIGN',
] as const;

export const advertisementPlacementValues = [
  'HOMEPAGE_TOP_CAROUSEL',
  'HOMEPAGE_PROMO_SECTION',
  'HOMEPAGE_BETWEEN_PRODUCTS',
  'MARKETPLACE_LISTING_SECTION',
  'SERVICES_SECTION',
  'CATEGORY_PAGE',
  'SEARCH_RESULTS_PAGE',
  'PRODUCT_DETAILS_PAGE',
  'SERVICE_DETAILS_PAGE',
] as const;

export const advertisementStatusValues = [
  'DRAFT',
  'PENDING',
  'APPROVED',
  'SCHEDULED',
  'ACTIVE',
  'PAUSED',
  'REJECTED',
  'EXPIRED',
  'ARCHIVED',
] as const;

export const targetAudienceValues = [
  'ALL_VISITORS',
  'BUYERS',
  'SELLERS',
  'SERVICE_PROVIDERS',
] as const;

const KNOWN_BOT_UA_PATTERN =
  /\b(googlebot|bingbot|slurp|duckduckbot|baiduspider|yandexbot|sogou|exabot|facebot|facebookexternalhit|ia_archiver|twitterbot|linkedinbot|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot)\b/i;

function isSafeDestinationUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  if (/[\r\n\t\0]/.test(trimmed)) return false;

  // Internal application routes (e.g., /buy-sell, /categories/vehicles, /services?q=ac)
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  if (/[\r\n\t\0]/.test(trimmed)) return false;
  // Never allow base64 data URLs to be stored in PostgreSQL
  if (trimmed.toLowerCase().startsWith('data:')) return false;

  if (trimmed.startsWith('/uploads/advertisements/')) {
    return /^\/uploads\/advertisements\/[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function normalizeStringArray(values: string[] | undefined | null, maxItems = 40): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed.slice(0, 100));
      if (out.length >= maxItems) break;
    }
  }
  return out;
}

function normalizePlacements(
  placements?: readonly AdvertisementPlacement[],
  primary?: AdvertisementPlacement
): { primary: AdvertisementPlacement; all: AdvertisementPlacement[] } {
  const list: AdvertisementPlacement[] = [];
  const add = (p?: AdvertisementPlacement) => {
    if (p && !list.includes(p)) list.push(p);
  };
  if (Array.isArray(placements)) {
    for (const p of placements) add(p);
  }
  add(primary);
  if (list.length === 0) {
    list.push('HOMEPAGE_TOP_CAROUSEL');
  }
  return { primary: list[0], all: list };
}

function normalizeAudiences(audiences?: readonly string[]): string[] {
  const valid = new Set<string>(targetAudienceValues);
  const cleaned = normalizeStringArray(audiences ? [...audiences] : [], 10)
    .map((v) => v.toUpperCase())
    .filter((v) => valid.has(v));
  if (cleaned.length === 0 || cleaned.includes('ALL_VISITORS')) {
    return ['ALL_VISITORS'];
  }
  return cleaned;
}

function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection characters (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

// =============================================================================
// Zod Request Schemas
// =============================================================================

export const uploadAdImageSchema = z.object({
  fileData: z.string().min(32, 'Image file payload is required.'),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
  fileName: z.string().max(200).optional(),
});

const optionalSafeImageUrl = z
  .string()
  .trim()
  .refine((v) => v === '' || isSafeImageUrl(v), 'A valid uploaded banner image URL is required.')
  .optional()
  .nullable();

export const createAdvertisementSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(140),
    description: z.string().trim().max(400).optional().nullable(),
    fullDescription: z.string().trim().max(2500).optional().nullable(),
    advertiserName: z.string().trim().max(120).optional().nullable(),
    advertiserContact: z.string().trim().max(200).optional().nullable(),
    imageUrl: z
      .string()
      .trim()
      .refine(isSafeImageUrl, 'A valid uploaded desktop banner image URL is required.'),
    imageStorageKey: z.string().trim().max(120).optional().nullable(),
    imageMimeType: z.string().trim().max(60).optional().nullable(),
    imageSizeBytes: z.number().int().min(1).max(10_000_000).optional().nullable(),
    mobileImageUrl: optionalSafeImageUrl,
    mobileImageStorageKey: z.string().trim().max(120).optional().nullable(),
    type: z.enum(advertisementTypeValues).default('GENERAL_ADVERTISEMENT'),
    placement: z.enum(advertisementPlacementValues).optional(),
    placements: z.array(z.enum(advertisementPlacementValues)).min(1).max(9).optional(),
    targetCategory: z.string().trim().max(100).optional().nullable(),
    targetAudiences: z.array(z.enum(targetAudienceValues)).optional(),
    targetCities: z.array(z.string().trim().max(80)).max(40).optional(),
    targetProvinces: z.array(z.string().trim().max(80)).max(20).optional(),
    targetProductCategories: z.array(z.string().trim().max(80)).max(30).optional(),
    targetServiceCategories: z.array(z.string().trim().max(80)).max(40).optional(),
    destinationUrl: z
      .string()
      .trim()
      .refine(
        isSafeDestinationUrl,
        'Destination URL must be a valid internal route (starting with /) or http(s) URL.'
      ),
    ctaText: z.string().trim().min(2).max(40).default('Explore Now'),
    startDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid start date.'),
    endDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid end date.'),
    priority: z.number().int().min(0).max(1000).default(10),
    sortOrder: z.number().int().min(0).max(10000).default(0),
    status: z
      .enum(['DRAFT', 'PENDING', 'APPROVED', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'ARCHIVED'])
      .optional(),
  })
  .refine((data) => new Date(data.endDate).getTime() > new Date(data.startDate).getTime(), {
    message: 'End date must be later than start date.',
    path: ['endDate'],
  });

export const updateAdvertisementSchema = z
  .object({
    title: z.string().trim().min(3).max(140).optional(),
    description: z.string().trim().max(400).optional().nullable(),
    fullDescription: z.string().trim().max(2500).optional().nullable(),
    advertiserName: z.string().trim().max(120).optional().nullable(),
    advertiserContact: z.string().trim().max(200).optional().nullable(),
    imageUrl: z
      .string()
      .trim()
      .refine(isSafeImageUrl, 'A valid uploaded desktop banner image URL is required.')
      .optional(),
    imageStorageKey: z.string().trim().max(120).optional().nullable(),
    imageMimeType: z.string().trim().max(60).optional().nullable(),
    imageSizeBytes: z.number().int().min(1).max(10_000_000).optional().nullable(),
    mobileImageUrl: optionalSafeImageUrl,
    mobileImageStorageKey: z.string().trim().max(120).optional().nullable(),
    type: z.enum(advertisementTypeValues).optional(),
    placement: z.enum(advertisementPlacementValues).optional(),
    placements: z.array(z.enum(advertisementPlacementValues)).min(1).max(9).optional(),
    targetCategory: z.string().trim().max(100).optional().nullable(),
    targetAudiences: z.array(z.enum(targetAudienceValues)).optional(),
    targetCities: z.array(z.string().trim().max(80)).max(40).optional(),
    targetProvinces: z.array(z.string().trim().max(80)).max(20).optional(),
    targetProductCategories: z.array(z.string().trim().max(80)).max(30).optional(),
    targetServiceCategories: z.array(z.string().trim().max(80)).max(40).optional(),
    destinationUrl: z
      .string()
      .trim()
      .refine(
        isSafeDestinationUrl,
        'Destination URL must be a valid internal route (starting with /) or http(s) URL.'
      )
      .optional(),
    ctaText: z.string().trim().min(2).max(40).optional(),
    startDate: z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid start date.')
      .optional(),
    endDate: z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid end date.')
      .optional(),
    priority: z.number().int().min(0).max(1000).optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
    status: z.enum(advertisementStatusValues).optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return new Date(data.endDate).getTime() > new Date(data.startDate).getTime();
      }
      return true;
    },
    {
      message: 'End date must be later than start date.',
      path: ['endDate'],
    }
  );

export const updateAdvertisementStatusSchema = z.object({
  status: z.enum(advertisementStatusValues),
  reason: z.string().trim().max(300).optional(),
});

export const rejectAdvertisementSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a rejection reason.').max(300),
});

export const scheduleAdvertisementSchema = z
  .object({
    startDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid start date.'),
    endDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid end date.'),
  })
  .refine((data) => new Date(data.endDate).getTime() > new Date(data.startDate).getTime(), {
    message: 'End date must be later than start date.',
    path: ['endDate'],
  });

export const trackAdEventSchema = z.object({
  sessionKey: z.string().trim().max(120).optional(),
  placement: z.enum(advertisementPlacementValues).optional(),
});

// =============================================================================
// Internal Helpers
// =============================================================================

function computeVisitorKey(req: Request, clientSessionKey?: string): string {
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    (Array.isArray(forwarded)
      ? forwarded[0]
      : typeof forwarded === 'string'
        ? forwarded.split(',')[0]?.trim()
        : req.ip) || 'unknown';
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : 'unknown';
  const raw = `${ip}|${ua}|${clientSessionKey ?? ''}`;
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 40);
}

function isAutomatedCrawler(req: Request): boolean {
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
  return KNOWN_BOT_UA_PATTERN.test(ua);
}

function computeEffectiveStatus(
  status: AdvertisementStatus,
  startDate: Date,
  endDate: Date,
  now: Date
): AdvertisementStatus {
  if (
    status === 'DRAFT' ||
    status === 'PENDING' ||
    status === 'PAUSED' ||
    status === 'REJECTED' ||
    status === 'ARCHIVED'
  ) {
    return status;
  }
  if (endDate < now) {
    return 'EXPIRED';
  }
  if ((status === 'SCHEDULED' || status === 'APPROVED' || status === 'ACTIVE') && startDate > now) {
    return 'SCHEDULED';
  }
  if ((status === 'SCHEDULED' || status === 'APPROVED') && startDate <= now && endDate >= now) {
    return 'ACTIVE';
  }
  return status;
}

async function syncExpiredAndScheduledStatuses(): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma) return;
  const now = new Date();

  await Promise.all([
    prisma.advertisement.updateMany({
      where: {
        status: { in: ['ACTIVE', 'SCHEDULED', 'APPROVED'] },
        endDate: { lt: now },
      },
      data: { status: 'EXPIRED' },
    }),
    prisma.advertisement.updateMany({
      where: {
        status: { in: ['SCHEDULED', 'APPROVED'] },
        startDate: { lte: now },
        endDate: { gte: now },
      },
      data: { status: 'ACTIVE' },
    }),
  ]);
}

function calculateCtr(impressions: number, clicks: number): number {
  if (impressions <= 0) return 0;
  return Number(((clicks / impressions) * 100).toFixed(2));
}

function getEffectivePlacements<T extends { placement: AdvertisementPlacement; placements: AdvertisementPlacement[] }>(
  ad: T
): AdvertisementPlacement[] {
  return ad.placements && ad.placements.length > 0 ? ad.placements : [ad.placement];
}

async function safeDeleteUnsharedImage(storageKey?: string | null): Promise<void> {
  if (!storageKey) return;
  const prisma = getPrismaClient();
  if (!prisma) return;

  const remainingRefs = await prisma.advertisement.count({
    where: {
      OR: [{ imageStorageKey: storageKey }, { mobileImageStorageKey: storageKey }],
    },
  });
  if (remainingRefs === 0) {
    await deleteAdImageFile(storageKey);
  }
}

function matchesTargeting(
  ad: {
    targetCategory: string | null;
    targetAudiences: string[];
    targetCities: string[];
    targetProvinces: string[];
    targetProductCategories: string[];
    targetServiceCategories: string[];
  },
  ctx: {
    city?: string;
    province?: string;
    audiences?: string[];
    targetCategory?: string;
    productCategory?: string;
    serviceCategory?: string;
  }
): boolean {
  // 1. Audience targeting
  // Unauthenticated guest visitors (and admin sessions viewing the public site) do not carry
  // a marketplace role audience token. Consistent with unspecified city, province, and category
  // filters, do not hide active public advertisements when no visitor role audience is supplied.
  // When an authenticated marketplace visitor supplies explicit role audiences (BUYERS, SELLERS,
  // SERVICE_PROVIDERS), enforce role-specific audience targeting while always showing ALL_VISITORS ads.
  const adAudiences = ad.targetAudiences.length > 0 ? ad.targetAudiences : ['ALL_VISITORS'];
  const visitorAudiences = (ctx.audiences ?? []).filter(
    (a) => a && a !== 'ALL_VISITORS' && a !== 'GUEST'
  );
  if (!adAudiences.includes('ALL_VISITORS') && visitorAudiences.length > 0) {
    const hit = visitorAudiences.some((a) => adAudiences.includes(a));
    if (!hit) return false;
  }

  // 2. Province targeting
  if (ad.targetProvinces.length > 0 && ctx.province && ctx.province.toLowerCase() !== 'all provinces') {
    const provMatch = ad.targetProvinces.some(
      (p) => p.toLowerCase() === ctx.province!.toLowerCase()
    );
    if (!provMatch) return false;
  }

  // 3. City targeting
  if (ad.targetCities.length > 0 && ctx.city && ctx.city.toLowerCase() !== 'all cities') {
    const cityMatch = ad.targetCities.some((c) => c.toLowerCase() === ctx.city!.toLowerCase());
    if (!cityMatch) return false;
  }

  // 4. Product category targeting
  if (ad.targetProductCategories.length > 0) {
    const requested = ctx.productCategory || ctx.targetCategory;
    if (requested && requested.toLowerCase() !== 'all') {
      const catMatch = ad.targetProductCategories.some(
        (c) => c.toLowerCase() === requested.toLowerCase()
      );
      if (!catMatch) return false;
    }
  }

  // 5. Service category targeting
  if (ad.targetServiceCategories.length > 0) {
    const requested = ctx.serviceCategory || ctx.targetCategory;
    if (requested && requested.toLowerCase() !== 'all') {
      const catMatch = ad.targetServiceCategories.some(
        (c) => c.toLowerCase() === requested.toLowerCase()
      );
      if (!catMatch) return false;
    }
  }

  // 6. Legacy single targetCategory
  if (ad.targetCategory && ad.targetCategory.trim().length > 0) {
    const requested = ctx.targetCategory || ctx.productCategory || ctx.serviceCategory;
    if (requested && requested.toLowerCase() !== 'all') {
      if (ad.targetCategory.trim().toLowerCase() !== requested.toLowerCase()) {
        return false;
      }
    }
  }

  return true;
}

function getIsoWeekBucket(date: Date): { key: string; weekStart: string; weekEnd: string } {
  const copy = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = copy.getUTCDay() || 7; // Mon=1..Sun=7
  copy.setUTCDate(copy.getUTCDate() - (day - 1));
  const weekStart = copy.toISOString().slice(0, 10);
  const end = new Date(copy);
  end.setUTCDate(end.getUTCDate() + 6);
  const weekEnd = end.toISOString().slice(0, 10);
  return { key: weekStart, weekStart, weekEnd };
}

// =============================================================================
// Public Marketplace Advertisement Endpoints
// =============================================================================

export async function listPublicAdvertisementsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma) {
    sendSuccess(res, 200, 'Active advertisements loaded.', { advertisements: [] });
    return;
  }

  try {
    await syncExpiredAndScheduledStatuses();

    const now = new Date();
    const rawPlacement =
      typeof req.query.placement === 'string' ? req.query.placement.trim().toUpperCase() : '';
    const rawCategory =
      typeof req.query.targetCategory === 'string' ? req.query.targetCategory.trim() : '';
    const rawProductCategory =
      typeof req.query.productCategory === 'string' ? req.query.productCategory.trim() : '';
    const rawServiceCategory =
      typeof req.query.serviceCategory === 'string' ? req.query.serviceCategory.trim() : '';
    const rawCity = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    const rawProvince = typeof req.query.province === 'string' ? req.query.province.trim() : '';
    const rawAudience =
      typeof req.query.audience === 'string' ? req.query.audience.trim().toUpperCase() : '';
    const limitParam = Number.parseInt(String(req.query.limit || '12'), 10);
    const limit = Number.isFinite(limitParam) ? Math.min(20, Math.max(1, limitParam)) : 12;

    const where: Prisma.AdvertisementWhereInput = {
      status: 'ACTIVE',
      startDate: { lte: now },
      endDate: { gte: now },
    };

    if (
      rawPlacement &&
      (advertisementPlacementValues as readonly string[]).includes(rawPlacement)
    ) {
      const placementVal = rawPlacement as AdvertisementPlacement;
      where.OR = [{ placement: placementVal }, { placements: { has: placementVal } }];
    }

    const candidates = await prisma.advertisement.findMany({
      where,
      orderBy: [{ priority: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }],
      take: 60,
      select: {
        id: true,
        title: true,
        description: true,
        fullDescription: true,
        advertiserName: true,
        imageUrl: true,
        mobileImageUrl: true,
        type: true,
        placement: true,
        placements: true,
        targetCategory: true,
        targetAudiences: true,
        targetCities: true,
        targetProvinces: true,
        targetProductCategories: true,
        targetServiceCategories: true,
        destinationUrl: true,
        ctaText: true,
        startDate: true,
        endDate: true,
        priority: true,
        sortOrder: true,
        status: true,
      },
    });

    const audienceTokens = rawAudience
      ? rawAudience
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    const filtered = candidates
      .filter((ad) =>
        matchesTargeting(ad, {
          city: rawCity || undefined,
          province: rawProvince || undefined,
          audiences: audienceTokens,
          targetCategory: rawCategory || undefined,
          productCategory: rawProductCategory || undefined,
          serviceCategory: rawServiceCategory || undefined,
        })
      )
      .slice(0, limit)
      .map((ad) => ({
        id: ad.id,
        title: ad.title,
        description: ad.description,
        fullDescription: ad.fullDescription,
        advertiserName: ad.advertiserName,
        imageUrl: ad.imageUrl,
        mobileImageUrl: ad.mobileImageUrl,
        type: ad.type,
        placement: ad.placement,
        placements: getEffectivePlacements(ad),
        targetCategory: ad.targetCategory,
        destinationUrl: ad.destinationUrl,
        ctaText: ad.ctaText,
        startDate: ad.startDate,
        endDate: ad.endDate,
        priority: ad.priority,
        sortOrder: ad.sortOrder,
        status: ad.status,
      }));

    sendSuccess(res, 200, 'Active advertisements loaded.', { advertisements: filtered });
  } catch (err) {
    next(err);
  }
}

export async function getPublicAdvertisementByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    await syncExpiredAndScheduledStatuses();
    const now = new Date();
    const id = String(req.params.id || '').trim();

    const ad = await prisma.advertisement.findFirst({
      where: {
        id,
        status: 'ACTIVE',
        startDate: { lte: now },
        endDate: { gte: now },
      },
      select: {
        id: true,
        title: true,
        description: true,
        fullDescription: true,
        advertiserName: true,
        imageUrl: true,
        mobileImageUrl: true,
        type: true,
        placement: true,
        placements: true,
        targetCategory: true,
        destinationUrl: true,
        ctaText: true,
        startDate: true,
        endDate: true,
        priority: true,
        sortOrder: true,
        status: true,
      },
    });

    if (!ad) {
      sendError(res, 404, 'Advertisement not found or not currently active.');
      return;
    }

    sendSuccess(res, 200, 'Advertisement loaded.', {
      advertisement: { ...ad, placements: getEffectivePlacements(ad) },
    });
  } catch (err) {
    next(err);
  }
}

export async function recordAdvertisementImpressionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma) {
    sendSuccess(res, 200, 'Tracking skipped.', { recorded: false });
    return;
  }

  if (isAutomatedCrawler(req)) {
    sendSuccess(res, 200, 'Automated crawler impression ignored.', {
      recorded: false,
      filtered: true,
    });
    return;
  }

  try {
    const id = String(req.params.id || '').trim();
    const now = new Date();

    const ad = await prisma.advertisement.findFirst({
      where: {
        id,
        status: 'ACTIVE',
        startDate: { lte: now },
        endDate: { gte: now },
      },
      select: { id: true, placement: true, placements: true },
    });

    if (!ad) {
      sendError(res, 404, 'Active advertisement not found.');
      return;
    }

    const sessionKey =
      typeof req.body?.sessionKey === 'string' ? req.body.sessionKey.trim() : undefined;
    const requestedPlacement = req.body?.placement as AdvertisementPlacement | undefined;
    const effectivePlacements = getEffectivePlacements(ad);
    const trackedPlacement =
      requestedPlacement && effectivePlacements.includes(requestedPlacement)
        ? requestedPlacement
        : ad.placement;

    const visitorKey = computeVisitorKey(req, sessionKey);

    // Deduplicate impressions per visitorKey within a 15-minute window
    const dedupeSince = new Date(now.getTime() - 15 * 60 * 1000);
    const recent = await prisma.advertisementAnalytics.findFirst({
      where: {
        advertisementId: ad.id,
        eventType: AdvertisementEventType.IMPRESSION,
        visitorKey,
        createdAt: { gte: dedupeSince },
      },
      select: { id: true },
    });

    if (recent) {
      sendSuccess(res, 200, 'Impression already recorded recently.', {
        recorded: false,
        deduplicated: true,
      });
      return;
    }

    await prisma.advertisementAnalytics.create({
      data: {
        advertisementId: ad.id,
        eventType: AdvertisementEventType.IMPRESSION,
        placement: trackedPlacement,
        visitorKey,
      },
    });

    sendSuccess(res, 201, 'Impression recorded.', { recorded: true, deduplicated: false });
  } catch (err) {
    next(err);
  }
}

export async function recordAdvertisementClickHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma) {
    sendSuccess(res, 200, 'Tracking skipped.', { recorded: false });
    return;
  }

  if (isAutomatedCrawler(req)) {
    sendSuccess(res, 200, 'Automated crawler click ignored.', {
      recorded: false,
      filtered: true,
    });
    return;
  }

  try {
    const id = String(req.params.id || '').trim();
    const now = new Date();

    const ad = await prisma.advertisement.findFirst({
      where: {
        id,
        status: 'ACTIVE',
        startDate: { lte: now },
        endDate: { gte: now },
      },
      select: { id: true, placement: true, placements: true },
    });

    if (!ad) {
      sendError(res, 404, 'Active advertisement not found.');
      return;
    }

    const sessionKey =
      typeof req.body?.sessionKey === 'string' ? req.body.sessionKey.trim() : undefined;
    const requestedPlacement = req.body?.placement as AdvertisementPlacement | undefined;
    const effectivePlacements = getEffectivePlacements(ad);
    const trackedPlacement =
      requestedPlacement && effectivePlacements.includes(requestedPlacement)
        ? requestedPlacement
        : ad.placement;

    const visitorKey = computeVisitorKey(req, sessionKey);

    // Prevent rapid double-click or automated spam clicks within 30 seconds
    const dedupeSince = new Date(now.getTime() - 30 * 1000);
    const recentClick = await prisma.advertisementAnalytics.findFirst({
      where: {
        advertisementId: ad.id,
        eventType: AdvertisementEventType.CLICK,
        visitorKey,
        createdAt: { gte: dedupeSince },
      },
      select: { id: true },
    });

    if (recentClick) {
      sendSuccess(res, 200, 'Duplicate click within cooldown ignored.', {
        recorded: false,
        deduplicated: true,
      });
      return;
    }

    await prisma.advertisementAnalytics.create({
      data: {
        advertisementId: ad.id,
        eventType: AdvertisementEventType.CLICK,
        placement: trackedPlacement,
        visitorKey,
      },
    });

    sendSuccess(res, 201, 'Click recorded.', { recorded: true, deduplicated: false });
  } catch (err) {
    next(err);
  }
}

// =============================================================================
// Role-Protected Admin Advertisement Endpoints
// =============================================================================

export async function uploadAdvertisementBannerHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Service unavailable.');
    return;
  }

  try {
    const { fileData, mimeType, fileName } = req.body as z.infer<typeof uploadAdImageSchema>;
    const stored = await saveAdImageFromBase64(fileData, mimeType);

    await recordAdminAuditLog(prisma, {
      actorUserId: req.adminAuth.userId,
      actorRoleCode: req.adminAuth.activeRole,
      action: 'ADVERTISEMENT_IMAGE_UPLOADED',
      targetType: 'ADVERTISEMENT_ASSET',
      targetId: stored.imageStorageKey,
      newState: {
        imageUrl: stored.imageUrl,
        imageMimeType: stored.imageMimeType,
        imageSizeBytes: stored.imageSizeBytes,
        originalFileName: fileName?.slice(0, 100) ?? null,
      },
      meta: extractRequestAuditMeta(req),
    });

    sendSuccess(res, 201, 'Advertisement banner image uploaded.', stored);
  } catch (err) {
    if (err instanceof Error) {
      sendError(res, 400, err.message);
      return;
    }
    next(err);
  }
}

export async function listAdminAdvertisementsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    await syncExpiredAndScheduledStatuses();

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const statusParam =
      typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const typeParam =
      typeof req.query.type === 'string' ? req.query.type.trim().toUpperCase() : '';
    const placementParam =
      typeof req.query.placement === 'string' ? req.query.placement.trim().toUpperCase() : '';
    const dateFromRaw = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
    const dateToRaw = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy.trim() : 'priority';
    const sortDir = req.query.sortDir === 'asc' ? 'asc' : 'desc';

    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const pageSize = Math.min(
      50,
      Math.max(1, Number.parseInt(String(req.query.pageSize || '15'), 10) || 15)
    );

    const andFilters: Prisma.AdvertisementWhereInput[] = [];
    if (search) {
      andFilters.push({
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
          { fullDescription: { contains: search, mode: 'insensitive' } },
          { advertiserName: { contains: search, mode: 'insensitive' } },
          { targetCategory: { contains: search, mode: 'insensitive' } },
          { destinationUrl: { contains: search, mode: 'insensitive' } },
        ],
      });
    }
    if (statusParam && (advertisementStatusValues as readonly string[]).includes(statusParam)) {
      andFilters.push({ status: statusParam as AdvertisementStatus });
    }
    if (typeParam && (advertisementTypeValues as readonly string[]).includes(typeParam)) {
      andFilters.push({ type: typeParam as AdvertisementType });
    }
    if (
      placementParam &&
      (advertisementPlacementValues as readonly string[]).includes(placementParam)
    ) {
      const pVal = placementParam as AdvertisementPlacement;
      andFilters.push({
        OR: [{ placement: pVal }, { placements: { has: pVal } }],
      });
    }
    if (dateFromRaw && !Number.isNaN(Date.parse(dateFromRaw))) {
      andFilters.push({ endDate: { gte: new Date(dateFromRaw) } });
    }
    if (dateToRaw && !Number.isNaN(Date.parse(dateToRaw))) {
      const toEnd = new Date(dateToRaw);
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateToRaw)) {
        toEnd.setHours(23, 59, 59, 999);
      }
      andFilters.push({ startDate: { lte: toEnd } });
    }

    const where: Prisma.AdvertisementWhereInput = andFilters.length > 0 ? { AND: andFilters } : {};

    let orderBy: Prisma.AdvertisementOrderByWithRelationInput[] = [
      { priority: 'desc' },
      { sortOrder: 'asc' },
      { createdAt: 'desc' },
    ];
    if (sortBy === 'createdAt') orderBy = [{ createdAt: sortDir }, { id: 'desc' }];
    else if (sortBy === 'startDate') orderBy = [{ startDate: sortDir }, { createdAt: 'desc' }];
    else if (sortBy === 'endDate') orderBy = [{ endDate: sortDir }, { createdAt: 'desc' }];
    else if (sortBy === 'sortOrder') orderBy = [{ sortOrder: sortDir }, { priority: 'desc' }];
    else if (sortBy === 'title') orderBy = [{ title: sortDir }, { createdAt: 'desc' }];
    else if (sortBy === 'priority') orderBy = [{ priority: sortDir }, { sortOrder: 'asc' }, { createdAt: 'desc' }];

    const [totalFiltered, items, statusCounts, totalAnalytics] = await Promise.all([
      prisma.advertisement.count({ where }),
      prisma.advertisement.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
        },
      }),
      prisma.advertisement.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      prisma.advertisementAnalytics.groupBy({
        by: ['eventType'],
        _count: { _all: true },
      }),
    ]);

    const itemIds = items.map((ad) => ad.id);
    const itemAnalytics =
      itemIds.length > 0
        ? await prisma.advertisementAnalytics.groupBy({
            by: ['advertisementId', 'eventType'],
            where: { advertisementId: { in: itemIds } },
            _count: { _all: true },
          })
        : [];

    const countsByAdId = new Map<string, { impressions: number; clicks: number }>();
    for (const row of itemAnalytics) {
      const current = countsByAdId.get(row.advertisementId) ?? { impressions: 0, clicks: 0 };
      if (row.eventType === 'IMPRESSION') current.impressions = row._count._all;
      if (row.eventType === 'CLICK') current.clicks = row._count._all;
      countsByAdId.set(row.advertisementId, current);
    }

    const enriched = items.map((ad) => {
      const metrics = countsByAdId.get(ad.id) ?? { impressions: 0, clicks: 0 };
      return {
        ...ad,
        placements: getEffectivePlacements(ad),
        impressions: metrics.impressions,
        clicks: metrics.clicks,
        ctr: calculateCtr(metrics.impressions, metrics.clicks),
      };
    });

    if (sortBy === 'impressions') {
      enriched.sort((a, b) =>
        sortDir === 'asc' ? a.impressions - b.impressions : b.impressions - a.impressions
      );
    } else if (sortBy === 'clicks') {
      enriched.sort((a, b) => (sortDir === 'asc' ? a.clicks - b.clicks : b.clicks - a.clicks));
    }

    const byStatus: Record<string, number> = {
      DRAFT: 0,
      PENDING: 0,
      APPROVED: 0,
      SCHEDULED: 0,
      ACTIVE: 0,
      PAUSED: 0,
      REJECTED: 0,
      EXPIRED: 0,
      ARCHIVED: 0,
    };
    let totalAds = 0;
    for (const row of statusCounts) {
      byStatus[row.status] = row._count._all;
      totalAds += row._count._all;
    }

    let totalImpressions = 0;
    let totalClicks = 0;
    for (const row of totalAnalytics) {
      if (row.eventType === 'IMPRESSION') totalImpressions = row._count._all;
      if (row.eventType === 'CLICK') totalClicks = row._count._all;
    }

    sendSuccess(res, 200, 'Admin advertisements loaded.', {
      advertisements: enriched,
      pagination: {
        page,
        pageSize,
        total: totalFiltered,
        totalPages: Math.max(1, Math.ceil(totalFiltered / pageSize)),
      },
      summary: {
        total: totalAds,
        active: byStatus.ACTIVE,
        pending: byStatus.PENDING,
        scheduled: byStatus.SCHEDULED + byStatus.APPROVED,
        paused: byStatus.PAUSED,
        draft: byStatus.DRAFT,
        expired: byStatus.EXPIRED,
        rejected: byStatus.REJECTED,
        archived: byStatus.ARCHIVED,
        totalImpressions,
        totalClicks,
        overallCtr: calculateCtr(totalImpressions, totalClicks),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getAdminAdvertisementByIdHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    await syncExpiredAndScheduledStatuses();
    const id = String(req.params.id || '').trim();

    const ad = await prisma.advertisement.findUnique({
      where: { id },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
        approvedBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!ad) {
      sendError(res, 404, 'Advertisement not found.');
      return;
    }

    const [metrics, auditLogs] = await Promise.all([
      prisma.advertisementAnalytics.groupBy({
        by: ['eventType'],
        where: { advertisementId: ad.id },
        _count: { _all: true },
      }),
      prisma.adminAuditLog.findMany({
        where: { targetType: 'ADVERTISEMENT', targetId: ad.id },
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: {
          actor: { select: { id: true, fullName: true, email: true } },
        },
      }),
    ]);

    let impressions = 0;
    let clicks = 0;
    for (const row of metrics) {
      if (row.eventType === 'IMPRESSION') impressions = row._count._all;
      if (row.eventType === 'CLICK') clicks = row._count._all;
    }

    sendSuccess(res, 200, 'Advertisement details loaded.', {
      advertisement: {
        ...ad,
        placements: getEffectivePlacements(ad),
        impressions,
        clicks,
        ctr: calculateCtr(impressions, clicks),
      },
      auditLogs,
    });
  } catch (err) {
    next(err);
  }
}

export async function createAdminAdvertisementHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const body = req.body as z.infer<typeof createAdvertisementSchema>;
    const now = new Date();
    const startDate = new Date(body.startDate);
    const endDate = new Date(body.endDate);

    const canSelfApprove =
      req.adminAuth.roles.includes('SUPER_ADMIN') || req.adminAuth.roles.includes('ADMIN');

    let initialStatus: AdvertisementStatus = body.status ?? 'DRAFT';
    if (!canSelfApprove && ['APPROVED', 'ACTIVE', 'SCHEDULED'].includes(initialStatus)) {
      initialStatus = 'PENDING';
    } else if (['APPROVED', 'ACTIVE', 'SCHEDULED'].includes(initialStatus)) {
      initialStatus = computeEffectiveStatus(initialStatus, startDate, endDate, now);
    }

    const isApprovedAtCreation = ['APPROVED', 'ACTIVE', 'SCHEDULED'].includes(initialStatus);
    const { primary, all } = normalizePlacements(
      body.placements as AdvertisementPlacement[] | undefined,
      body.placement as AdvertisementPlacement | undefined
    );
    const targetAudiences = normalizeAudiences(body.targetAudiences);
    const targetCities = normalizeStringArray(body.targetCities);
    const targetProvinces = normalizeStringArray(body.targetProvinces);
    const targetProductCategories = normalizeStringArray(body.targetProductCategories);
    const targetServiceCategories = normalizeStringArray(body.targetServiceCategories);

    const created = await prisma.$transaction(async (tx) => {
      const record = await tx.advertisement.create({
        data: {
          title: body.title,
          description: body.description?.trim() || null,
          fullDescription: body.fullDescription?.trim() || null,
          advertiserName: body.advertiserName?.trim() || null,
          advertiserContact: body.advertiserContact?.trim() || null,
          imageUrl: body.imageUrl,
          imageStorageKey: body.imageStorageKey ?? null,
          imageMimeType: body.imageMimeType ?? null,
          imageSizeBytes: body.imageSizeBytes ?? null,
          mobileImageUrl: body.mobileImageUrl?.trim() || null,
          mobileImageStorageKey: body.mobileImageStorageKey ?? null,
          type: body.type as AdvertisementType,
          placement: primary,
          placements: all,
          targetCategory: body.targetCategory?.trim() || null,
          targetAudiences,
          targetCities,
          targetProvinces,
          targetProductCategories,
          targetServiceCategories,
          destinationUrl: body.destinationUrl,
          ctaText: body.ctaText,
          startDate,
          endDate,
          priority: body.priority,
          sortOrder: body.sortOrder,
          status: initialStatus,
          archivedAt: initialStatus === 'ARCHIVED' ? now : null,
          createdById: req.adminAuth!.userId,
          approvedById: isApprovedAtCreation ? req.adminAuth!.userId : null,
          approvedAt: isApprovedAtCreation ? now : null,
        },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: req.adminAuth!.userId,
        actorRoleCode: req.adminAuth!.activeRole,
        action: 'ADVERTISEMENT_CREATED',
        targetType: 'ADVERTISEMENT',
        targetId: record.id,
        newState: {
          title: record.title,
          type: record.type,
          placements: record.placements,
          status: record.status,
          priority: record.priority,
          sortOrder: record.sortOrder,
        },
        meta: extractRequestAuditMeta(req),
      });

      return record;
    });

    sendSuccess(res, 201, 'Advertisement created.', {
      advertisement: {
        ...created,
        placements: getEffectivePlacements(created),
        impressions: 0,
        clicks: 0,
        ctr: 0,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminAdvertisementHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const id = String(req.params.id || '').trim();
    const existing = await prisma.advertisement.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 404, 'Advertisement not found.');
      return;
    }

    const body = req.body as z.infer<typeof updateAdvertisementSchema>;
    const startDate = body.startDate ? new Date(body.startDate) : existing.startDate;
    const endDate = body.endDate ? new Date(body.endDate) : existing.endDate;

    if (endDate.getTime() <= startDate.getTime()) {
      sendError(res, 400, 'End date must be later than start date.');
      return;
    }

    const now = new Date();
    const nextStatus = body.status
      ? computeEffectiveStatus(body.status as AdvertisementStatus, startDate, endDate, now)
      : computeEffectiveStatus(existing.status, startDate, endDate, now);

    const placementUpdate =
      body.placements !== undefined || body.placement !== undefined
        ? normalizePlacements(
            body.placements as AdvertisementPlacement[] | undefined,
            body.placement as AdvertisementPlacement | undefined
          )
        : null;

    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.advertisement.update({
        where: { id },
        data: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.description !== undefined
            ? { description: body.description?.trim() || null }
            : {}),
          ...(body.fullDescription !== undefined
            ? { fullDescription: body.fullDescription?.trim() || null }
            : {}),
          ...(body.advertiserName !== undefined
            ? { advertiserName: body.advertiserName?.trim() || null }
            : {}),
          ...(body.advertiserContact !== undefined
            ? { advertiserContact: body.advertiserContact?.trim() || null }
            : {}),
          ...(body.imageUrl !== undefined ? { imageUrl: body.imageUrl } : {}),
          ...(body.imageStorageKey !== undefined ? { imageStorageKey: body.imageStorageKey } : {}),
          ...(body.imageMimeType !== undefined ? { imageMimeType: body.imageMimeType } : {}),
          ...(body.imageSizeBytes !== undefined ? { imageSizeBytes: body.imageSizeBytes } : {}),
          ...(body.mobileImageUrl !== undefined
            ? { mobileImageUrl: body.mobileImageUrl?.trim() || null }
            : {}),
          ...(body.mobileImageStorageKey !== undefined
            ? { mobileImageStorageKey: body.mobileImageStorageKey }
            : {}),
          ...(body.type !== undefined ? { type: body.type as AdvertisementType } : {}),
          ...(placementUpdate
            ? { placement: placementUpdate.primary, placements: placementUpdate.all }
            : {}),
          ...(body.targetCategory !== undefined
            ? { targetCategory: body.targetCategory?.trim() || null }
            : {}),
          ...(body.targetAudiences !== undefined
            ? { targetAudiences: normalizeAudiences(body.targetAudiences) }
            : {}),
          ...(body.targetCities !== undefined
            ? { targetCities: normalizeStringArray(body.targetCities) }
            : {}),
          ...(body.targetProvinces !== undefined
            ? { targetProvinces: normalizeStringArray(body.targetProvinces) }
            : {}),
          ...(body.targetProductCategories !== undefined
            ? { targetProductCategories: normalizeStringArray(body.targetProductCategories) }
            : {}),
          ...(body.targetServiceCategories !== undefined
            ? { targetServiceCategories: normalizeStringArray(body.targetServiceCategories) }
            : {}),
          ...(body.destinationUrl !== undefined ? { destinationUrl: body.destinationUrl } : {}),
          ...(body.ctaText !== undefined ? { ctaText: body.ctaText } : {}),
          startDate,
          endDate,
          ...(body.priority !== undefined ? { priority: body.priority } : {}),
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          status: nextStatus,
          ...(nextStatus === 'ARCHIVED' ? { archivedAt: now } : {}),
          ...(nextStatus !== 'ARCHIVED' && existing.status === 'ARCHIVED'
            ? { archivedAt: null }
            : {}),
          ...(['ACTIVE', 'SCHEDULED', 'APPROVED'].includes(nextStatus) && !existing.approvedById
            ? { approvedById: req.adminAuth!.userId, approvedAt: now }
            : {}),
        },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: req.adminAuth!.userId,
        actorRoleCode: req.adminAuth!.activeRole,
        action: 'ADVERTISEMENT_UPDATED',
        targetType: 'ADVERTISEMENT',
        targetId: record.id,
        previousState: {
          title: existing.title,
          status: existing.status,
          placements: getEffectivePlacements(existing),
          priority: existing.priority,
          sortOrder: existing.sortOrder,
        },
        newState: {
          title: record.title,
          status: record.status,
          placements: getEffectivePlacements(record),
          priority: record.priority,
          sortOrder: record.sortOrder,
        },
        meta: extractRequestAuditMeta(req),
      });

      return record;
    });

    // Clean up replaced disk images only if no other advertisement references them
    if (
      body.imageStorageKey !== undefined &&
      existing.imageStorageKey &&
      body.imageStorageKey !== existing.imageStorageKey
    ) {
      await safeDeleteUnsharedImage(existing.imageStorageKey);
    }
    if (
      body.mobileImageStorageKey !== undefined &&
      existing.mobileImageStorageKey &&
      body.mobileImageStorageKey !== existing.mobileImageStorageKey
    ) {
      await safeDeleteUnsharedImage(existing.mobileImageStorageKey);
    }

    sendSuccess(res, 200, 'Advertisement updated.', {
      advertisement: { ...updated, placements: getEffectivePlacements(updated) },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminAdvertisementStatusHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const id = String(req.params.id || '').trim();
    const { status, reason } = req.body as z.infer<typeof updateAdvertisementStatusSchema>;

    const isSuperAdmin = req.adminAuth.roles.includes('SUPER_ADMIN');
    const perms = req.adminAuth.permissions ?? [];
    const canApproveOrPublish =
      isSuperAdmin ||
      (req.adminAuth.roles.includes('ADMIN') &&
        (perms.includes('admin:ads:approve') || perms.includes('admin:ads:update')));
    const canModerateOnly =
      canApproveOrPublish ||
      perms.includes('admin:ads:moderate');

    if (!canModerateOnly) {
      sendError(res, 403, 'Missing required administrator permission to moderate advertisements.');
      return;
    }

    // Moderators may pause or reject advertisements, but only SUPER_ADMIN / ADMIN with approve permission can publish, archive, or activate
    if (!canApproveOrPublish && status !== 'PAUSED' && status !== 'REJECTED') {
      sendError(
        res,
        403,
        'Only SUPER_ADMIN or authorized ADMIN can activate, schedule, archive, or approve advertisements.'
      );
      return;
    }

    const existing = await prisma.advertisement.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 404, 'Advertisement not found.');
      return;
    }

    const now = new Date();
    if (['ACTIVE', 'APPROVED', 'SCHEDULED'].includes(status) && existing.endDate < now) {
      sendError(
        res,
        400,
        'Cannot activate an expired advertisement. Update the end date to a future date first.'
      );
      return;
    }

    const effectiveStatus = computeEffectiveStatus(
      status as AdvertisementStatus,
      existing.startDate,
      existing.endDate,
      now
    );

    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.advertisement.update({
        where: { id },
        data: {
          status: effectiveStatus,
          ...(effectiveStatus === 'REJECTED'
            ? { rejectionReason: reason?.trim() || 'Rejected by moderator' }
            : {}),
          ...(effectiveStatus === 'ARCHIVED' ? { archivedAt: now } : { archivedAt: null }),
          ...(['ACTIVE', 'APPROVED', 'SCHEDULED'].includes(effectiveStatus)
            ? {
                approvedById: req.adminAuth!.userId,
                approvedAt: now,
                rejectionReason: null,
              }
            : {}),
        },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: req.adminAuth!.userId,
        actorRoleCode: req.adminAuth!.activeRole,
        action: 'ADVERTISEMENT_STATUS_UPDATED',
        targetType: 'ADVERTISEMENT',
        targetId: record.id,
        reason: reason?.trim() || undefined,
        previousState: { status: existing.status },
        newState: { status: record.status },
        meta: extractRequestAuditMeta(req),
      });

      return record;
    });

    sendSuccess(res, 200, 'Advertisement status updated.', {
      advertisement: { ...updated, placements: getEffectivePlacements(updated) },
    });
  } catch (err) {
    next(err);
  }
}

export async function approveAdminAdvertisementHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const id = String(req.params.id || '').trim();
    const existing = await prisma.advertisement.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 404, 'Advertisement not found.');
      return;
    }

    const now = new Date();
    if (existing.endDate < now) {
      sendError(
        res,
        400,
        'Cannot approve an advertisement whose end date has already passed. Extend the schedule first.'
      );
      return;
    }

    const nextStatus: AdvertisementStatus = existing.startDate <= now ? 'ACTIVE' : 'SCHEDULED';

    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.advertisement.update({
        where: { id },
        data: {
          status: nextStatus,
          approvedById: req.adminAuth!.userId,
          approvedAt: now,
          rejectionReason: null,
          archivedAt: null,
        },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: req.adminAuth!.userId,
        actorRoleCode: req.adminAuth!.activeRole,
        action: 'ADVERTISEMENT_APPROVED',
        targetType: 'ADVERTISEMENT',
        targetId: record.id,
        previousState: { status: existing.status },
        newState: { status: record.status, approvedById: record.approvedById },
        meta: extractRequestAuditMeta(req),
      });

      return record;
    });

    sendSuccess(res, 200, 'Advertisement approved.', {
      advertisement: { ...updated, placements: getEffectivePlacements(updated) },
    });
  } catch (err) {
    next(err);
  }
}

export async function publishAdminAdvertisementHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const id = String(req.params.id || '').trim();
    const existing = await prisma.advertisement.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 404, 'Advertisement not found.');
      return;
    }

    const now = new Date();
    if (existing.endDate < now) {
      sendError(
        res,
        400,
        'Cannot publish an expired advertisement. Update its end date to a future date first.'
      );
      return;
    }

    const nextStatus: AdvertisementStatus = existing.startDate <= now ? 'ACTIVE' : 'SCHEDULED';

    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.advertisement.update({
        where: { id },
        data: {
          status: nextStatus,
          approvedById: req.adminAuth!.userId,
          approvedAt: existing.approvedAt ?? now,
          rejectionReason: null,
          archivedAt: null,
        },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: req.adminAuth!.userId,
        actorRoleCode: req.adminAuth!.activeRole,
        action: 'ADVERTISEMENT_PUBLISHED',
        targetType: 'ADVERTISEMENT',
        targetId: record.id,
        previousState: { status: existing.status },
        newState: { status: record.status },
        meta: extractRequestAuditMeta(req),
      });

      return record;
    });

    sendSuccess(
      res,
      200,
      nextStatus === 'ACTIVE'
        ? 'Advertisement published and is now live.'
        : 'Advertisement approved and scheduled for its start date.',
      { advertisement: { ...updated, placements: getEffectivePlacements(updated) } }
    );
  } catch (err) {
    next(err);
  }
}

export async function pauseAdminAdvertisementHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const isSuperAdmin = req.adminAuth.roles.includes('SUPER_ADMIN');
    const perms = req.adminAuth.permissions ?? [];
    if (
      !isSuperAdmin &&
      !perms.includes('admin:ads:moderate') &&
      !perms.includes('admin:ads:update') &&
      !perms.includes('admin:ads:approve')
    ) {
      sendError(res, 403, 'Missing required administrator permission to pause advertisements.');
      return;
    }

    const id = String(req.params.id || '').trim();
    const existing = await prisma.advertisement.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 404, 'Advertisement not found.');
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.advertisement.update({
        where: { id },
        data: { status: 'PAUSED' },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: req.adminAuth!.userId,
        actorRoleCode: req.adminAuth!.activeRole,
        action: 'ADVERTISEMENT_PAUSED',
        targetType: 'ADVERTISEMENT',
        targetId: record.id,
        previousState: { status: existing.status },
        newState: { status: 'PAUSED' },
        meta: extractRequestAuditMeta(req),
      });

      return record;
    });

    sendSuccess(res, 200, 'Advertisement paused and removed from public pages.', {
      advertisement: { ...updated, placements: getEffectivePlacements(updated) },
    });
  } catch (err) {
    next(err);
  }
}

export async function resumeAdminAdvertisementHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const id = String(req.params.id || '').trim();
    const existing = await prisma.advertisement.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 404, 'Advertisement not found.');
      return;
    }

    const now = new Date();
    if (existing.endDate < now) {
      sendError(
        res,
        400,
        'Cannot resume an advertisement whose schedule has expired. Update its end date first.'
      );
      return;
    }

    const nextStatus: AdvertisementStatus = existing.startDate <= now ? 'ACTIVE' : 'SCHEDULED';

    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.advertisement.update({
        where: { id },
        data: {
          status: nextStatus,
          approvedById: existing.approvedById ?? req.adminAuth!.userId,
          approvedAt: existing.approvedAt ?? now,
          archivedAt: null,
        },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: req.adminAuth!.userId,
        actorRoleCode: req.adminAuth!.activeRole,
        action: 'ADVERTISEMENT_RESUMED',
        targetType: 'ADVERTISEMENT',
        targetId: record.id,
        previousState: { status: existing.status },
        newState: { status: record.status },
        meta: extractRequestAuditMeta(req),
      });

      return record;
    });

    sendSuccess(res, 200, `Advertisement resumed (${nextStatus}).`, {
      advertisement: { ...updated, placements: getEffectivePlacements(updated) },
    });
  } catch (err) {
    next(err);
  }
}

export async function scheduleAdminAdvertisementHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const id = String(req.params.id || '').trim();
    const { startDate: rawStart, endDate: rawEnd } = req.body as z.infer<
      typeof scheduleAdvertisementSchema
    >;

    const existing = await prisma.advertisement.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 404, 'Advertisement not found.');
      return;
    }

    const now = new Date();
    const startDate = new Date(rawStart);
    const endDate = new Date(rawEnd);

    if (endDate <= now) {
      sendError(res, 400, 'Scheduled end date must be in the future.');
      return;
    }

    const nextStatus: AdvertisementStatus = startDate <= now ? 'ACTIVE' : 'SCHEDULED';

    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.advertisement.update({
        where: { id },
        data: {
          startDate,
          endDate,
          status: nextStatus,
          approvedById: req.adminAuth!.userId,
          approvedAt: existing.approvedAt ?? now,
          rejectionReason: null,
          archivedAt: null,
        },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: req.adminAuth!.userId,
        actorRoleCode: req.adminAuth!.activeRole,
        action: 'ADVERTISEMENT_SCHEDULED',
        targetType: 'ADVERTISEMENT',
        targetId: record.id,
        previousState: {
          status: existing.status,
          startDate: existing.startDate,
          endDate: existing.endDate,
        },
        newState: {
          status: record.status,
          startDate: record.startDate,
          endDate: record.endDate,
        },
        meta: extractRequestAuditMeta(req),
      });

      return record;
    });

    sendSuccess(res, 200, 'Advertisement schedule updated.', {
      advertisement: { ...updated, placements: getEffectivePlacements(updated) },
    });
  } catch (err) {
    next(err);
  }
}

export async function duplicateAdminAdvertisementHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const id = String(req.params.id || '').trim();
    const source = await prisma.advertisement.findUnique({ where: { id } });
    if (!source) {
      sendError(res, 404, 'Advertisement not found.');
      return;
    }

    const copyTitle = `${source.title} (Copy)`.slice(0, 140);
    const placements = getEffectivePlacements(source);

    const duplicated = await prisma.$transaction(async (tx) => {
      const record = await tx.advertisement.create({
        data: {
          title: copyTitle,
          description: source.description,
          fullDescription: source.fullDescription,
          advertiserName: source.advertiserName,
          advertiserContact: source.advertiserContact,
          imageUrl: source.imageUrl,
          imageStorageKey: source.imageStorageKey,
          imageMimeType: source.imageMimeType,
          imageSizeBytes: source.imageSizeBytes,
          mobileImageUrl: source.mobileImageUrl,
          mobileImageStorageKey: source.mobileImageStorageKey,
          type: source.type,
          placement: placements[0],
          placements,
          targetCategory: source.targetCategory,
          targetAudiences: source.targetAudiences,
          targetCities: source.targetCities,
          targetProvinces: source.targetProvinces,
          targetProductCategories: source.targetProductCategories,
          targetServiceCategories: source.targetServiceCategories,
          destinationUrl: source.destinationUrl,
          ctaText: source.ctaText,
          startDate: source.startDate,
          endDate: source.endDate,
          priority: source.priority,
          sortOrder: source.sortOrder,
          status: 'DRAFT',
          createdById: req.adminAuth!.userId,
        },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: req.adminAuth!.userId,
        actorRoleCode: req.adminAuth!.activeRole,
        action: 'ADVERTISEMENT_DUPLICATED',
        targetType: 'ADVERTISEMENT',
        targetId: record.id,
        previousState: { sourceAdvertisementId: source.id, sourceTitle: source.title },
        newState: { title: record.title, status: 'DRAFT' },
        meta: extractRequestAuditMeta(req),
      });

      return record;
    });

    sendSuccess(res, 201, 'Advertisement duplicated as draft.', {
      advertisement: {
        ...duplicated,
        placements: getEffectivePlacements(duplicated),
        impressions: 0,
        clicks: 0,
        ctr: 0,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function archiveAdminAdvertisementHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const id = String(req.params.id || '').trim();
    const existing = await prisma.advertisement.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 404, 'Advertisement not found.');
      return;
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.advertisement.update({
        where: { id },
        data: {
          status: 'ARCHIVED',
          archivedAt: now,
        },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: req.adminAuth!.userId,
        actorRoleCode: req.adminAuth!.activeRole,
        action: 'ADVERTISEMENT_ARCHIVED',
        targetType: 'ADVERTISEMENT',
        targetId: record.id,
        previousState: { status: existing.status },
        newState: { status: 'ARCHIVED', archivedAt: now },
        meta: extractRequestAuditMeta(req),
      });

      return record;
    });

    sendSuccess(res, 200, 'Advertisement archived and preserved for historical records.', {
      advertisement: { ...updated, placements: getEffectivePlacements(updated) },
    });
  } catch (err) {
    next(err);
  }
}

export async function rejectAdminAdvertisementHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const isSuperAdmin = req.adminAuth.roles.includes('SUPER_ADMIN');
    const perms = req.adminAuth.permissions ?? [];
    if (
      !isSuperAdmin &&
      !perms.includes('admin:ads:moderate') &&
      !perms.includes('admin:ads:approve') &&
      !perms.includes('admin:ads:update')
    ) {
      sendError(res, 403, 'Missing required administrator permission to reject advertisements.');
      return;
    }

    const id = String(req.params.id || '').trim();
    const { reason } = req.body as z.infer<typeof rejectAdvertisementSchema>;

    const existing = await prisma.advertisement.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 404, 'Advertisement not found.');
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.advertisement.update({
        where: { id },
        data: {
          status: 'REJECTED',
          rejectionReason: reason,
        },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          approvedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: req.adminAuth!.userId,
        actorRoleCode: req.adminAuth!.activeRole,
        action: 'ADVERTISEMENT_REJECTED',
        targetType: 'ADVERTISEMENT',
        targetId: record.id,
        reason,
        previousState: { status: existing.status },
        newState: { status: 'REJECTED', rejectionReason: reason },
        meta: extractRequestAuditMeta(req),
      });

      return record;
    });

    sendSuccess(res, 200, 'Advertisement rejected.', {
      advertisement: { ...updated, placements: getEffectivePlacements(updated) },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminAdvertisementHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const id = String(req.params.id || '').trim();
    const existing = await prisma.advertisement.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 404, 'Advertisement not found.');
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.advertisement.delete({ where: { id } });
      await recordAdminAuditLog(tx, {
        actorUserId: req.adminAuth!.userId,
        actorRoleCode: req.adminAuth!.activeRole,
        action: 'ADVERTISEMENT_DELETED',
        targetType: 'ADVERTISEMENT',
        targetId: existing.id,
        previousState: {
          title: existing.title,
          placements: getEffectivePlacements(existing),
          status: existing.status,
        },
        meta: extractRequestAuditMeta(req),
      });
    });

    await safeDeleteUnsharedImage(existing.imageStorageKey);
    await safeDeleteUnsharedImage(existing.mobileImageStorageKey);

    sendSuccess(res, 200, 'Advertisement deleted.', { deletedId: existing.id });
  } catch (err) {
    next(err);
  }
}

// =============================================================================
// Analytics Aggregation & CSV Export
// =============================================================================

async function computeAdvertisementAnalytics(query: Request['query']) {
  const prisma = getPrismaClient();
  if (!prisma) {
    throw new Error('Database unavailable.');
  }

  const fromRaw = typeof query.from === 'string' ? query.from.trim() : '';
  const toRaw = typeof query.to === 'string' ? query.to.trim() : '';
  const placementFilter =
    typeof query.placement === 'string' ? query.placement.trim().toUpperCase() : '';
  const typeFilter = typeof query.type === 'string' ? query.type.trim().toUpperCase() : '';
  const adIdFilter =
    typeof query.advertisementId === 'string' ? query.advertisementId.trim() : '';

  const daysParam = Number.parseInt(String(query.days || '30'), 10);
  const days = [7, 14, 30, 90, 365].includes(daysParam) ? daysParam : 30;

  let rangeStart = new Date();
  rangeStart.setUTCHours(0, 0, 0, 0);
  rangeStart.setUTCDate(rangeStart.getUTCDate() - (days - 1));
  let rangeEnd = new Date();
  rangeEnd.setUTCHours(23, 59, 59, 999);

  if (fromRaw && !Number.isNaN(Date.parse(fromRaw))) {
    rangeStart = new Date(fromRaw);
    if (/^\d{4}-\d{2}-\d{2}$/.test(fromRaw)) rangeStart.setUTCHours(0, 0, 0, 0);
  }
  if (toRaw && !Number.isNaN(Date.parse(toRaw))) {
    rangeEnd = new Date(toRaw);
    if (/^\d{4}-\d{2}-\d{2}$/.test(toRaw)) rangeEnd.setUTCHours(23, 59, 59, 999);
  }
  if (rangeEnd < rangeStart) {
    const tmp = rangeStart;
    rangeStart = rangeEnd;
    rangeEnd = tmp;
  }

  const adWhere: Prisma.AdvertisementWhereInput = {};
  if (adIdFilter) adWhere.id = adIdFilter;
  if (typeFilter && (advertisementTypeValues as readonly string[]).includes(typeFilter)) {
    adWhere.type = typeFilter as AdvertisementType;
  }
  if (
    placementFilter &&
    (advertisementPlacementValues as readonly string[]).includes(placementFilter)
  ) {
    const pVal = placementFilter as AdvertisementPlacement;
    adWhere.OR = [{ placement: pVal }, { placements: { has: pVal } }];
  }

  const ads = await prisma.advertisement.findMany({
    where: adWhere,
    orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      title: true,
      advertiserName: true,
      placement: true,
      placements: true,
      type: true,
      status: true,
      startDate: true,
      endDate: true,
    },
  });

  const adById = new Map(ads.map((a) => [a.id, a]));
  const adIds = ads.map((a) => a.id);

  const eventWhere: Prisma.AdvertisementAnalyticsWhereInput = {
    createdAt: { gte: rangeStart, lte: rangeEnd },
    ...(adIds.length > 0 ? { advertisementId: { in: adIds } } : { advertisementId: '__none__' }),
  };
  if (
    placementFilter &&
    (advertisementPlacementValues as readonly string[]).includes(placementFilter)
  ) {
    eventWhere.OR = [
      { placement: placementFilter as AdvertisementPlacement },
      { placement: null },
    ];
  }

  const events =
    adIds.length > 0
      ? await prisma.advertisementAnalytics.findMany({
          where: eventWhere,
          select: {
            advertisementId: true,
            eventType: true,
            placement: true,
            createdAt: true,
          },
        })
      : [];

  let totalImpressions = 0;
  let totalClicks = 0;

  const perAdMap = new Map<string, { impressions: number; clicks: number }>();
  const dailyMap = new Map<string, { date: string; impressions: number; clicks: number }>();
  const weeklyMap = new Map<
    string,
    { weekStart: string; weekEnd: string; impressions: number; clicks: number }
  >();
  const monthlyMap = new Map<string, { month: string; impressions: number; clicks: number }>();
  const placementMap = new Map<
    AdvertisementPlacement,
    { placement: AdvertisementPlacement; impressions: number; clicks: number; adCount: number }
  >();
  const typeMap = new Map<
    AdvertisementType,
    { type: AdvertisementType; impressions: number; clicks: number; adCount: number }
  >();

  // Pre-seed continuous daily buckets (capped at 366 days)
  const daySpan = Math.min(
    366,
    Math.max(1, Math.ceil((rangeEnd.getTime() - rangeStart.getTime()) / (24 * 60 * 60 * 1000)) + 1)
  );
  for (let i = 0; i < daySpan; i += 1) {
    const d = new Date(rangeStart);
    d.setUTCDate(rangeStart.getUTCDate() + i);
    if (d > rangeEnd) break;
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, { date: key, impressions: 0, clicks: 0 });
  }

  for (const ad of ads) {
    for (const p of getEffectivePlacements(ad)) {
      const pEntry = placementMap.get(p) ?? { placement: p, impressions: 0, clicks: 0, adCount: 0 };
      pEntry.adCount += 1;
      placementMap.set(p, pEntry);
    }
    const tEntry = typeMap.get(ad.type) ?? {
      type: ad.type,
      impressions: 0,
      clicks: 0,
      adCount: 0,
    };
    tEntry.adCount += 1;
    typeMap.set(ad.type, tEntry);
  }

  for (const ev of events) {
    const ad = adById.get(ev.advertisementId);
    if (!ad) continue;

    const dateKey = ev.createdAt.toISOString().slice(0, 10);
    const monthKey = ev.createdAt.toISOString().slice(0, 7);
    const week = getIsoWeekBucket(ev.createdAt);
    const evPlacement = ev.placement ?? ad.placement;

    const dayEntry = dailyMap.get(dateKey) ?? { date: dateKey, impressions: 0, clicks: 0 };
    const weekEntry = weeklyMap.get(week.key) ?? {
      weekStart: week.weekStart,
      weekEnd: week.weekEnd,
      impressions: 0,
      clicks: 0,
    };
    const monthEntry = monthlyMap.get(monthKey) ?? { month: monthKey, impressions: 0, clicks: 0 };
    const adEntry = perAdMap.get(ev.advertisementId) ?? { impressions: 0, clicks: 0 };
    const pEntry = placementMap.get(evPlacement) ?? {
      placement: evPlacement,
      impressions: 0,
      clicks: 0,
      adCount: 0,
    };
    const tEntry = typeMap.get(ad.type) ?? {
      type: ad.type,
      impressions: 0,
      clicks: 0,
      adCount: 0,
    };

    if (ev.eventType === 'IMPRESSION') {
      totalImpressions += 1;
      dayEntry.impressions += 1;
      weekEntry.impressions += 1;
      monthEntry.impressions += 1;
      adEntry.impressions += 1;
      pEntry.impressions += 1;
      tEntry.impressions += 1;
    } else if (ev.eventType === 'CLICK') {
      totalClicks += 1;
      dayEntry.clicks += 1;
      weekEntry.clicks += 1;
      monthEntry.clicks += 1;
      adEntry.clicks += 1;
      pEntry.clicks += 1;
      tEntry.clicks += 1;
    }

    dailyMap.set(dateKey, dayEntry);
    weeklyMap.set(week.key, weekEntry);
    monthlyMap.set(monthKey, monthEntry);
    perAdMap.set(ev.advertisementId, adEntry);
    placementMap.set(evPlacement, pEntry);
    typeMap.set(ad.type, tEntry);
  }

  const daily = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({ ...d, ctr: calculateCtr(d.impressions, d.clicks) }));

  const weekly = Array.from(weeklyMap.values())
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
    .map((w) => ({
      ...w,
      label: `${w.weekStart} to ${w.weekEnd}`,
      ctr: calculateCtr(w.impressions, w.clicks),
    }));

  const monthly = Array.from(monthlyMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({ ...m, ctr: calculateCtr(m.impressions, m.clicks) }));

  const byPlacement = Array.from(placementMap.values())
    .map((p) => ({ ...p, ctr: calculateCtr(p.impressions, p.clicks) }))
    .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);

  const byType = Array.from(typeMap.values())
    .map((t) => ({ ...t, ctr: calculateCtr(t.impressions, t.clicks) }))
    .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);

  const byAdvertisement = ads
    .map((ad) => {
      const stats = perAdMap.get(ad.id) ?? { impressions: 0, clicks: 0 };
      return {
        ...ad,
        placements: getEffectivePlacements(ad),
        impressions: stats.impressions,
        clicks: stats.clicks,
        ctr: calculateCtr(stats.impressions, stats.clicks),
      };
    })
    .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);

  return {
    days,
    range: {
      from: rangeStart.toISOString().slice(0, 10),
      to: rangeEnd.toISOString().slice(0, 10),
    },
    totals: {
      impressions: totalImpressions,
      clicks: totalClicks,
      ctr: calculateCtr(totalImpressions, totalClicks),
    },
    daily,
    weekly,
    monthly,
    byPlacement,
    byType,
    byAdvertisement,
  };
}

export async function getAdvertisementAnalyticsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const data = await computeAdvertisementAnalytics(req.query);
    sendSuccess(res, 200, 'Advertisement analytics loaded.', data);
  } catch (err) {
    next(err);
  }
}

export async function exportAdvertisementAnalyticsCsvHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrismaClient();
  if (!prisma || !req.adminAuth) {
    sendError(res, 503, 'Database unavailable.');
    return;
  }

  try {
    const data = await computeAdvertisementAnalytics(req.query);

    const lines: string[] = [];
    lines.push(
      [
        'Section',
        'Identifier / Date',
        'Name / Period',
        'Type',
        'Placements',
        'Status',
        'Impressions',
        'Clicks',
        'CTR (%)',
      ]
        .map(csvCell)
        .join(',')
    );

    lines.push(
      [
        'SUMMARY',
        `${data.range.from} to ${data.range.to}`,
        'All Matching Advertisements',
        '',
        '',
        '',
        data.totals.impressions,
        data.totals.clicks,
        data.totals.ctr,
      ]
        .map(csvCell)
        .join(',')
    );

    for (const ad of data.byAdvertisement) {
      lines.push(
        [
          'ADVERTISEMENT',
          ad.id,
          ad.title,
          ad.type,
          ad.placements.join(' | '),
          ad.status,
          ad.impressions,
          ad.clicks,
          ad.ctr,
        ]
          .map(csvCell)
          .join(',')
      );
    }

    for (const p of data.byPlacement) {
      lines.push(
        ['BY_PLACEMENT', p.placement, p.placement, '', p.placement, '', p.impressions, p.clicks, p.ctr]
          .map(csvCell)
          .join(',')
      );
    }

    for (const t of data.byType) {
      lines.push(
        ['BY_TYPE', t.type, t.type, t.type, '', '', t.impressions, t.clicks, t.ctr]
          .map(csvCell)
          .join(',')
      );
    }

    for (const d of data.daily) {
      lines.push(
        ['DAILY', d.date, d.date, '', '', '', d.impressions, d.clicks, d.ctr]
          .map(csvCell)
          .join(',')
      );
    }

    await recordAdminAuditLog(prisma, {
      actorUserId: req.adminAuth.userId,
      actorRoleCode: req.adminAuth.activeRole,
      action: 'ADVERTISEMENT_ANALYTICS_EXPORTED',
      targetType: 'ADVERTISEMENT_ANALYTICS',
      targetId: `${data.range.from}_${data.range.to}`,
      newState: {
        from: data.range.from,
        to: data.range.to,
        impressions: data.totals.impressions,
        clicks: data.totals.clicks,
      },
      meta: extractRequestAuditMeta(req),
    });

    const filename = `localmarket-ad-analytics-${data.range.from}-to-${data.range.to}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(lines.join('\n'));
  } catch (err) {
    next(err);
  }
}
