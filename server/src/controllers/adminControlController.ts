import type { NextFunction, Response } from 'express';
import {
  AccountStatus,
  BookingStatus,
  CapabilityType,
  ModerationStatus,
  NotificationType,
  OrderStatus,
  Prisma,
  ProductBadge,
  ProductCondition,
  ReportStatus,
  ServiceAvailability,
} from '@prisma/client';
import { z } from 'zod';
import { getPrismaClient } from '../config/prisma.ts';
import { extractRequestAuditMeta, recordAdminAuditLog } from '../services/auditLogService.ts';
import type { AuthenticatedRequest } from '../types/api.ts';
import { AppError, sendSuccess } from '../utils/apiResponse.ts';

function requireDb() {
  const prisma = getPrismaClient();
  if (!prisma) {
    throw new AppError(503, 'PostgreSQL database connection is currently unavailable.');
  }
  return prisma;
}

function formatDayKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildDateBuckets(days: number): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    keys.push(formatDayKey(dt));
  }
  return keys;
}

// =============================================================================
// 1. SUPER ADMIN OVERVIEW (12 REAL DATABASE KPI CARDS + ACTION ALERTS)
// =============================================================================

export async function getAdminOverviewHandler(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();

    const [
      totalUsers,
      totalBuyers,
      totalSellers,
      totalServiceProviders,
      totalProducts,
      pendingProductApprovals,
      totalServices,
      pendingServiceApprovals,
      totalOrders,
      totalBookings,
      totalCategories,
      activeAdministrators,
      reportedListings,
      openReports,
      pendingAdvertisements,
      activeAdvertisements,
      recentAuditLogs,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({
        where: {
          capabilities: {
            some: { capability: CapabilityType.BUY, isEnabled: true },
          },
        },
      }),
      prisma.user.count({
        where: {
          OR: [
            { capabilities: { some: { capability: CapabilityType.SELL, isEnabled: true } } },
            { products: { some: {} } },
          ],
        },
      }),
      prisma.user.count({
        where: {
          OR: [
            {
              capabilities: {
                some: { capability: CapabilityType.OFFER_SERVICES, isEnabled: true },
              },
            },
            { services: { some: {} } },
          ],
        },
      }),
      prisma.product.count(),
      prisma.product.count({
        where: {
          moderationStatus: { in: [ModerationStatus.UNDER_REVIEW, ModerationStatus.FLAGGED] },
        },
      }),
      prisma.service.count(),
      prisma.service.count({
        where: {
          moderationStatus: { in: [ModerationStatus.UNDER_REVIEW, ModerationStatus.FLAGGED] },
        },
      }),
      prisma.order.count(),
      prisma.serviceBooking.count(),
      prisma.category.count(),
      prisma.user.count({
        where: {
          accountStatus: AccountStatus.ACTIVE,
          adminRoleAssignments: { some: { isActive: true, revokedAt: null } },
        },
      }),
      prisma.abuseReport.count({
        where: {
          targetType: { in: ['PRODUCT', 'SERVICE'] },
          status: { in: [ReportStatus.OPEN, ReportStatus.INVESTIGATING] },
        },
      }),
      prisma.abuseReport.count({
        where: {
          status: { in: [ReportStatus.OPEN, ReportStatus.INVESTIGATING] },
        },
      }),
      prisma.advertisement.count({
        where: { status: 'PENDING' },
      }),
      prisma.advertisement.count({
        where: { status: 'ACTIVE' },
      }),
      prisma.adminAuditLog.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: {
            select: { id: true, fullName: true, email: true },
          },
        },
      }),
    ]);

    sendSuccess(res, 200, 'Super Admin overview metrics loaded from PostgreSQL.', {
      kpis: {
        totalUsers,
        totalBuyers,
        totalSellers,
        totalServiceProviders,
        totalProducts,
        pendingProductApprovals,
        totalServices,
        totalOrders,
        totalBookings,
        totalCategories,
        activeAdministrators,
        reportedListings,
      },
      alerts: {
        pendingProductApprovals,
        pendingServiceApprovals,
        openReports,
        pendingAdvertisements,
        activeAdvertisements,
      },
      recentActivity: recentAuditLogs.map((log) => ({
        id: log.id,
        action: log.action,
        targetType: log.targetType,
        targetId: log.targetId,
        actorRoleCode: log.actorRoleCode,
        actorName: log.actor.fullName,
        actorEmail: log.actor.email,
        reason: log.reason,
        createdAt: log.createdAt,
      })),
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

// =============================================================================
// 2. ANALYTICS & REPORTS (REAL POSTGRESQL AGGREGATIONS)
// =============================================================================

export async function getAdminAnalyticsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const rawDays = Number(req.query.days ?? 30);
    const days = [7, 14, 30, 90].includes(rawDays) ? rawDays : 30;
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - (days - 1));

    const dateKeys = buildDateBuckets(days);

    const [
      recentUsers,
      recentProducts,
      recentServices,
      recentOrders,
      recentBookings,
      productCategories,
      serviceCategories,
      ordersByStatus,
      bookingsByStatus,
      reportsByStatus,
      reportsByTarget,
      productsByModeration,
      servicesByModeration,
      totalConversations,
      totalMessages,
      totalVerifiedOrderAgg,
    ] = await Promise.all([
      prisma.user.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true },
      }),
      prisma.product.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true },
      }),
      prisma.service.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true },
      }),
      prisma.order.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true, total: true, status: true },
      }),
      prisma.serviceBooking.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true, quotedPrice: true, status: true },
      }),
      prisma.category.findMany({
        where: { type: 'PRODUCT' },
        select: {
          id: true,
          name: true,
          groupName: true,
          _count: { select: { products: true } },
        },
        orderBy: { products: { _count: 'desc' } },
        take: 10,
      }),
      prisma.category.findMany({
        where: { type: 'SERVICE' },
        select: {
          id: true,
          name: true,
          groupName: true,
          _count: { select: { services: true } },
        },
        orderBy: { services: { _count: 'desc' } },
        take: 10,
      }),
      prisma.order.groupBy({
        by: ['status'],
        _count: { _all: true },
        _sum: { total: true },
      }),
      prisma.serviceBooking.groupBy({
        by: ['status'],
        _count: { _all: true },
        _sum: { quotedPrice: true },
      }),
      prisma.abuseReport.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      prisma.abuseReport.groupBy({
        by: ['targetType'],
        _count: { _all: true },
      }),
      prisma.product.groupBy({
        by: ['moderationStatus'],
        _count: { _all: true },
      }),
      prisma.service.groupBy({
        by: ['moderationStatus'],
        _count: { _all: true },
      }),
      prisma.conversation.count(),
      prisma.message.count(),
      prisma.order.aggregate({
        where: { status: { not: OrderStatus.CANCELLED } },
        _sum: { total: true },
        _count: { _all: true },
      }),
    ]);

    const bucketMap = new Map<
      string,
      {
        date: string;
        users: number;
        products: number;
        services: number;
        orders: number;
        orderValuePkr: number;
        bookings: number;
      }
    >();

    for (const key of dateKeys) {
      bucketMap.set(key, {
        date: key,
        users: 0,
        products: 0,
        services: 0,
        orders: 0,
        orderValuePkr: 0,
        bookings: 0,
      });
    }

    for (const u of recentUsers) {
      const b = bucketMap.get(formatDayKey(u.createdAt));
      if (b) b.users += 1;
    }
    for (const p of recentProducts) {
      const b = bucketMap.get(formatDayKey(p.createdAt));
      if (b) b.products += 1;
    }
    for (const s of recentServices) {
      const b = bucketMap.get(formatDayKey(s.createdAt));
      if (b) b.services += 1;
    }
    for (const o of recentOrders) {
      const b = bucketMap.get(formatDayKey(o.createdAt));
      if (b) {
        b.orders += 1;
        if (o.status !== OrderStatus.CANCELLED) {
          b.orderValuePkr += Number(o.total);
        }
      }
    }
    for (const bk of recentBookings) {
      const b = bucketMap.get(formatDayKey(bk.createdAt));
      if (b) b.bookings += 1;
    }

    const dailySeries = Array.from(bucketMap.values());

    sendSuccess(res, 200, 'Platform analytics loaded from PostgreSQL.', {
      rangeDays: days,
      since: since.toISOString(),
      dailySeries,
      categoryPerformance: {
        products: productCategories.map((c) => ({
          id: c.id,
          name: c.name,
          groupName: c.groupName,
          count: c._count.products,
        })),
        services: serviceCategories.map((c) => ({
          id: c.id,
          name: c.name,
          groupName: c.groupName,
          count: c._count.services,
        })),
      },
      ordersBreakdown: ordersByStatus.map((row) => ({
        status: row.status,
        count: row._count._all,
        grossValuePkr: Number(row._sum.total ?? 0),
      })),
      bookingsBreakdown: bookingsByStatus.map((row) => ({
        status: row.status,
        count: row._count._all,
        quotedValuePkr: Number(row._sum.quotedPrice ?? 0),
      })),
      reportStats: {
        byStatus: reportsByStatus.map((r) => ({ status: r.status, count: r._count._all })),
        byTargetType: reportsByTarget.map((r) => ({
          targetType: r.targetType,
          count: r._count._all,
        })),
      },
      moderationSummary: {
        products: productsByModeration.map((r) => ({
          moderationStatus: r.moderationStatus,
          count: r._count._all,
        })),
        services: servicesByModeration.map((r) => ({
          moderationStatus: r.moderationStatus,
          count: r._count._all,
        })),
      },
      marketplaceActivity: {
        totalConversations,
        totalMessages,
        nonCancelledOrdersCount: totalVerifiedOrderAgg._count._all,
        nonCancelledOrderVolumePkr: Number(totalVerifiedOrderAgg._sum.total ?? 0),
        volumeNote:
          'Represents recorded non-cancelled marketplace order totals in PostgreSQL (COD / manual EasyPaisa / JazzCash references); online payment settlement gateway is not connected.',
      },
    });
  } catch (err) {
    next(err);
  }
}

