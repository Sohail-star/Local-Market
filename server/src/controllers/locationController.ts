import type { NextFunction, Request, Response } from 'express';
import { getPrismaClient } from '../config/prisma.ts';
import { AppError, sendError, sendSuccess } from '../utils/apiResponse.ts';
import {
  applyLocationPrivacy,
  computeBoundingBox,
  findNearestPakistanCity,
  haversineDistanceKm,
} from '../utils/geo.ts';

interface GeocodeAddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

interface GeocodeResultItem {
  formatted_address?: string;
  place_id?: string;
  address_components?: GeocodeAddressComponent[];
}

interface GeocodeApiResponse {
  status: string;
  error_message?: string;
  results?: GeocodeResultItem[];
}

const KNOWN_PROVINCE_ALIASES: Array<[RegExp, string]> = [
  [/khyber\s*pakhtunkhwa|kp\b|nwfp/i, 'Khyber Pakhtunkhwa'],
  [/punjab/i, 'Punjab'],
  [/sindh/i, 'Sindh'],
  [/islamabad/i, 'Islamabad Capital Territory'],
  [/balochistan/i, 'Balochistan'],
];

const KNOWN_CITIES = [
  'Peshawar',
  'Lahore',
  'Karachi',
  'Islamabad',
  'Rawalpindi',
  'Multan',
  'Mardan',
  'Abbottabad',
  'Quetta',
];

function normalizePakistanProvince(raw: string | undefined, fallbackProvince: string): string {
  if (!raw) return fallbackProvince;
  for (const [pattern, normalized] of KNOWN_PROVINCE_ALIASES) {
    if (pattern.test(raw)) return normalized;
  }
  return fallbackProvince;
}

function normalizePakistanCity(raw: string | undefined, fallbackCity: string): string {
  if (!raw) return fallbackCity;
  const matched = KNOWN_CITIES.find((c) => raw.toLowerCase().includes(c.toLowerCase()));
  return matched || raw;
}

export async function reverseGeocodeHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);

    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      throw new AppError(400, 'Valid latitude and longitude coordinates are required.');
    }

    const nearest = findNearestPakistanCity(lat, lng);
    const apiKey = (
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();

    if (!apiKey) {
      sendSuccess(res, 200, 'Resolved approximate Pakistan location.', {
        latitude: lat,
        longitude: lng,
        formattedAddress: `Pinned location near ${nearest.area}, ${nearest.city}, ${nearest.province}`,
        placeId: null,
        province: nearest.province,
        city: nearest.city,
        area: nearest.area,
        source: 'local-fallback',
      });
      return;
    }

    try {
      const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      url.searchParams.set('latlng', `${lat},${lng}`);
      url.searchParams.set('language', 'en');
      url.searchParams.set('region', 'pk');
      url.searchParams.set('key', apiKey);

      const response = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      });

      if (response.status === 429) {
        sendError(res, 429, 'Google Maps geocoding quota reached. Please enter or adjust area manually.', undefined);
        return;
      }

      const payload = (await response.json()) as GeocodeApiResponse;
      if (payload.status === 'OVER_QUERY_LIMIT' || payload.status === 'OVER_DAILY_LIMIT') {
        res.status(429).json({
          success: false,
          quotaExceeded: true,
          message: 'Google Maps geocoding quota reached. You can still confirm your pinned coordinates.',
        });
        return;
      }

      const top = payload.results?.[0];
      if (payload.status === 'OK' && top) {
        const components = top.address_components || [];
        const findComponent = (...types: string[]) =>
          components.find((c) => types.some((t) => c.types.includes(t)))?.long_name;

        const rawLocality = findComponent('locality', 'administrative_area_level_2');
        const rawAdmin1 = findComponent('administrative_area_level_1');
        const rawArea = findComponent(
          'sublocality_level_1',
          'sublocality',
          'neighborhood',
          'route',
          'premise'
        );

        const city = normalizePakistanCity(rawLocality, nearest.city);
        const province = normalizePakistanProvince(rawAdmin1, nearest.province);
        const area = rawArea || nearest.area;

        sendSuccess(res, 200, 'Location address resolved.', {
          latitude: lat,
          longitude: lng,
          formattedAddress: top.formatted_address || `${area}, ${city}, ${province}`,
          placeId: top.place_id || null,
          province,
          city,
          area,
          source: 'google-geocoding',
        });
        return;
      }

      // Graceful fallback when Geocoding REST is referrer-restricted or returns ZERO_RESULTS
      sendSuccess(res, 200, 'Coordinates captured with nearest Pakistan locality.', {
        latitude: lat,
        longitude: lng,
        formattedAddress: `Pinned near ${nearest.area}, ${nearest.city} (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
        placeId: null,
        province: nearest.province,
        city: nearest.city,
        area: nearest.area,
        source: 'coordinate-fallback',
      });
    } catch {
      sendSuccess(res, 200, 'Coordinates captured with nearest Pakistan locality.', {
        latitude: lat,
        longitude: lng,
        formattedAddress: `Pinned near ${nearest.area}, ${nearest.city} (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
        placeId: null,
        province: nearest.province,
        city: nearest.city,
        area: nearest.area,
        source: 'coordinate-fallback',
      });
    }
  } catch (err) {
    next(err);
  }
}

