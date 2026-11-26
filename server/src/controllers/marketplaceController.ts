import crypto from 'node:crypto';
import type {
  CategoryType,
  Prisma,
  ProductBadge,
  ProductCondition,
  ProductStatus,
  ServiceAvailability,
  ServiceStatus,
} from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { getPrismaClient } from '../config/prisma.ts';
import type { AuthenticatedRequest } from '../types/api.ts';
import { AppError, sendSuccess } from '../utils/apiResponse.ts';

function requireDb() {
  const prisma = getPrismaClient();
  if (!prisma) {
    throw new AppError(503, 'PostgreSQL database is not connected.');
  }
  return prisma;
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'listing'
  );
}

function uniqueSlug(title: string): string {
  const suffix = crypto.randomBytes(4).toString('hex');
  return `${slugify(title)}-${suffix}`;
}

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;
const SAFE_HTTP_URL_RE = /^https?:\/\/[^\s<>"']+$/i;
const SAFE_LOCAL_ASSET_RE = /^\/src\/assets\/[A-Za-z0-9/_\-.]+$/;

function isSafeImageUrl(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 4_000_000) return false;
  return (
    SAFE_IMAGE_DATA_URL_RE.test(trimmed) ||
    SAFE_HTTP_URL_RE.test(trimmed) ||
    SAFE_LOCAL_ASSET_RE.test(trimmed)
  );
}

const imageUrlSchema = z
  .string()
  .trim()
  .refine(isSafeImageUrl, 'Invalid image format. Upload PNG, JPG, WebP, or GIF images.');

function normalizeProductCondition(val?: string): ProductCondition {
  return val && val.trim().toUpperCase() === 'USED' ? 'USED' : 'NEW';
}

function mapConditionToUi(cond: ProductCondition): 'New' | 'Used' {
  return cond === 'USED' ? 'Used' : 'New';
}

function normalizeProductStatus(val?: string): ProductStatus {
  const upper = (val || 'ACTIVE').trim().toUpperCase();
  if (upper === 'PAUSED') return 'PAUSED';
  if (upper === 'SOLD') return 'SOLD';
  if (upper === 'REMOVED') return 'REMOVED';
  return 'ACTIVE';
}

function mapProductStatusToUi(status: ProductStatus): 'Active' | 'Paused' | 'Sold' {
  if (status === 'PAUSED') return 'Paused';
  if (status === 'SOLD') return 'Sold';
  return 'Active';
}

function mapBadgeToUi(badge: ProductBadge | null): 'Hot' | 'Best Deal' | '20% OFF' | 'New' | undefined {
  if (badge === 'HOT') return 'Hot';
  if (badge === 'BEST_DEAL') return 'Best Deal';
  if (badge === 'DISCOUNT_20') return '20% OFF';
  if (badge === 'NEW') return 'New';
  return undefined;
}