// =============================================================================
// 3. ENHANCED USER & SERVICE PROVIDER MANAGEMENT
// =============================================================================

export const updateAdminUserProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().min(7).max(25).nullable().optional(),
    province: z.string().trim().min(2).max(80).optional(),
    city: z.string().trim().min(2).max(80).optional(),
    area: z.string().trim().min(2).max(120).optional(),
    reason: z.string().trim().min(3).max(300).optional(),
  })
  .refine(
    (d) =>
      d.fullName !== undefined ||
      d.phone !== undefined ||
      d.province !== undefined ||
      d.city !== undefined ||
      d.area !== undefined,
    { message: 'Provide at least one permitted user field to update.' }
  );

export const updateMarketplaceUserStatusSchema = z.object({
  accountStatus: z.nativeEnum(AccountStatus),
  reason: z.string().trim().min(3).max(300),
});

export async function getAdminUserDetailHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const userId = String(req.params.userId ?? '').trim();

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        avatarUrl: true,
        province: true,
        city: true,
        area: true,
        accountStatus: true,
        isEmailVerified: true,
        isPhoneVerified: true,
        sellerVerified: true,
        providerVerified: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
        capabilities: {
          select: { capability: true, isEnabled: true, activatedAt: true },
        },
        adminRoleAssignments: {
          where: { isActive: true, revokedAt: null },
          include: { role: { select: { code: true, name: true } } },
        },
        products: {
          take: 20,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            price: true,
            status: true,
            moderationStatus: true,
            city: true,
            createdAt: true,
            category: { select: { name: true } },
          },
        },
        services: {
          take: 20,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            startingPrice: true,
            status: true,
            moderationStatus: true,
            city: true,
            ratingAverage: true,
            reviewCount: true,
            createdAt: true,
            category: { select: { name: true } },
          },
        },
        orders: {
          take: 15,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            orderNumber: true,
            status: true,
            total: true,
            paymentMethod: true,
            createdAt: true,
          },
        },
        customerBookings: {
          take: 15,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            bookingNumber: true,
            serviceTitleSnapshot: true,
            status: true,
            quotedPrice: true,
            scheduledDate: true,
            createdAt: true,
          },
        },
        providerBookings: {
          take: 15,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            bookingNumber: true,
            serviceTitleSnapshot: true,
            customerNameSnapshot: true,
            status: true,
            quotedPrice: true,
            scheduledDate: true,
            createdAt: true,
          },
        },
        reportsAgainst: {
          take: 15,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            reportNumber: true,
            reason: true,
            status: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            products: true,
            services: true,
            orders: true,
            customerBookings: true,
            providerBookings: true,
            filedReports: true,
            reportsAgainst: true,
          },
        },
      },
    });

    if (!user) {
      throw new AppError(404, 'User not found.');
    }

    sendSuccess(res, 200, 'User detail loaded.', {
      user: {
        ...user,
        adminRoles: user.adminRoleAssignments.map((a) => a.role.code),
        products: user.products.map((p) => ({
          ...p,
          price: Number(p.price),
          categoryName: p.category.name,
        })),
        services: user.services.map((s) => ({
          ...s,
          startingPrice: Number(s.startingPrice),
          ratingAverage: Number(s.ratingAverage),
          categoryName: s.category.name,
        })),
        orders: user.orders.map((o) => ({ ...o, total: Number(o.total) })),
        customerBookings: user.customerBookings.map((b) => ({
          ...b,
          quotedPrice: Number(b.quotedPrice),
        })),
        providerBookings: user.providerBookings.map((b) => ({
          ...b,
          quotedPrice: Number(b.quotedPrice),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminUserProfileHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const actor = req.adminAuth!;
    const meta = extractRequestAuditMeta(req);
    const userId = String(req.params.userId ?? '').trim();
    const body = req.body as z.infer<typeof updateAdminUserProfileSchema>;

    const existing = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        province: true,
        city: true,
        area: true,
        adminRoleAssignments: {
          where: { isActive: true, revokedAt: null },
          include: { role: { select: { code: true } } },
        },
      },
    });

    if (!existing) {
      throw new AppError(404, 'User not found.');
    }

    const targetIsSuperAdmin = existing.adminRoleAssignments.some(
      (a) => a.role.code === 'SUPER_ADMIN'
    );
    if (targetIsSuperAdmin && !actor.roles.includes('SUPER_ADMIN')) {
      throw new AppError(403, 'Only a SUPER_ADMIN can edit a SUPER_ADMIN profile.');
    }

    if (body.phone && body.phone !== existing.phone) {
      const duplicate = await prisma.user.findFirst({
        where: { phone: body.phone, id: { not: userId } },
        select: { id: true },
      });
      if (duplicate) {
        throw new AppError(409, 'Another account already uses this phone number.');
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextUser = await tx.user.update({
        where: { id: userId },
        data: {
          ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
          ...(body.phone !== undefined ? { phone: body.phone } : {}),
          ...(body.province !== undefined ? { province: body.province } : {}),
          ...(body.city !== undefined ? { city: body.city } : {}),
          ...(body.area !== undefined ? { area: body.area } : {}),
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          province: true,
          city: true,
          area: true,
          accountStatus: true,
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: actor.userId,
        actorRoleCode: actor.activeRole,
        action: 'ADMIN_USER_PROFILE_UPDATED',
        targetType: 'User',
        targetId: userId,
        reason: body.reason ?? 'Administrative profile update',
        previousState: {
          fullName: existing.fullName,
          phone: existing.phone,
          province: existing.province,
          city: existing.city,
          area: existing.area,
        },
        newState: {
          fullName: nextUser.fullName,
          phone: nextUser.phone,
          province: nextUser.province,
          city: nextUser.city,
          area: nextUser.area,
        },
        meta,
      });

      return nextUser;
    });

    sendSuccess(res, 200, 'User profile updated.', { user: updated });
  } catch (err) {
    next(err);
  }
}

export async function updateMarketplaceUserStatusHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const actor = req.adminAuth!;
    const meta = extractRequestAuditMeta(req);
    const userId = String(req.params.userId ?? '').trim();
    const body = req.body as z.infer<typeof updateMarketplaceUserStatusSchema>;

    if (userId === actor.userId && body.accountStatus !== AccountStatus.ACTIVE) {
      throw new AppError(400, 'You cannot suspend or deactivate your own administrator account.');
    }

    const target = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        adminRoleAssignments: {
          where: { isActive: true, revokedAt: null },
          include: { role: { select: { code: true } } },
        },
      },
    });

    if (!target) {
      throw new AppError(404, 'User not found.');
    }

    const targetAdminRoles = target.adminRoleAssignments.map((a) => a.role.code);
    if (targetAdminRoles.length > 0 && !actor.roles.includes('SUPER_ADMIN')) {
      throw new AppError(403, 'Only SUPER_ADMIN can change the status of an administrator account.');
    }

    if (
      targetAdminRoles.includes('SUPER_ADMIN') &&
      body.accountStatus !== AccountStatus.ACTIVE
    ) {
      const otherActiveSuperAdmins = await prisma.userAdminRole.count({
        where: {
          isActive: true,
          revokedAt: null,
          userId: { not: userId },
          role: { code: 'SUPER_ADMIN' },
          user: { accountStatus: AccountStatus.ACTIVE },
        },
      });
      if (otherActiveSuperAdmins === 0) {
        throw new AppError(400, 'Cannot suspend or deactivate the last active SUPER_ADMIN.');
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextUser = await tx.user.update({
        where: { id: userId },
        data: { accountStatus: body.accountStatus },
        select: {
          id: true,
          fullName: true,
          email: true,
          accountStatus: true,
        },
      });

      if (body.accountStatus !== AccountStatus.ACTIVE) {
        await tx.adminSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await recordAdminAuditLog(tx, {
        actorUserId: actor.userId,
        actorRoleCode: actor.activeRole,
        action: 'USER_ACCOUNT_STATUS_CHANGED',
        targetType: 'User',
        targetId: userId,
        reason: body.reason,
        previousState: { accountStatus: target.accountStatus },
        newState: { accountStatus: nextUser.accountStatus },
        meta,
      });

      return nextUser;
    });

    sendSuccess(res, 200, `Account status updated to ${updated.accountStatus}.`, {
      user: updated,
    });
  } catch (err) {
    next(err);
  }
}