export async function nearbyListingsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const prisma = getPrismaClient();
    if (!prisma) {
      throw new AppError(503, 'PostgreSQL database is not connected.');
    }

    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const radiusKmRaw = Number(req.query.radiusKm);
    const radiusKm = Number.isFinite(radiusKmRaw) && radiusKmRaw > 0 ? Math.min(radiusKmRaw, 300) : 25;

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new AppError(400, 'Valid lat and lng query parameters are required.');
    }

    const box = computeBoundingBox(lat, lng, radiusKm);

    const [productRows, serviceRows] = await Promise.all([
      prisma.product.findMany({
        where: {
          status: 'ACTIVE',
          moderationStatus: 'APPROVED',
          latitude: { gte: box.minLat, lte: box.maxLat },
          longitude: { gte: box.minLng, lte: box.maxLng },
        },
        include: {
          category: { select: { name: true } },
          images: { orderBy: { sortOrder: 'asc' }, select: { url: true, isPrimary: true } },
        },
        take: 100,
      }),
      prisma.service.findMany({
        where: {
          status: 'ACTIVE',
          moderationStatus: 'APPROVED',
          latitude: { gte: box.minLat, lte: box.maxLat },
          longitude: { gte: box.minLng, lte: box.maxLng },
        },
        include: {
          category: { select: { name: true } },
          provider: { select: { fullName: true } },
        },
        take: 100,
      }),
    ]);

    const products = productRows
      .map((p) => {
        const dist =
          p.latitude !== null && p.longitude !== null
            ? haversineDistanceKm(lat, lng, p.latitude, p.longitude)
            : null;
        if (dist === null || dist > radiusKm) return null;
        const masked = applyLocationPrivacy({
          id: p.id,
          city: p.city,
          area: p.area,
          latitude: p.latitude,
          longitude: p.longitude,
          mapAddress: p.mapAddress,
          formattedAddress: p.formattedAddress,
          placeId: p.placeId,
          locationVisibility: p.locationVisibility,
          includeExactPrivateFields: false,
        });
        return {
          id: p.id,
          title: p.title,
          price: Number(p.price),
          category: p.category.name,
          city: p.city,
          province: p.province,
          ...masked,
          distanceKm: dist,
          image: p.images.find((i) => i.isPrimary)?.url || p.images[0]?.url || '',
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    const services = serviceRows
      .map((s) => {
        const dist =
          s.latitude !== null && s.longitude !== null
            ? haversineDistanceKm(lat, lng, s.latitude, s.longitude)
            : null;
        if (dist === null || dist > radiusKm) return null;
        const masked = applyLocationPrivacy({
          id: s.id,
          city: s.city,
          area: s.primaryArea,
          latitude: s.latitude,
          longitude: s.longitude,
          mapAddress: s.mapAddress,
          formattedAddress: s.formattedAddress,
          placeId: s.placeId,
          locationVisibility: s.locationVisibility,
          includeExactPrivateFields: false,
        });
        return {
          id: s.id,
          title: s.title,
          providerName: s.provider.fullName,
          startingPrice: Number(s.startingPrice),
          categoryName: s.category.name,
          city: s.city,
          province: s.province,
          coverageMode: s.coverageMode,
          serviceRadiusKm: s.serviceRadiusKm,
          ...masked,
          distanceKm: dist,
          image: s.imageUrl || s.galleryImages[0] || '',
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    sendSuccess(res, 200, 'Nearby marketplace listings retrieved.', {
      radiusKm,
      products,
      services,
    });
  } catch (err) {
    next(err);
  }
}