function normalizeServiceAvailability(val?: string): ServiceAvailability {
  const normalized = (val || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (normalized === 'SAME_DAY_VISIT') return 'SAME_DAY_VISIT';
  if (normalized === 'WEEKEND_AVAILABLE') return 'WEEKEND_AVAILABLE';
  return 'AVAILABLE_TODAY';
}

function mapAvailabilityToUi(
  avail: ServiceAvailability
): 'Available Today' | 'Same-Day Visit' | 'Weekend Available' {
  if (avail === 'SAME_DAY_VISIT') return 'Same-Day Visit';
  if (avail === 'WEEKEND_AVAILABLE') return 'Weekend Available';
  return 'Available Today';
}

function normalizeServiceStatus(val?: string): ServiceStatus {
  const upper = (val || 'ACTIVE').trim().toUpperCase();
  if (upper === 'PAUSED') return 'PAUSED';
  if (upper === 'REMOVED') return 'REMOVED';
  return 'ACTIVE';
}

function mapServiceStatusToUi(status: ServiceStatus): 'Active' | 'Paused' {
  return status === 'PAUSED' ? 'Paused' : 'Active';
}

function deriveServiceGroupAndKey(categoryName: string): {
  serviceGroup: string;
  categoryKey: string;
} {
  const c = categoryName.trim();
  if (c === 'Mechanic') return { serviceGroup: 'Vehicle Services', categoryKey: 'mechanic' };
  if (c === 'Electrician') return { serviceGroup: 'Home Services', categoryKey: 'electrician' };
  if (c === 'Plumber') return { serviceGroup: 'Home Services', categoryKey: 'plumber' };
  if (c === 'Carpenter') return { serviceGroup: 'Home Services', categoryKey: 'carpenter' };
  if (['Tailor', 'Embroidery', 'Barber', 'Beautician', 'Shoe Repair', 'Laundry'].includes(c)) {
    return { serviceGroup: 'Clothing & Personal', categoryKey: 'tailor' };
  }
  if (c === 'AC Technician') return { serviceGroup: 'Technical Services', categoryKey: 'ac-technician' };
  if (['Web Developer', 'Graphic Designer', 'Photographer', 'Video Editor'].includes(c)) {
    return { serviceGroup: 'Professional Services', categoryKey: 'tech-services' };
  }
  if (
    [
      'Mobile Repair',
      'Computer Repair',
      'TV Repair',
      'Refrigerator Repair',
      'Washing Machine Repair',
      'Solar Technician',
    ].includes(c)
  ) {
    return { serviceGroup: 'Technical Services', categoryKey: 'tech-services' };
  }
  return { serviceGroup: 'Home Services', categoryKey: 'home-services' };
}

async function resolveOrCreateCategory(
  tx: Prisma.TransactionClient,
  type: CategoryType,
  input: { categoryId?: string; category?: string; categoryName?: string; serviceGroup?: string }
) {
  if (input.categoryId) {
    const byId = await tx.category.findFirst({
      where: { id: input.categoryId, type },
    });
    if (byId) return byId;
  }

  const rawName = (input.category || input.categoryName || '').trim();
  const fallbackName = type === 'PRODUCT' ? 'Electronics' : 'Other Services';
  const lookupName = rawName || fallbackName;
  const lookupSlug = slugify(lookupName);

  const existing = await tx.category.findFirst({
    where: {
      type,
      OR: [
        { name: { equals: lookupName, mode: 'insensitive' } },
        { slug: { equals: lookupSlug, mode: 'insensitive' } },
      ],
    },
  });

  if (existing) return existing;

  const existingSlug = await tx.category.findUnique({ where: { slug: lookupSlug } });
  const finalSlug = existingSlug ? `${lookupSlug}-${type.toLowerCase()}` : lookupSlug;
  const meta =
    type === 'PRODUCT'
      ? { groupName: 'Product Categories', categoryKey: 'products' }
      : {
          groupName: input.serviceGroup?.trim() || deriveServiceGroupAndKey(lookupName).serviceGroup,
          categoryKey: deriveServiceGroupAndKey(lookupName).categoryKey,
        };

  return tx.category.create({
    data: {
      name: lookupName,
      slug: finalSlug,
      type,
      groupName: meta.groupName,
      categoryKey: meta.categoryKey,
      isActive: true,
    },
  });
}

function formatMemberSince(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

const productInclude = {
  owner: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      sellerVerified: true,
      createdAt: true,
    },
  },
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
    },
  },
  images: {
    orderBy: { sortOrder: 'asc' as const },
    select: {
      url: true,
      isPrimary: true,
      sortOrder: true,
    },
  },
};

type ProductWithRelations = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