export async function listAdminProvidersHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const verifiedFilter = typeof req.query.verified === 'string' ? req.query.verified.trim() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const where: Prisma.UserWhereInput = {
      OR: [
        { capabilities: { some: { capability: CapabilityType.OFFER_SERVICES, isEnabled: true } } },
        { services: { some: {} } },
      ],
    };

    if (search) {
      where.AND = [
        {
          OR: [
            { fullName: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
            { phone: { contains: search, mode: 'insensitive' } },
            { city: { contains: search, mode: 'insensitive' } },
            { area: { contains: search, mode: 'insensitive' } },
          ],
        },
      ];
    }

    if (verifiedFilter === 'true') where.providerVerified = true;
    if (verifiedFilter === 'false') where.providerVerified = false;
    if (statusFilter && Object.values(AccountStatus).includes(statusFilter as AccountStatus)) {
      where.accountStatus = statusFilter as AccountStatus;
    }

    const providers = await prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 150,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        province: true,
        city: true,
        area: true,
        accountStatus: true,
        providerVerified: true,
        sellerVerified: true,
        createdAt: true,
        lastLoginAt: true,
        services: {
          select: {
            id: true,
            title: true,
            serviceGroup: true,
            experienceYears: true,
            ratingAverage: true,
            reviewCount: true,
            status: true,
            moderationStatus: true,
            city: true,
            primaryArea: true,
            serviceAreas: { select: { city: true, areaName: true } },
          },
        },
        _count: {
          select: {
            services: true,
            providerBookings: true,
            reportsAgainst: true,
          },
        },
      },
    });

    const formatted = providers.map((p) => {
      const maxExperienceYears = p.services.reduce(
        (max, s) => Math.max(max, s.experienceYears),
        0
      );
      const totalReviews = p.services.reduce((sum, s) => sum + s.reviewCount, 0);
      const weightedRating =
        totalReviews > 0
          ? p.services.reduce((sum, s) => sum + Number(s.ratingAverage) * s.reviewCount, 0) /
            totalReviews
          : p.services.length > 0
          ? p.services.reduce((sum, s) => sum + Number(s.ratingAverage), 0) / p.services.length
          : 0;
      const serviceAreasSet = new Set<string>();
      p.services.forEach((s) => {
        serviceAreasSet.add(`${s.primaryArea}, ${s.city}`);
        s.serviceAreas.forEach((sa) => serviceAreasSet.add(`${sa.areaName}, ${sa.city}`));
      });

      return {
        id: p.id,
        fullName: p.fullName,
        email: p.email,
        phone: p.phone,
        province: p.province,
        city: p.city,
        area: p.area,
        accountStatus: p.accountStatus,
        providerVerified: p.providerVerified,
        createdAt: p.createdAt,
        lastLoginAt: p.lastLoginAt,
        maxExperienceYears,
        averageRating: Number(weightedRating.toFixed(2)),
        totalReviews,
        serviceAreas: Array.from(serviceAreasSet).slice(0, 6),
        serviceGroups: Array.from(new Set(p.services.map((s) => s.serviceGroup))),
        servicesCount: p._count.services,
        bookingsCount: p._count.providerBookings,
        complaintsCount: p._count.reportsAgainst,
        servicesPreview: p.services.slice(0, 5).map((s) => ({
          id: s.id,
          title: s.title,
          status: s.status,
          moderationStatus: s.moderationStatus,
          experienceYears: s.experienceYears,
        })),
      };
    });

    sendSuccess(res, 200, 'Service providers loaded.', {
      providers: formatted,
      total: formatted.length,
    });
  } catch (err) {
    next(err);
  }
}

