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
// Validation Helpers & Schemas
// =============================================================================

const advertisementTypeValues = [
  'HOMEPAGE_MAIN_BANNER',
  'PROMOTIONAL_BANNER',
  'CATEGORY_BANNER',
  'SPONSORED_SECTION',
  'FEATURED_CAMPAIGN',
] as const;

const advertisementPlacementValues = [
  'HOMEPAGE_TOP_CAROUSEL',
  'HOMEPAGE_PROMO_SECTION',
  'CATEGORY_PAGE',
  'MARKETPLACE_LISTING_SECTION',
  'SERVICES_SECTION',
] as const;

const advertisementStatusValues = [
  'DRAFT',
  'PENDING',
  'APPROVED',
  'SCHEDULED',
  'ACTIVE',
  'PAUSED',
  'REJECTED',
  'EXPIRED',
] as const;

function isSafeDestinationUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 1000) return false;

  // Internal application routes (e.g., /buy-sell, /categories/vehicles, /services?q=ac)
  if (trimmed.startsWith('/')) {
    // Reject protocol-relative URLs (//evil.com) or control chars
    return !trimmed.startsWith('//') && !/[\r\n\t]/.test(trimmed);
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

export const uploadAdImageSchema = z.object({
  fileData: z.string().min(32, 'Image file payload is required.'),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
  fileName: z.string().max(200).optional(),
});

export const createAdvertisementSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(140),
    description: z.string().trim().max(400).optional().nullable(),
    imageUrl: z
      .string()
      .trim()
      .refine(isSafeImageUrl, 'A valid uploaded banner image URL is required.'),
    imageStorageKey: z.string().trim().max(120).optional().nullable(),
    imageMimeType: z.string().trim().max(60).optional().nullable(),
    imageSizeBytes: z.number().int().min(1).max(10_000_000).optional().nullable(),
    type: z.enum(advertisementTypeValues).default('HOMEPAGE_MAIN_BANNER'),
    placement: z.enum(advertisementPlacementValues).default('HOMEPAGE_TOP_CAROUSEL'),
    targetCategory: z.string().trim().max(100).optional().nullable(),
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
    status: z
      .enum(['DRAFT', 'PENDING', 'APPROVED', 'SCHEDULED', 'ACTIVE', 'PAUSED'])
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
    imageUrl: z
      .string()
      .trim()
      .refine(isSafeImageUrl, 'A valid uploaded banner image URL is required.')
      .optional(),
    imageStorageKey: z.string().trim().max(120).optional().nullable(),
    imageMimeType: z.string().trim().max(60).optional().nullable(),
    imageSizeBytes: z.number().int().min(1).max(10_000_000).optional().nullable(),
    type: z.enum(advertisementTypeValues).optional(),
    placement: z.enum(advertisementPlacementValues).optional(),
    targetCategory: z.string().trim().max(100).optional().nullable(),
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

export const trackAdEventSchema = z.object({
  sessionKey: z.string().trim().max(120).optional(),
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

function computeEffectiveStatus(
  status: AdvertisementStatus,
  startDate: Date,
  endDate: Date,
  now: Date
): AdvertisementStatus {
  if (
    (status === 'ACTIVE' || status === 'SCHEDULED' || status === 'APPROVED') &&
    endDate < now
  ) {
    return 'EXPIRED';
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

    const where: Prisma.AdvertisementWhereInput = {
      status: 'ACTIVE',
      startDate: { lte: now },
      endDate: { gte: now },
    };

    if (
      rawPlacement &&
      (advertisementPlacementValues as readonly string[]).includes(rawPlacement)
    ) {
      where.placement = rawPlacement as AdvertisementPlacement;
    }

    if (rawCategory) {
      where.OR = [
        { targetCategory: null },
        { targetCategory: '' },
        { targetCategory: { equals: rawCategory, mode: 'insensitive' } },
      ];
    }

    const ads = await prisma.advertisement.findMany({
      where,
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
      take: 20,
      select: {
        id: true,
        title: true,
        description: true,
        imageUrl: true,
        type: true,
        placement: true,
        targetCategory: true,
        destinationUrl: true,
        ctaText: true,
        startDate: true,
        endDate: true,
        priority: true,
        status: true,
      },
    });

    sendSuccess(res, 200, 'Active advertisements loaded.', { advertisements: ads });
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
        imageUrl: true,
        type: true,
        placement: true,
        targetCategory: true,
        destinationUrl: true,
        ctaText: true,
        startDate: true,
        endDate: true,
        priority: true,
        status: true,
      },
    });

    if (!ad) {
      sendError(res, 404, 'Advertisement not found or not currently active.');
      return;
    }

    sendSuccess(res, 200, 'Advertisement loaded.', { advertisement: ad });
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
      select: { id: true },
    });

    if (!ad) {
      sendError(res, 404, 'Active advertisement not found.');
      return;
    }

    const sessionKey =
      typeof req.body?.sessionKey === 'string' ? req.body.sessionKey.trim() : undefined;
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
      select: { id: true },
    });

    if (!ad) {
      sendError(res, 404, 'Active advertisement not found.');
      return;
    }

    const sessionKey =
      typeof req.body?.sessionKey === 'string' ? req.body.sessionKey.trim() : undefined;
    const visitorKey = computeVisitorKey(req, sessionKey);

    await prisma.advertisementAnalytics.create({
      data: {
        advertisementId: ad.id,
        eventType: AdvertisementEventType.CLICK,
        visitorKey,
      },
    });

    sendSuccess(res, 201, 'Click recorded.', { recorded: true });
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
    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const pageSize = Math.min(
      50,
      Math.max(1, Number.parseInt(String(req.query.pageSize || '15'), 10) || 15)
    );

    const where: Prisma.AdvertisementWhereInput = {};
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { targetCategory: { contains: search, mode: 'insensitive' } },
        { destinationUrl: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (statusParam && (advertisementStatusValues as readonly string[]).includes(statusParam)) {
      where.status = statusParam as AdvertisementStatus;
    }
    if (typeParam && (advertisementTypeValues as readonly string[]).includes(typeParam)) {
      where.type = typeParam as AdvertisementType;
    }
    if (
      placementParam &&
      (advertisementPlacementValues as readonly string[]).includes(placementParam)
    ) {
      where.placement = placementParam as AdvertisementPlacement;
    }

    const [totalFiltered, items, statusCounts, totalAnalytics] = await Promise.all([
      prisma.advertisement.count({ where }),
      prisma.advertisement.findMany({
        where,
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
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
        impressions: metrics.impressions,
        clicks: metrics.clicks,
        ctr: calculateCtr(metrics.impressions, metrics.clicks),
      };
    });

    const byStatus: Record<string, number> = {
      DRAFT: 0,
      PENDING: 0,
      APPROVED: 0,
      SCHEDULED: 0,
      ACTIVE: 0,
      PAUSED: 0,
      REJECTED: 0,
      EXPIRED: 0,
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

    const metrics = await prisma.advertisementAnalytics.groupBy({
      by: ['eventType'],
      where: { advertisementId: ad.id },
      _count: { _all: true },
    });

    let impressions = 0;
    let clicks = 0;
    for (const row of metrics) {
      if (row.eventType === 'IMPRESSION') impressions = row._count._all;
      if (row.eventType === 'CLICK') clicks = row._count._all;
    }

    sendSuccess(res, 200, 'Advertisement details loaded.', {
      advertisement: {
        ...ad,
        impressions,
        clicks,
        ctr: calculateCtr(impressions, clicks),
      },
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

    let initialStatus: AdvertisementStatus = body.status ?? 'PENDING';
    if (!canSelfApprove && ['APPROVED', 'ACTIVE', 'SCHEDULED'].includes(initialStatus)) {
      initialStatus = 'PENDING';
    } else if (['APPROVED', 'ACTIVE', 'SCHEDULED'].includes(initialStatus)) {
      initialStatus = computeEffectiveStatus(initialStatus, startDate, endDate, now);
    }

    const isApprovedAtCreation = ['APPROVED', 'ACTIVE', 'SCHEDULED'].includes(initialStatus);

    const created = await prisma.advertisement.create({
      data: {
        title: body.title,
        description: body.description?.trim() || null,
        imageUrl: body.imageUrl,
        imageStorageKey: body.imageStorageKey ?? null,
        imageMimeType: body.imageMimeType ?? null,
        imageSizeBytes: body.imageSizeBytes ?? null,
        type: body.type as AdvertisementType,
        placement: body.placement as AdvertisementPlacement,
        targetCategory: body.targetCategory?.trim() || null,
        destinationUrl: body.destinationUrl,
        ctaText: body.ctaText,
        startDate,
        endDate,
        priority: body.priority,
        status: initialStatus,
        createdById: req.adminAuth.userId,
        approvedById: isApprovedAtCreation ? req.adminAuth.userId : null,
        approvedAt: isApprovedAtCreation ? now : null,
      },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
        approvedBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    await recordAdminAuditLog(prisma, {
      actorUserId: req.adminAuth.userId,
      actorRoleCode: req.adminAuth.activeRole,
      action: 'ADVERTISEMENT_CREATED',
      targetType: 'ADVERTISEMENT',
      targetId: created.id,
      newState: {
        title: created.title,
        type: created.type,
        placement: created.placement,
        status: created.status,
        priority: created.priority,
      },
      meta: extractRequestAuditMeta(req),
    });

    sendSuccess(res, 201, 'Advertisement created.', {
      advertisement: {
        ...created,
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

    const updated = await prisma.advertisement.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined
          ? { description: body.description?.trim() || null }
          : {}),
        ...(body.imageUrl !== undefined ? { imageUrl: body.imageUrl } : {}),
        ...(body.imageStorageKey !== undefined ? { imageStorageKey: body.imageStorageKey } : {}),
        ...(body.imageMimeType !== undefined ? { imageMimeType: body.imageMimeType } : {}),
        ...(body.imageSizeBytes !== undefined ? { imageSizeBytes: body.imageSizeBytes } : {}),
        ...(body.type !== undefined ? { type: body.type as AdvertisementType } : {}),
        ...(body.placement !== undefined
          ? { placement: body.placement as AdvertisementPlacement }
          : {}),
        ...(body.targetCategory !== undefined
          ? { targetCategory: body.targetCategory?.trim() || null }
          : {}),
        ...(body.destinationUrl !== undefined ? { destinationUrl: body.destinationUrl } : {}),
        ...(body.ctaText !== undefined ? { ctaText: body.ctaText } : {}),
        startDate,
        endDate,
        ...(body.priority !== undefined ? { priority: body.priority } : {}),
        status: nextStatus,
      },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
        approvedBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    // Clean up old disk image if replaced with a different uploaded file
    if (
      body.imageStorageKey &&
      existing.imageStorageKey &&
      body.imageStorageKey !== existing.imageStorageKey
    ) {
      await deleteAdImageFile(existing.imageStorageKey);
    }

    await recordAdminAuditLog(prisma, {
      actorUserId: req.adminAuth.userId,
      actorRoleCode: req.adminAuth.activeRole,
      action: 'ADVERTISEMENT_UPDATED',
      targetType: 'ADVERTISEMENT',
      targetId: updated.id,
      previousState: {
        title: existing.title,
        status: existing.status,
        placement: existing.placement,
        priority: existing.priority,
      },
      newState: {
        title: updated.title,
        status: updated.status,
        placement: updated.placement,
        priority: updated.priority,
      },
      meta: extractRequestAuditMeta(req),
    });

    sendSuccess(res, 200, 'Advertisement updated.', { advertisement: updated });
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

    const isFullAdmin =
      req.adminAuth.roles.includes('SUPER_ADMIN') || req.adminAuth.roles.includes('ADMIN');

    // Moderators may pause or reject advertisements, but only SUPER_ADMIN / ADMIN can publish or activate
    if (!isFullAdmin && status !== 'PAUSED' && status !== 'REJECTED') {
      sendError(
        res,
        403,
        'Only SUPER_ADMIN or ADMIN can activate, schedule, or approve advertisements.'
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

    const updated = await prisma.advertisement.update({
      where: { id },
      data: {
        status: effectiveStatus,
        ...(effectiveStatus === 'REJECTED' ? { rejectionReason: reason?.trim() || 'Rejected by moderator' } : {}),
        ...(['ACTIVE', 'APPROVED', 'SCHEDULED'].includes(effectiveStatus)
          ? {
              approvedById: req.adminAuth.userId,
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

    await recordAdminAuditLog(prisma, {
      actorUserId: req.adminAuth.userId,
      actorRoleCode: req.adminAuth.activeRole,
      action: 'ADVERTISEMENT_STATUS_UPDATED',
      targetType: 'ADVERTISEMENT',
      targetId: updated.id,
      reason: reason?.trim() || undefined,
      previousState: { status: existing.status },
      newState: { status: updated.status },
      meta: extractRequestAuditMeta(req),
    });

    sendSuccess(res, 200, 'Advertisement status updated.', { advertisement: updated });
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

    const nextStatus: AdvertisementStatus =
      existing.startDate <= now ? 'ACTIVE' : 'SCHEDULED';

    const updated = await prisma.advertisement.update({
      where: { id },
      data: {
        status: nextStatus,
        approvedById: req.adminAuth.userId,
        approvedAt: now,
        rejectionReason: null,
      },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
        approvedBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    await recordAdminAuditLog(prisma, {
      actorUserId: req.adminAuth.userId,
      actorRoleCode: req.adminAuth.activeRole,
      action: 'ADVERTISEMENT_APPROVED',
      targetType: 'ADVERTISEMENT',
      targetId: updated.id,
      previousState: { status: existing.status },
      newState: { status: updated.status, approvedById: updated.approvedById },
      meta: extractRequestAuditMeta(req),
    });

    sendSuccess(res, 200, 'Advertisement approved.', { advertisement: updated });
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
    const id = String(req.params.id || '').trim();
    const { reason } = req.body as z.infer<typeof rejectAdvertisementSchema>;

    const existing = await prisma.advertisement.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 404, 'Advertisement not found.');
      return;
    }

    const updated = await prisma.advertisement.update({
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

    await recordAdminAuditLog(prisma, {
      actorUserId: req.adminAuth.userId,
      actorRoleCode: req.adminAuth.activeRole,
      action: 'ADVERTISEMENT_REJECTED',
      targetType: 'ADVERTISEMENT',
      targetId: updated.id,
      reason,
      previousState: { status: existing.status },
      newState: { status: 'REJECTED', rejectionReason: reason },
      meta: extractRequestAuditMeta(req),
    });

    sendSuccess(res, 200, 'Advertisement rejected.', { advertisement: updated });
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

    await prisma.advertisement.delete({ where: { id } });

    if (existing.imageStorageKey) {
      await deleteAdImageFile(existing.imageStorageKey);
    }

    await recordAdminAuditLog(prisma, {
      actorUserId: req.adminAuth.userId,
      actorRoleCode: req.adminAuth.activeRole,
      action: 'ADVERTISEMENT_DELETED',
      targetType: 'ADVERTISEMENT',
      targetId: existing.id,
      previousState: {
        title: existing.title,
        placement: existing.placement,
        status: existing.status,
      },
      meta: extractRequestAuditMeta(req),
    });

    sendSuccess(res, 200, 'Advertisement deleted.', { deletedId: existing.id });
  } catch (err) {
    next(err);
  }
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
    const daysParam = Number.parseInt(String(req.query.days || '30'), 10);
    const days = [7, 14, 30, 90].includes(daysParam) ? daysParam : 30;
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (days - 1));

    const [ads, events] = await Promise.all([
      prisma.advertisement.findMany({
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          title: true,
          placement: true,
          type: true,
          status: true,
          startDate: true,
          endDate: true,
        },
      }),
      prisma.advertisementAnalytics.findMany({
        where: { createdAt: { gte: since } },
        select: {
          advertisementId: true,
          eventType: true,
          createdAt: true,
        },
      }),
    ]);

    let totalImpressions = 0;
    let totalClicks = 0;

    const perAdMap = new Map<string, { impressions: number; clicks: number }>();
    const dailyMap = new Map<string, { date: string; impressions: number; clicks: number }>();

    // Pre-seed date slots for continuous chart/table display
    for (let i = 0; i < days; i += 1) {
      const d = new Date(since);
      d.setDate(since.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { date: key, impressions: 0, clicks: 0 });
    }

    for (const ev of events) {
      const dateKey = ev.createdAt.toISOString().slice(0, 10);
      const dayEntry = dailyMap.get(dateKey);
      const adEntry = perAdMap.get(ev.advertisementId) ?? { impressions: 0, clicks: 0 };

      if (ev.eventType === 'IMPRESSION') {
        totalImpressions += 1;
        adEntry.impressions += 1;
        if (dayEntry) dayEntry.impressions += 1;
      } else if (ev.eventType === 'CLICK') {
        totalClicks += 1;
        adEntry.clicks += 1;
        if (dayEntry) dayEntry.clicks += 1;
      }

      perAdMap.set(ev.advertisementId, adEntry);
    }

    const daily = Array.from(dailyMap.values()).map((d) => ({
      ...d,
      ctr: calculateCtr(d.impressions, d.clicks),
    }));

    const byAdvertisement = ads
      .map((ad) => {
        const stats = perAdMap.get(ad.id) ?? { impressions: 0, clicks: 0 };
        return {
          ...ad,
          impressions: stats.impressions,
          clicks: stats.clicks,
          ctr: calculateCtr(stats.impressions, stats.clicks),
        };
      })
      .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);

    sendSuccess(res, 200, 'Advertisement analytics loaded.', {
      days,
      totals: {
        impressions: totalImpressions,
        clicks: totalClicks,
        ctr: calculateCtr(totalImpressions, totalClicks),
      },
      daily,
      byAdvertisement,
    });
  } catch (err) {
    next(err);
  }
}