function mapDbProductToDto(p: ProductWithRelations) {
  const galleryImages = p.images.map((img) => img.url).filter(Boolean);
  const primaryImage =
    p.images.find((img) => img.isPrimary)?.url || galleryImages[0] || '';

  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    category: p.category.name,
    categoryId: p.categoryId,
    condition: mapConditionToUi(p.condition),
    price: Number(p.price),
    originalPrice: p.originalPrice ? Number(p.originalPrice) : undefined,
    badge: mapBadgeToUi(p.badge),
    rating: Number(p.ratingAverage) > 0 ? Number(p.ratingAverage) : 5.0,
    reviewCount: p.reviewCount,
    province: p.province,
    city: p.city,
    area: p.area,
    latitude: p.latitude,
    longitude: p.longitude,
    mapAddress: p.mapAddress,
    sellerName: p.owner.fullName,
    sellerMemberSince: formatMemberSince(p.owner.createdAt),
    sellerVerified: p.owner.sellerVerified,
    sellerPhone: p.sellerPhoneSnapshot || p.owner.phone || '0300-0000000',
    description: p.description,
    specs: p.specs.length > 0 ? p.specs : [`Condition: ${mapConditionToUi(p.condition)}`, `${p.area}, ${p.city}`],
    image: primaryImage,
    galleryImages,
    stock: p.stock,
    deliveryEstimate: p.deliveryEstimate,
    ownerId: p.ownerId,
    status: mapProductStatusToUi(p.status),
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

const serviceInclude = {
  provider: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      providerVerified: true,
    },
  },
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
      categoryKey: true,
    },
  },
  serviceAreas: {
    orderBy: [{ isPrimary: 'desc' as const }, { areaName: 'asc' as const }],
    select: {
      areaName: true,
      isPrimary: true,
    },
  },
};

type ServiceWithRelations = Prisma.ServiceGetPayload<{ include: typeof serviceInclude }>;

function mapDbServiceToDto(s: ServiceWithRelations) {
  const derived = deriveServiceGroupAndKey(s.category.name);
  const areas =
    s.serviceAreas.length > 0
      ? s.serviceAreas.map((a) => a.areaName)
      : [s.primaryArea];
  const galleryImages =
    s.galleryImages && s.galleryImages.length > 0
      ? s.galleryImages
      : s.imageUrl
        ? [s.imageUrl]
        : [];
  const primaryImage = s.imageUrl || galleryImages[0] || '';

  return {
    id: s.id,
    slug: s.slug,
    title: s.title,
    categoryName: s.category.name,
    categoryId: s.categoryId,
    serviceGroup: s.serviceGroup || derived.serviceGroup,
    categoryKey: s.category.categoryKey || derived.categoryKey,
    startingPrice: Number(s.startingPrice),
    rating: Number(s.ratingAverage) > 0 ? Number(s.ratingAverage) : 5.0,
    reviewCount: s.reviewCount,
    province: s.province,
    city: s.city,
    area: s.primaryArea,
    serviceAreas: areas,
    workingHours: s.workingHours,
    availability: mapAvailabilityToUi(s.availability),
    providerName: s.provider.fullName,
    providerVerified: s.provider.providerVerified,
    experienceYears: s.experienceYears,
    phone: s.contactPhone || s.provider.phone || '0300-0000000',
    responseTime: s.responseTime,
    description: s.description,
    includedTasks:
      s.includedTasks.length > 0
        ? s.includedTasks
        : ['Onsite Inspection', 'Clear Estimate', 'Quality Service'],
    sampleReviews: [],
    image: primaryImage,
    galleryImages,
    latitude: s.latitude,
    longitude: s.longitude,
    mapAddress: s.mapAddress,
    ownerId: s.providerId,
    status: mapServiceStatusToUi(s.status),
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

/* ------------------------------------------------------------------ */
/* Validation Schemas                                                 */
/* ------------------------------------------------------------------ */

export const createProductSchema = z.object({
  title: z.string().trim().min(2, 'Product title is required.').max(160),
  description: z.string().trim().max(4000).optional().default(''),
  categoryId: z.string().trim().optional(),
  category: z.string().trim().max(80).optional(),
  condition: z.string().trim().optional().default('New'),
  price: z.coerce.number().finite().min(50, 'Price must be at least Rs. 50.').max(1_000_000_000),
  originalPrice: z.coerce.number().finite().positive().optional().nullable(),
  stock: z.coerce.number().int().min(1, 'Stock must be at least 1.').max(100_000).default(1),
  status: z.string().trim().optional().default('Active'),
  province: z.string().trim().min(2, 'Province is required.').max(80),
  city: z.string().trim().min(2, 'City is required.').max(80),
  area: z.string().trim().min(1, 'Area is required.').max(120),
  latitude: z.number().finite().min(-90).max(90).optional().nullable(),
  longitude: z.number().finite().min(-180).max(180).optional().nullable(),
  mapAddress: z.string().trim().max(300).optional().nullable(),
  specs: z.array(z.string().trim().max(120)).max(15).optional(),
  deliveryEstimate: z.string().trim().max(160).optional(),
  sellerPhone: z.string().trim().max(30).optional(),
  images: z.array(imageUrlSchema).min(1, 'Please upload at least one product image.').max(8),
});

export const updateProductSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(4000).optional(),
  categoryId: z.string().trim().optional(),
  category: z.string().trim().max(80).optional(),
  condition: z.string().trim().optional(),
  price: z.coerce.number().finite().min(50).max(1_000_000_000).optional(),
  originalPrice: z.coerce.number().finite().positive().optional().nullable(),
  stock: z.coerce.number().int().min(1).max(100_000).optional(),
  status: z.string().trim().optional(),
  province: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  area: z.string().trim().min(1).max(120).optional(),
  latitude: z.number().finite().min(-90).max(90).optional().nullable(),
  longitude: z.number().finite().min(-180).max(180).optional().nullable(),
  mapAddress: z.string().trim().max(300).optional().nullable(),
  specs: z.array(z.string().trim().max(120)).max(15).optional(),
  deliveryEstimate: z.string().trim().max(160).optional(),
  images: z.array(imageUrlSchema).min(1).max(8).optional(),
});