// =============================================================================
// 4. PRODUCT & SERVICE EDIT + SAFE CATEGORY DELETE
// =============================================================================

export const updateAdminProductDetailsSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(10).max(5000).optional(),
  price: z.number().positive().max(1_000_000_000).optional(),
  originalPrice: z.number().positive().max(1_000_000_000).nullable().optional(),
  stock: z.number().int().min(0).max(100000).optional(),
  condition: z.nativeEnum(ProductCondition).optional(),
  badge: z.nativeEnum(ProductBadge).nullable().optional(),
  province: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  area: z.string().trim().min(2).max(120).optional(),
  deliveryEstimate: z.string().trim().min(2).max(120).optional(),
  reason: z.string().trim().min(3).max(300).optional(),
});

export async function updateAdminProductDetailsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const actor = req.adminAuth!;
    const meta = extractRequestAuditMeta(req);
    const productId = String(req.params.id ?? '').trim();
    const body = req.body as z.infer<typeof updateAdminProductDetailsSchema>;

    const existing = await prisma.product.findUnique({ where: { id: productId } });
    if (!existing) {
      throw new AppError(404, 'Product listing not found.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextProd = await tx.product.update({
        where: { id: productId },
        data: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.price !== undefined ? { price: body.price } : {}),
          ...(body.originalPrice !== undefined ? { originalPrice: body.originalPrice } : {}),
          ...(body.stock !== undefined ? { stock: body.stock } : {}),
          ...(body.condition !== undefined ? { condition: body.condition } : {}),
          ...(body.badge !== undefined ? { badge: body.badge } : {}),
          ...(body.province !== undefined ? { province: body.province } : {}),
          ...(body.city !== undefined ? { city: body.city } : {}),
          ...(body.area !== undefined ? { area: body.area } : {}),
          ...(body.deliveryEstimate !== undefined
            ? { deliveryEstimate: body.deliveryEstimate }
            : {}),
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: actor.userId,
        actorRoleCode: actor.activeRole,
        action: 'ADMIN_PRODUCT_EDITED',
        targetType: 'Product',
        targetId: productId,
        reason: body.reason ?? 'Permitted product fields edited by admin',
        previousState: {
          title: existing.title,
          price: Number(existing.price),
          stock: existing.stock,
          badge: existing.badge,
        },
        newState: {
          title: nextProd.title,
          price: Number(nextProd.price),
          stock: nextProd.stock,
          badge: nextProd.badge,
        },
        meta,
      });

      return nextProd;
    });

    sendSuccess(res, 200, 'Product details updated.', {
      product: { ...updated, price: Number(updated.price) },
    });
  } catch (err) {
    next(err);
  }
}

export const updateAdminServiceDetailsSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(10).max(5000).optional(),
  startingPrice: z.number().positive().max(1_000_000_000).optional(),
  availability: z.nativeEnum(ServiceAvailability).optional(),
  workingHours: z.string().trim().min(2).max(120).optional(),
  experienceYears: z.number().int().min(0).max(60).optional(),
  responseTime: z.string().trim().min(2).max(80).optional(),
  province: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  primaryArea: z.string().trim().min(2).max(120).optional(),
  reason: z.string().trim().min(3).max(300).optional(),
});

export async function updateAdminServiceDetailsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const actor = req.adminAuth!;
    const meta = extractRequestAuditMeta(req);
    const serviceId = String(req.params.id ?? '').trim();
    const body = req.body as z.infer<typeof updateAdminServiceDetailsSchema>;

    const existing = await prisma.service.findUnique({ where: { id: serviceId } });
    if (!existing) {
      throw new AppError(404, 'Service listing not found.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextSvc = await tx.service.update({
        where: { id: serviceId },
        data: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.startingPrice !== undefined ? { startingPrice: body.startingPrice } : {}),
          ...(body.availability !== undefined ? { availability: body.availability } : {}),
          ...(body.workingHours !== undefined ? { workingHours: body.workingHours } : {}),
          ...(body.experienceYears !== undefined ? { experienceYears: body.experienceYears } : {}),
          ...(body.responseTime !== undefined ? { responseTime: body.responseTime } : {}),
          ...(body.province !== undefined ? { province: body.province } : {}),
          ...(body.city !== undefined ? { city: body.city } : {}),
          ...(body.primaryArea !== undefined ? { primaryArea: body.primaryArea } : {}),
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: actor.userId,
        actorRoleCode: actor.activeRole,
        action: 'ADMIN_SERVICE_EDITED',
        targetType: 'Service',
        targetId: serviceId,
        reason: body.reason ?? 'Permitted service fields edited by admin',
        previousState: {
          title: existing.title,
          startingPrice: Number(existing.startingPrice),
          availability: existing.availability,
        },
        newState: {
          title: nextSvc.title,
          startingPrice: Number(nextSvc.startingPrice),
          availability: nextSvc.availability,
        },
        meta,
      });

      return nextSvc;
    });

    sendSuccess(res, 200, 'Service details updated.', {
      service: { ...updated, startingPrice: Number(updated.startingPrice) },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminCategoryHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const actor = req.adminAuth!;
    const meta = extractRequestAuditMeta(req);
    const categoryId = String(req.params.id ?? '').trim();

    const existing = await prisma.category.findUnique({
      where: { id: categoryId },
      include: {
        _count: { select: { products: true, services: true, children: true } },
      },
    });

    if (!existing) {
      throw new AppError(404, 'Category not found.');
    }

    if (existing._count.products > 0 || existing._count.services > 0) {
      throw new AppError(
        409,
        `Cannot delete "${existing.name}" because it is linked to ${existing._count.products} product(s) and ${existing._count.services} service(s). Deactivate it instead or reassign listings first.`
      );
    }

    if (existing._count.children > 0) {
      throw new AppError(
        409,
        `Cannot delete "${existing.name}" because it has ${existing._count.children} child sub-categories.`
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.category.delete({ where: { id: categoryId } });

      await recordAdminAuditLog(tx, {
        actorUserId: actor.userId,
        actorRoleCode: actor.activeRole,
        action: 'CATEGORY_DELETED',
        targetType: 'Category',
        targetId: categoryId,
        reason: `Safe delete of unused category "${existing.name}"`,
        previousState: {
          name: existing.name,
          slug: existing.slug,
          type: existing.type,
          groupName: existing.groupName,
        },
        newState: { deleted: true },
        meta,
      });
    });

    sendSuccess(res, 200, `Category "${existing.name}" permanently deleted.`, {
      deletedId: categoryId,
    });
  } catch (err) {
    next(err);
  }
}

// =============================================================================
// 5. ORDER MANAGEMENT (REAL POSTGRESQL ORDERS)
// =============================================================================

export const updateAdminOrderStatusSchema = z.object({
  status: z.nativeEnum(OrderStatus),
  adminNote: z.string().trim().min(3).max(400),
});

export async function listAdminOrdersHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';

    const where: Prisma.OrderWhereInput = {};
    if (search) {
      where.OR = [
        { orderNumber: { contains: search, mode: 'insensitive' } },
        { recipientName: { contains: search, mode: 'insensitive' } },
        { recipientPhone: { contains: search, mode: 'insensitive' } },
        { shippingCity: { contains: search, mode: 'insensitive' } },
        { buyer: { fullName: { contains: search, mode: 'insensitive' } } },
        { buyer: { email: { contains: search, mode: 'insensitive' } } },
      ];
    }
    if (status && Object.values(OrderStatus).includes(status as OrderStatus)) {
      where.status = status as OrderStatus;
    }
    if (dateFrom || dateTo) {
      where.createdAt = {
        ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
        ...(dateTo ? { lte: new Date(`${dateTo}T23:59:59.999Z`) } : {}),
      };
    }

    const orders = await prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 150,
      include: {
        buyer: {
          select: { id: true, fullName: true, email: true, phone: true, city: true },
        },
        items: {
          include: {
            seller: { select: { id: true, fullName: true, email: true, phone: true } },
            product: { select: { id: true, title: true, slug: true } },
          },
        },
      },
    });

    sendSuccess(res, 200, 'Platform orders loaded.', {
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        paymentMethod: o.paymentMethod,
        paymentReference: o.paymentReference,
        currency: o.currency,
        subtotal: Number(o.subtotal),
        deliveryFee: Number(o.deliveryFee),
        total: Number(o.total),
        recipientName: o.recipientName,
        recipientPhone: o.recipientPhone,
        shippingProvince: o.shippingProvince,
        shippingCity: o.shippingCity,
        shippingAddress: o.shippingAddress,
        notes: o.notes,
        deliveredAt: o.deliveredAt,
        cancelledAt: o.cancelledAt,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
        buyer: o.buyer,
        items: o.items.map((it) => ({
          id: it.id,
          productId: it.productId,
          productTitleSnapshot: it.productTitleSnapshot,
          quantity: it.quantity,
          unitPrice: Number(it.unitPrice),
          lineTotal: Number(it.lineTotal),
          seller: it.seller,
        })),
      })),
      total: orders.length,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminOrderStatusHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const actor = req.adminAuth!;
    const meta = extractRequestAuditMeta(req);
    const orderId = String(req.params.id ?? '').trim();
    const body = req.body as z.infer<typeof updateAdminOrderStatusSchema>;

    const existing = await prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        buyerId: true,
        status: true,
        notes: true,
      },
    });

    if (!existing) {
      throw new AppError(404, 'Order not found.');
    }

    if (
      existing.status === OrderStatus.DELIVERED &&
      body.status === OrderStatus.CONFIRMED_PREPARING_DISPATCH
    ) {
      throw new AppError(400, 'Cannot revert a delivered order back to preparing dispatch.');
    }

    const now = new Date();
    const combinedNote = existing.notes
      ? `${existing.notes}\n[Admin ${actor.activeRole}]: ${body.adminNote}`
      : `[Admin ${actor.activeRole}]: ${body.adminNote}`;

    const updated = await prisma.$transaction(async (tx) => {
      const nextOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          status: body.status,
          notes: combinedNote,
          ...(body.status === OrderStatus.DELIVERED ? { deliveredAt: now } : {}),
          ...(body.status === OrderStatus.CANCELLED ? { cancelledAt: now } : {}),
        },
      });

      await tx.notification.create({
        data: {
          userId: existing.buyerId,
          type: NotificationType.ORDER_UPDATE,
          title: `Order ${existing.orderNumber} updated`,
          message: `Your order status is now ${body.status.replace(/_/g, ' ')}. Note: ${body.adminNote}`,
          linkTo: '/dashboard/customer',
          metadata: { orderId, status: body.status },
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: actor.userId,
        actorRoleCode: actor.activeRole,
        action: 'ADMIN_ORDER_STATUS_UPDATED',
        targetType: 'Order',
        targetId: orderId,
        reason: body.adminNote,
        previousState: { status: existing.status },
        newState: { status: nextOrder.status },
        meta,
      });

      return nextOrder;
    });

    sendSuccess(res, 200, `Order ${existing.orderNumber} updated to ${updated.status}.`, {
      order: {
        ...updated,
        subtotal: Number(updated.subtotal),
        deliveryFee: Number(updated.deliveryFee),
        total: Number(updated.total),
      },
    });
  } catch (err) {
    next(err);
  }
}

// =============================================================================
// 6. SERVICE BOOKING MANAGEMENT (REAL POSTGRESQL BOOKINGS)
// =============================================================================

export const updateAdminBookingStatusSchema = z.object({
  status: z.nativeEnum(BookingStatus),
  adminNote: z.string().trim().min(3).max(400),
});

export async function listAdminBookingsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';

    const where: Prisma.ServiceBookingWhereInput = {};
    if (search) {
      where.OR = [
        { bookingNumber: { contains: search, mode: 'insensitive' } },
        { serviceTitleSnapshot: { contains: search, mode: 'insensitive' } },
        { customerNameSnapshot: { contains: search, mode: 'insensitive' } },
        { providerNameSnapshot: { contains: search, mode: 'insensitive' } },
        { city: { contains: search, mode: 'insensitive' } },
        { neighborhood: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (status && Object.values(BookingStatus).includes(status as BookingStatus)) {
      where.status = status as BookingStatus;
    }
    if (dateFrom || dateTo) {
      where.scheduledDate = {
        ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
        ...(dateTo ? { lte: new Date(`${dateTo}T23:59:59.999Z`) } : {}),
      };
    }

    const bookings = await prisma.serviceBooking.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 150,
      include: {
        customer: { select: { id: true, fullName: true, email: true, phone: true } },
        provider: { select: { id: true, fullName: true, email: true, phone: true } },
        service: { select: { id: true, title: true, slug: true } },
      },
    });

    sendSuccess(res, 200, 'Service bookings loaded.', {
      bookings: bookings.map((b) => ({
        id: b.id,
        bookingNumber: b.bookingNumber,
        serviceId: b.serviceId,
        serviceTitleSnapshot: b.serviceTitleSnapshot,
        providerNameSnapshot: b.providerNameSnapshot,
        customerNameSnapshot: b.customerNameSnapshot,
        customerPhoneSnapshot: b.customerPhoneSnapshot,
        city: b.city,
        neighborhood: b.neighborhood,
        serviceAddress: b.serviceAddress,
        scheduledDate: b.scheduledDate,
        timeSlot: b.timeSlot,
        notes: b.notes,
        quotedPrice: Number(b.quotedPrice),
        currency: b.currency,
        status: b.status,
        providerResponseNote: b.providerResponseNote,
        cancelledByCustomer: b.cancelledByCustomer,
        completedAt: b.completedAt,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
        customer: b.customer,
        provider: b.provider,
      })),
      total: bookings.length,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminBookingStatusHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const actor = req.adminAuth!;
    const meta = extractRequestAuditMeta(req);
    const bookingId = String(req.params.id ?? '').trim();
    const body = req.body as z.infer<typeof updateAdminBookingStatusSchema>;

    const existing = await prisma.serviceBooking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        bookingNumber: true,
        customerId: true,
        providerId: true,
        serviceTitleSnapshot: true,
        status: true,
        providerResponseNote: true,
      },
    });

    if (!existing) {
      throw new AppError(404, 'Service booking not found.');
    }

    const combinedNote = existing.providerResponseNote
      ? `${existing.providerResponseNote}\n[Admin ${actor.activeRole}]: ${body.adminNote}`
      : `[Admin ${actor.activeRole}]: ${body.adminNote}`;

    const notifType =
      body.status === BookingStatus.ACCEPTED
        ? NotificationType.BOOKING_ACCEPTED
        : body.status === BookingStatus.REJECTED
        ? NotificationType.BOOKING_REJECTED
        : body.status === BookingStatus.COMPLETED
        ? NotificationType.BOOKING_COMPLETED
        : NotificationType.SERVICE_REQUEST;

    const updated = await prisma.$transaction(async (tx) => {
      const nextBooking = await tx.serviceBooking.update({
        where: { id: bookingId },
        data: {
          status: body.status,
          providerResponseNote: combinedNote,
          ...(body.status === BookingStatus.COMPLETED ? { completedAt: new Date() } : {}),
        },
      });

      await tx.notification.createMany({
        data: [
          {
            userId: existing.customerId,
            type: notifType,
            title: `Booking ${existing.bookingNumber} updated`,
            message: `Admin updated booking "${existing.serviceTitleSnapshot}" to ${body.status}. Note: ${body.adminNote}`,
            linkTo: '/dashboard/bookings',
            metadata: { bookingId, status: body.status },
          },
          {
            userId: existing.providerId,
            type: notifType,
            title: `Booking ${existing.bookingNumber} updated`,
            message: `Admin updated booking "${existing.serviceTitleSnapshot}" to ${body.status}. Note: ${body.adminNote}`,
            linkTo: '/dashboard/bookings',
            metadata: { bookingId, status: body.status },
          },
        ],
      });

      await recordAdminAuditLog(tx, {
        actorUserId: actor.userId,
        actorRoleCode: actor.activeRole,
        action: 'ADMIN_BOOKING_STATUS_UPDATED',
        targetType: 'ServiceBooking',
        targetId: bookingId,
        reason: body.adminNote,
        previousState: { status: existing.status },
        newState: { status: nextBooking.status },
        meta,
      });

      return nextBooking;
    });

    sendSuccess(res, 200, `Booking ${existing.bookingNumber} updated to ${updated.status}.`, {
      booking: { ...updated, quotedPrice: Number(updated.quotedPrice) },
    });
  } catch (err) {
    next(err);
  }
}