export const createServiceSchema = z.object({
  title: z.string().trim().min(2, 'Service title is required.').max(160),
  description: z.string().trim().max(4000).optional().default(''),
  categoryId: z.string().trim().optional(),
  categoryName: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  serviceGroup: z.string().trim().max(80).optional(),
  startingPrice: z.coerce
    .number()
    .finite()
    .min(100, 'Starting price must be at least Rs. 100.')
    .max(100_000_000),
  workingHours: z.string().trim().max(120).optional(),
  availability: z.string().trim().optional().default('Available Today'),
  experienceYears: z.coerce.number().int().min(0).max(60).optional().default(1),
  phone: z.string().trim().max(30).optional(),
  responseTime: z.string().trim().max(80).optional(),
  includedTasks: z.array(z.string().trim().max(120)).max(15).optional(),
  province: z.string().trim().min(2, 'Province is required.').max(80),
  city: z.string().trim().min(2, 'City is required.').max(80),
  area: z.string().trim().min(1, 'Primary area is required.').max(120),
  serviceAreas: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
  latitude: z.number().finite().min(-90).max(90).optional().nullable(),
  longitude: z.number().finite().min(-180).max(180).optional().nullable(),
  mapAddress: z.string().trim().max(300).optional().nullable(),
  status: z.string().trim().optional().default('Active'),
  images: z.array(imageUrlSchema).min(1, 'Please upload at least one service photo.').max(8),
});

export const updateServiceSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(4000).optional(),
  categoryId: z.string().trim().optional(),
  categoryName: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  serviceGroup: z.string().trim().max(80).optional(),
  startingPrice: z.coerce.number().finite().min(100).max(100_000_000).optional(),
  workingHours: z.string().trim().max(120).optional(),
  availability: z.string().trim().optional(),
  experienceYears: z.coerce.number().int().min(0).max(60).optional(),
  phone: z.string().trim().max(30).optional(),
  responseTime: z.string().trim().max(80).optional(),
  includedTasks: z.array(z.string().trim().max(120)).max(15).optional(),
  province: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  area: z.string().trim().min(1).max(120).optional(),
  serviceAreas: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
  latitude: z.number().finite().min(-90).max(90).optional().nullable(),
  longitude: z.number().finite().min(-180).max(180).optional().nullable(),
  mapAddress: z.string().trim().max(300).optional().nullable(),
  status: z.string().trim().optional(),
  images: z.array(imageUrlSchema).min(1).max(8).optional(),
});

/* ------------------------------------------------------------------ */
/* Public & Authenticated Product Handlers                            */
/* ------------------------------------------------------------------ */