// =============================================================================
// 7. ADMIN STAFF SESSION & LOGIN HISTORY
// =============================================================================

export async function listAdminAccountSessionsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const userId = String(req.params.userId ?? '').trim();

    const [sessions, recentActions] = await Promise.all([
      prisma.adminSession.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          activeRoleCode: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
          lastUsedAt: true,
          expiresAt: true,
          revokedAt: true,
        },
      }),
      prisma.adminAuditLog.findMany({
        where: { actorUserId: userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          action: true,
          targetType: true,
          targetId: true,
          reason: true,
          createdAt: true,
        },
      }),
    ]);

    sendSuccess(res, 200, 'Administrator session and activity history loaded.', {
      sessions,
      recentActions,
    });
  } catch (err) {
    next(err);
  }
}

// =============================================================================
// 8. PLATFORM ANNOUNCEMENTS & IN-APP NOTIFICATIONS
// =============================================================================

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(140),
  message: z.string().trim().min(5).max(1000),
  audience: z.enum(['ALL', 'BUYERS', 'SELLERS', 'PROVIDERS', 'SPECIFIC_USER']),
  targetUserId: z.string().trim().min(5).optional(),
  category: z.enum(['GENERAL', 'POLICY', 'MAINTENANCE', 'SAFETY', 'UPDATE']).default('GENERAL'),
  linkTo: z.string().trim().max(200).optional(),
});

export async function listPlatformAnnouncementsHandler(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();

    const announcements = await prisma.platformAnnouncement.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        createdBy: {
          select: { id: true, fullName: true, email: true },
        },
      },
    });

    sendSuccess(res, 200, 'Platform announcements loaded.', { announcements });
  } catch (err) {
    next(err);
  }
}

export async function createPlatformAnnouncementHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const actor = req.adminAuth!;
    const meta = extractRequestAuditMeta(req);
    const body = req.body as z.infer<typeof createAnnouncementSchema>;

    if (body.audience === 'SPECIFIC_USER' && !body.targetUserId) {
      throw new AppError(400, 'targetUserId is required when audience is SPECIFIC_USER.');
    }

    let recipients: Array<{ id: string }> = [];

    if (body.audience === 'SPECIFIC_USER') {
      const targetUser = await prisma.user.findUnique({
        where: { id: body.targetUserId },
        select: { id: true },
      });
      if (!targetUser) {
        throw new AppError(404, 'Target user not found.');
      }
      recipients = [targetUser];
    } else if (body.audience === 'BUYERS') {
      recipients = await prisma.user.findMany({
        where: {
          accountStatus: AccountStatus.ACTIVE,
          capabilities: { some: { capability: CapabilityType.BUY, isEnabled: true } },
        },
        select: { id: true },
      });
    } else if (body.audience === 'SELLERS') {
      recipients = await prisma.user.findMany({
        where: {
          accountStatus: AccountStatus.ACTIVE,
          OR: [
            { capabilities: { some: { capability: CapabilityType.SELL, isEnabled: true } } },
            { products: { some: {} } },
          ],
        },
        select: { id: true },
      });
    } else if (body.audience === 'PROVIDERS') {
      recipients = await prisma.user.findMany({
        where: {
          accountStatus: AccountStatus.ACTIVE,
          OR: [
            {
              capabilities: {
                some: { capability: CapabilityType.OFFER_SERVICES, isEnabled: true },
              },
            },
            { services: { some: {} } },
          ],
        },
        select: { id: true },
      });
    } else {
      recipients = await prisma.user.findMany({
        where: { accountStatus: AccountStatus.ACTIVE },
        select: { id: true },
      });
    }

    const safeLink =
      body.linkTo && body.linkTo.startsWith('/') ? body.linkTo : '/dashboard/notifications';

    const announcement = await prisma.$transaction(async (tx) => {
      if (recipients.length > 0) {
        await tx.notification.createMany({
          data: recipients.map((r) => ({
            userId: r.id,
            type: NotificationType.SYSTEM,
            title: body.title,
            message: body.message,
            linkTo: safeLink,
            metadata: {
              category: body.category,
              audience: body.audience,
              sentByAdmin: true,
            },
          })),
        });
      }

      const created = await tx.platformAnnouncement.create({
        data: {
          title: body.title,
          message: body.message,
          audience: body.audience,
          targetUserId: body.targetUserId ?? null,
          category: body.category,
          deliveredCount: recipients.length,
          createdById: actor.userId,
        },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      await recordAdminAuditLog(tx, {
        actorUserId: actor.userId,
        actorRoleCode: actor.activeRole,
        action: 'PLATFORM_ANNOUNCEMENT_SENT',
        targetType: 'PlatformAnnouncement',
        targetId: created.id,
        reason: `Broadcast in-app announcement to ${body.audience} (${recipients.length} users)`,
        newState: {
          title: created.title,
          audience: created.audience,
          deliveredCount: created.deliveredCount,
        },
        meta,
      });

      return created;
    });

    sendSuccess(
      res,
      201,
      `In-app announcement created and delivered to ${recipients.length} active user(s).`,
      { announcement }
    );
  } catch (err) {
    next(err);
  }
}

// =============================================================================
// 9. PLATFORM SETTINGS (PERSISTED IN POSTGRESQL, SUPER_ADMIN WRITE ONLY)
// =============================================================================

export interface PlatformSettingsPayload {
  websiteName: string;
  tagline: string;
  logoUrl: string;
  supportEmail: string;
  contactPhone: string;
  productModerationRequired: boolean;
  serviceModerationRequired: boolean;
  userRegistrationEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  inAppNotificationsEnabled: boolean;
  marketplacePolicySummary: string;
}

const DEFAULT_PLATFORM_SETTINGS: PlatformSettingsPayload = {
  websiteName: 'LocalMarket Pakistan',
  tagline: 'Buy & Sell Products and Hire Verified Local Services',
  logoUrl: '',
  supportEmail: 'support@localmarket.pk',
  contactPhone: '+92 300 0000000',
  productModerationRequired: false,
  serviceModerationRequired: false,
  userRegistrationEnabled: true,
  maintenanceMode: false,
  maintenanceMessage:
    'LocalMarket is undergoing scheduled maintenance. Please check back shortly.',
  inAppNotificationsEnabled: true,
  marketplacePolicySummary:
    'All marketplace listings must follow Pakistan local commerce laws, honest pricing in PKR, and verified contact standards.',
};

export const updatePlatformSettingsSchema = z.object({
  websiteName: z.string().trim().min(2).max(100),
  tagline: z.string().trim().min(2).max(200),
  logoUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) => val === '' || val.startsWith('https://') || val.startsWith('/'),
      'Logo URL must be empty, a relative path (/...), or an https:// URL.'
    ),
  supportEmail: z.string().trim().email().max(160),
  contactPhone: z.string().trim().min(6).max(30),
  productModerationRequired: z.boolean(),
  serviceModerationRequired: z.boolean(),
  userRegistrationEnabled: z.boolean(),
  maintenanceMode: z.boolean(),
  maintenanceMessage: z.string().trim().min(5).max(500),
  inAppNotificationsEnabled: z.boolean(),
  marketplacePolicySummary: z.string().trim().min(10).max(2000),
});

export async function getPlatformSettingsHandler(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();

    const rows = await prisma.platformSetting.findMany({
      orderBy: { key: 'asc' },
      include: {
        updatedBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    const merged: PlatformSettingsPayload = { ...DEFAULT_PLATFORM_SETTINGS };
    let lastUpdatedAt: Date | null = null;
    let lastUpdatedBy: { id: string; fullName: string; email: string } | null = null;

    for (const row of rows) {
      if (row.key in merged) {
        (merged as unknown as Record<string, unknown>)[row.key] = row.value;
      }
      if (!lastUpdatedAt || row.updatedAt > lastUpdatedAt) {
        lastUpdatedAt = row.updatedAt;
        lastUpdatedBy = row.updatedBy;
      }
    }

    sendSuccess(res, 200, 'Platform settings loaded from PostgreSQL.', {
      settings: merged,
      lastUpdatedAt,
      lastUpdatedBy,
    });
  } catch (err) {
    next(err);
  }
}

export async function updatePlatformSettingsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const actor = req.adminAuth!;
    const meta = extractRequestAuditMeta(req);
    const body = req.body as z.infer<typeof updatePlatformSettingsSchema>;

    const existingRows = await prisma.platformSetting.findMany();
    const previousMap: Record<string, unknown> = {};
    for (const row of existingRows) {
      previousMap[row.key] = row.value;
    }

    const categoryByKey: Record<keyof PlatformSettingsPayload, string> = {
      websiteName: 'BRAND',
      tagline: 'BRAND',
      logoUrl: 'BRAND',
      supportEmail: 'CONTACT',
      contactPhone: 'CONTACT',
      productModerationRequired: 'MODERATION',
      serviceModerationRequired: 'MODERATION',
      userRegistrationEnabled: 'ACCESS',
      maintenanceMode: 'SYSTEM',
      maintenanceMessage: 'SYSTEM',
      inAppNotificationsEnabled: 'NOTIFICATIONS',
      marketplacePolicySummary: 'POLICIES',
    };

    await prisma.$transaction(async (tx) => {
      for (const key of Object.keys(body) as Array<keyof PlatformSettingsPayload>) {
        await tx.platformSetting.upsert({
          where: { key },
          create: {
            key,
            value: body[key] as Prisma.InputJsonValue,
            category: categoryByKey[key],
            updatedById: actor.userId,
          },
          update: {
            value: body[key] as Prisma.InputJsonValue,
            category: categoryByKey[key],
            updatedById: actor.userId,
          },
        });
      }

      await recordAdminAuditLog(tx, {
        actorUserId: actor.userId,
        actorRoleCode: actor.activeRole,
        action: 'PLATFORM_SETTINGS_UPDATED',
        targetType: 'PlatformSetting',
        targetId: 'global',
        reason: 'Super Admin updated platform configuration',
        previousState: previousMap as Prisma.InputJsonValue,
        newState: body as unknown as Prisma.InputJsonValue,
        meta,
      });
    });

    sendSuccess(res, 200, 'Platform settings saved to PostgreSQL.', {
      settings: body,
    });
  } catch (err) {
    next(err);
  }
}