export async function listPublicProductsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    const area = typeof req.query.area === 'string' ? req.query.area.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where: Prisma.ProductWhereInput = {
      status: 'ACTIVE',
      moderationStatus: 'APPROVED',
    };

    if (city && city !== 'All Cities') {
      where.city = { equals: city, mode: 'insensitive' };
    }
    if (area && area !== 'All Areas') {
      where.area = { equals: area, mode: 'insensitive' };
    }
    if (category && category !== 'All') {
      where.category = {
        OR: [
          { name: { equals: category, mode: 'insensitive' } },
          { slug: { equals: category, mode: 'insensitive' } },
        ],
      };
    }
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { city: { contains: search, mode: 'insensitive' } },
        { area: { contains: search, mode: 'insensitive' } },
      ];
    }

    const rows = await prisma.product.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: productInclude,
    });

    sendSuccess(res, 200, 'Products fetched successfully.', {
      products: rows.map(mapDbProductToDto),
    });
  } catch (err) {
    next(err);
  }
}

export async function getProductByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const idOrSlug = String(req.params.id);

    const row = await prisma.product.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
        status: { not: 'REMOVED' },
      },
      include: productInclude,
    });

    if (!row) {
      throw new AppError(404, 'Product listing not found.');
    }

    sendSuccess(res, 200, 'Product retrieved.', {
      product: mapDbProductToDto(row),
    });
  } catch (err) {
    next(err);
  }
}

export async function listSellerDashboardProductsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const userId = req.auth!.userId;

    const rows = await prisma.product.findMany({
      where: {
        ownerId: userId,
        status: { not: 'REMOVED' },
      },
      orderBy: { createdAt: 'desc' },
      include: productInclude,
    });

    sendSuccess(res, 200, 'Seller products loaded from PostgreSQL.', {
      products: rows.map(mapDbProductToDto),
    });
  } catch (err) {
    next(err);
  }
}

export async function createProductHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const userId = req.auth!.userId;
    const body = req.body as z.infer<typeof createProductSchema>;

    const owner = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, phone: true, accountStatus: true },
    });

    if (!owner || owner.accountStatus !== 'ACTIVE') {
      throw new AppError(401, 'Authenticated user account is unavailable.');
    }

    const created = await prisma.$transaction(async (tx) => {
      const category = await resolveOrCreateCategory(tx, 'PRODUCT', {
        categoryId: body.categoryId,
        category: body.category,
      });

      // Ensure SELL capability is persisted for this user in PostgreSQL
      await tx.userCapability.upsert({
        where: {
          userId_capability: { userId: owner.id, capability: 'SELL' },
        },
        update: { isEnabled: true, pausedAt: null },
        create: { userId: owner.id, capability: 'SELL', isEnabled: true },
      });

      const conditionEnum = normalizeProductCondition(body.condition);
      const statusEnum = normalizeProductStatus(body.status);
      const description =
        body.description.trim() ||
        `Listed by ${owner.fullName} in ${body.area}, ${body.city}.`;
      const specs =
        body.specs && body.specs.length > 0
          ? body.specs
          : [`Condition: ${mapConditionToUi(conditionEnum)}`, `${body.area}, ${body.city}`, 'Local Pickup / COD'];

      return tx.product.create({
        data: {
          slug: uniqueSlug(body.title),
          ownerId: owner.id,
          categoryId: category.id,
          title: body.title.trim(),
          description,
          condition: conditionEnum,
          price: body.price,
          originalPrice: body.originalPrice ?? null,
          currency: 'PKR',
          badge: 'NEW',
          stock: body.stock,
          specs,
          deliveryEstimate: body.deliveryEstimate?.trim() || `Same-day pickup in ${body.city}`,
          province: body.province.trim(),
          city: body.city.trim(),
          area: body.area.trim(),
          latitude: body.latitude ?? null,
          longitude: body.longitude ?? null,
          mapAddress: body.mapAddress?.trim() || null,
          sellerPhoneSnapshot: body.sellerPhone?.trim() || owner.phone || '0300-0000000',
          status: statusEnum === 'REMOVED' ? 'ACTIVE' : statusEnum,
          moderationStatus: 'APPROVED',
          images: {
            create: body.images.map((url, idx) => ({
              url,
              altText: body.title.trim(),
              sortOrder: idx,
              isPrimary: idx === 0,
            })),
          },
        },
        include: productInclude,
      });
    });

    sendSuccess(res, 201, 'Product published and saved to database.', {
      product: mapDbProductToDto(created),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateProductHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const userId = req.auth!.userId;
    const productId = String(req.params.id);
    const body = req.body as z.infer<typeof updateProductSchema>;

    const existing = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!existing || existing.status === 'REMOVED') {
      throw new AppError(404, 'Product listing not found.');
    }

    if (existing.ownerId !== userId) {
      throw new AppError(403, 'You do not have permission to edit this product listing.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      let nextCategoryId = existing.categoryId;
      if (body.categoryId || body.category) {
        const category = await resolveOrCreateCategory(tx, 'PRODUCT', {
          categoryId: body.categoryId,
          category: body.category,
        });
        nextCategoryId = category.id;
      }

      if (body.images && body.images.length > 0) {
        await tx.productImage.deleteMany({ where: { productId: existing.id } });
        await tx.productImage.createMany({
          data: body.images.map((url, idx) => ({
            productId: existing.id,
            url,
            altText: (body.title ?? existing.title).trim(),
            sortOrder: idx,
            isPrimary: idx === 0,
          })),
        });
      }

      const nextStatus = body.status ? normalizeProductStatus(body.status) : existing.status;

      return tx.product.update({
        where: { id: existing.id },
        data: {
          categoryId: nextCategoryId,
          ...(body.title !== undefined ? { title: body.title.trim() } : {}),
          ...(body.description !== undefined ? { description: body.description.trim() } : {}),
          ...(body.condition !== undefined ? { condition: normalizeProductCondition(body.condition) } : {}),
          ...(body.price !== undefined ? { price: body.price } : {}),
          ...(body.originalPrice !== undefined ? { originalPrice: body.originalPrice } : {}),
          ...(body.stock !== undefined ? { stock: body.stock } : {}),
          ...(body.status !== undefined ? { status: nextStatus === 'REMOVED' ? existing.status : nextStatus } : {}),
          ...(body.province !== undefined ? { province: body.province.trim() } : {}),
          ...(body.city !== undefined ? { city: body.city.trim() } : {}),
          ...(body.area !== undefined ? { area: body.area.trim() } : {}),
          ...(body.latitude !== undefined ? { latitude: body.latitude } : {}),
          ...(body.longitude !== undefined ? { longitude: body.longitude } : {}),
          ...(body.mapAddress !== undefined ? { mapAddress: body.mapAddress?.trim() || null } : {}),
          ...(body.specs !== undefined ? { specs: body.specs } : {}),
          ...(body.deliveryEstimate !== undefined ? { deliveryEstimate: body.deliveryEstimate.trim() } : {}),
        },
        include: productInclude,
      });
    });

    sendSuccess(res, 200, 'Product updated successfully.', {
      product: mapDbProductToDto(updated),
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteProductHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const userId = req.auth!.userId;
    const productId = String(req.params.id);

    const existing = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!existing) {
      throw new AppError(404, 'Product listing not found.');
    }

    if (existing.ownerId !== userId) {
      throw new AppError(403, 'You do not have permission to delete this product listing.');
    }

    await prisma.product.delete({
      where: { id: existing.id },
    });

    sendSuccess(res, 200, 'Product deleted from database.', { id: existing.id });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/* Public & Authenticated Service Handlers                            */
/* ------------------------------------------------------------------ */

export async function listPublicServicesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    const area = typeof req.query.area === 'string' ? req.query.area.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where: Prisma.ServiceWhereInput = {
      status: 'ACTIVE',
      moderationStatus: 'APPROVED',
    };

    if (city && city !== 'All Cities') {
      where.city = { equals: city, mode: 'insensitive' };
    }
    if (area && area !== 'All Areas') {
      where.OR = [
        { primaryArea: { equals: area, mode: 'insensitive' } },
        { serviceAreas: { some: { areaName: { equals: area, mode: 'insensitive' } } } },
      ];
    }
    if (category && category !== 'All') {
      where.category = {
        OR: [
          { name: { equals: category, mode: 'insensitive' } },
          { slug: { equals: category, mode: 'insensitive' } },
        ],
      };
    }
    if (search) {
      where.AND = [
        {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
            { city: { contains: search, mode: 'insensitive' } },
            { primaryArea: { contains: search, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const rows = await prisma.service.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: serviceInclude,
    });

    sendSuccess(res, 200, 'Services fetched successfully.', {
      services: rows.map(mapDbServiceToDto),
    });
  } catch (err) {
    next(err);
  }
}

export async function getServiceByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const idOrSlug = String(req.params.id);

    const row = await prisma.service.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
        status: { not: 'REMOVED' },
      },
      include: serviceInclude,
    });

    if (!row) {
      throw new AppError(404, 'Service listing not found.');
    }

    sendSuccess(res, 200, 'Service retrieved.', {
      service: mapDbServiceToDto(row),
    });
  } catch (err) {
    next(err);
  }
}

export async function listProviderDashboardServicesHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const userId = req.auth!.userId;

    const rows = await prisma.service.findMany({
      where: {
        providerId: userId,
        status: { not: 'REMOVED' },
      },
      orderBy: { createdAt: 'desc' },
      include: serviceInclude,
    });

    sendSuccess(res, 200, 'Provider services loaded from PostgreSQL.', {
      services: rows.map(mapDbServiceToDto),
    });
  } catch (err) {
    next(err);
  }
}

export async function createServiceHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const userId = req.auth!.userId;
    const body = req.body as z.infer<typeof createServiceSchema>;

    const provider = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, phone: true, accountStatus: true },
    });

    if (!provider || provider.accountStatus !== 'ACTIVE') {
      throw new AppError(401, 'Authenticated user account is unavailable.');
    }

    const created = await prisma.$transaction(async (tx) => {
      const categoryLabel = body.categoryName || body.category || 'Electrician';
      const derived = deriveServiceGroupAndKey(categoryLabel);
      const category = await resolveOrCreateCategory(tx, 'SERVICE', {
        categoryId: body.categoryId,
        categoryName: categoryLabel,
        serviceGroup: body.serviceGroup || derived.serviceGroup,
      });

      // Ensure OFFER_SERVICES capability is persisted for this user in PostgreSQL
      await tx.userCapability.upsert({
        where: {
          userId_capability: { userId: provider.id, capability: 'OFFER_SERVICES' },
        },
        update: { isEnabled: true, pausedAt: null },
        create: { userId: provider.id, capability: 'OFFER_SERVICES', isEnabled: true },
      });

      const primaryArea = body.area.trim();
      const uniqueAreas = Array.from(
        new Set(
          [primaryArea, ...(body.serviceAreas || [])]
            .map((a) => a.trim())
            .filter(Boolean)
        )
      );

      const statusEnum = normalizeServiceStatus(body.status);

      return tx.service.create({
        data: {
          slug: uniqueSlug(body.title),
          providerId: provider.id,
          categoryId: category.id,
          title: body.title.trim(),
          description:
            body.description.trim() ||
            `Professional ${category.name} services in ${body.city.trim()}.`,
          serviceGroup: body.serviceGroup?.trim() || derived.serviceGroup,
          startingPrice: body.startingPrice,
          currency: 'PKR',
          workingHours: body.workingHours?.trim() || 'By appointment',
          availability: normalizeServiceAvailability(body.availability),
          experienceYears: body.experienceYears ?? 1,
          contactPhone: body.phone?.trim() || provider.phone || '0300-0000000',
          responseTime: body.responseTime?.trim() || 'Responds promptly',
          includedTasks:
            body.includedTasks && body.includedTasks.length > 0
              ? body.includedTasks
              : ['Onsite Inspection', 'Clear Estimate', 'Quality Service'],
          imageUrl: body.images[0],
          galleryImages: body.images,
          province: body.province.trim(),
          city: body.city.trim(),
          primaryArea,
          latitude: body.latitude ?? null,
          longitude: body.longitude ?? null,
          mapAddress: body.mapAddress?.trim() || null,
          status: statusEnum === 'REMOVED' ? 'ACTIVE' : statusEnum,
          moderationStatus: 'APPROVED',
          serviceAreas: {
            create: uniqueAreas.map((areaName, idx) => ({
              province: body.province.trim(),
              city: body.city.trim(),
              areaName,
              isPrimary: idx === 0,
            })),
          },
        },
        include: serviceInclude,
      });
    });

    sendSuccess(res, 201, 'Service published and saved to database.', {
      service: mapDbServiceToDto(created),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateServiceHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const userId = req.auth!.userId;
    const serviceId = String(req.params.id);
    const body = req.body as z.infer<typeof updateServiceSchema>;

    const existing = await prisma.service.findUnique({
      where: { id: serviceId },
    });

    if (!existing || existing.status === 'REMOVED') {
      throw new AppError(404, 'Service listing not found.');
    }

    if (existing.providerId !== userId) {
      throw new AppError(403, 'You do not have permission to edit this service listing.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      let nextCategoryId = existing.categoryId;
      let nextServiceGroup = existing.serviceGroup;

      if (body.categoryId || body.categoryName || body.category) {
        const label = body.categoryName || body.category || '';
        const derived = deriveServiceGroupAndKey(label);
        const category = await resolveOrCreateCategory(tx, 'SERVICE', {
          categoryId: body.categoryId,
          categoryName: label,
          serviceGroup: body.serviceGroup || derived.serviceGroup,
        });
        nextCategoryId = category.id;
        nextServiceGroup = body.serviceGroup?.trim() || derived.serviceGroup;
      }

      const nextProvince = body.province?.trim() || existing.province;
      const nextCity = body.city?.trim() || existing.city;
      const nextPrimaryArea = body.area?.trim() || existing.primaryArea;

      if (body.serviceAreas || body.area || body.city || body.province) {
        const uniqueAreas = Array.from(
          new Set(
            [nextPrimaryArea, ...(body.serviceAreas || [])]
              .map((a) => a.trim())
              .filter(Boolean)
          )
        );
        await tx.serviceArea.deleteMany({ where: { serviceId: existing.id } });
        await tx.serviceArea.createMany({
          data: uniqueAreas.map((areaName, idx) => ({
            serviceId: existing.id,
            province: nextProvince,
            city: nextCity,
            areaName,
            isPrimary: idx === 0,
          })),
        });
      }

      const nextStatus = body.status ? normalizeServiceStatus(body.status) : existing.status;

      return tx.service.update({
        where: { id: existing.id },
        data: {
          categoryId: nextCategoryId,
          serviceGroup: nextServiceGroup,
          ...(body.title !== undefined ? { title: body.title.trim() } : {}),
          ...(body.description !== undefined ? { description: body.description.trim() } : {}),
          ...(body.startingPrice !== undefined ? { startingPrice: body.startingPrice } : {}),
          ...(body.workingHours !== undefined ? { workingHours: body.workingHours.trim() } : {}),
          ...(body.availability !== undefined ? { availability: normalizeServiceAvailability(body.availability) } : {}),
          ...(body.experienceYears !== undefined ? { experienceYears: body.experienceYears } : {}),
          ...(body.phone !== undefined ? { contactPhone: body.phone.trim() } : {}),
          ...(body.responseTime !== undefined ? { responseTime: body.responseTime.trim() } : {}),
          ...(body.includedTasks !== undefined ? { includedTasks: body.includedTasks } : {}),
          ...(body.images && body.images.length > 0
            ? { imageUrl: body.images[0], galleryImages: body.images }
            : {}),
          province: nextProvince,
          city: nextCity,
          primaryArea: nextPrimaryArea,
          ...(body.latitude !== undefined ? { latitude: body.latitude } : {}),
          ...(body.longitude !== undefined ? { longitude: body.longitude } : {}),
          ...(body.mapAddress !== undefined ? { mapAddress: body.mapAddress?.trim() || null } : {}),
          ...(body.status !== undefined ? { status: nextStatus === 'REMOVED' ? existing.status : nextStatus } : {}),
        },
        include: serviceInclude,
      });
    });

    sendSuccess(res, 200, 'Service updated successfully.', {
      service: mapDbServiceToDto(updated),
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteServiceHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = requireDb();
    const userId = req.auth!.userId;
    const serviceId = String(req.params.id);

    const existing = await prisma.service.findUnique({
      where: { id: serviceId },
    });

    if (!existing) {
      throw new AppError(404, 'Service listing not found.');
    }

    if (existing.providerId !== userId) {
      throw new AppError(403, 'You do not have permission to delete this service listing.');
    }

    await prisma.service.delete({
      where: { id: existing.id },
    });

    sendSuccess(res, 200, 'Service deleted from database.', { id: existing.id });
  } catch (err) {
    next(err);
  }
}
