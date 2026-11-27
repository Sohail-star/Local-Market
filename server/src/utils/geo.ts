import crypto from 'node:crypto';
import type { LocationVisibility } from '@prisma/client';

const EARTH_RADIUS_KM = 6371;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(1));
}

export function computeBoundingBox(lat: number, lng: number, radiusKm: number) {
  const safeRadius = Math.max(1, Math.min(radiusKm, 500));
  const latDelta = safeRadius / 111.32;
  const cosLat = Math.max(0.1, Math.abs(Math.cos(toRadians(lat))));
  const lngDelta = safeRadius / (111.32 * cosLat);

  return {
    minLat: Math.max(-90, lat - latDelta),
    maxLat: Math.min(90, lat + latDelta),
    minLng: Math.max(-180, lng - lngDelta),
    maxLng: Math.min(180, lng + lngDelta),
  };
}

export interface PrivacyMaskedLocation {
  area: string;
  latitude: number | null;
  longitude: number | null;
  mapAddress: string | null;
  formattedAddress: string | null;
  placeId: string | null;
  locationVisibility: LocationVisibility;
  approximateRadiusKm: number | null;
}

/**
 * Deterministic offset (~400–600m) for APPROXIMATE mode so exact home/shop pin
 * is masked publicly while still showing the general neighborhood circle on map.
 */
function deterministicOffset(id: string, lat: number, lng: number): { lat: number; lng: number } {
  const hash = crypto.createHash('sha256').update(id).digest();
  const angle = (hash[0] / 255) * Math.PI * 2;
  const distanceDeg = 0.0035 + (hash[1] / 255) * 0.002; // ~380m to ~600m
  const nextLat = Number((lat + Math.sin(angle) * distanceDeg).toFixed(4));
  const nextLng = Number((lng + Math.cos(angle) * distanceDeg).toFixed(4));
  return { lat: nextLat, lng: nextLng };
}

export function applyLocationPrivacy(input: {
  id: string;
  city: string;
  area: string;
  latitude: number | null;
  longitude: number | null;
  mapAddress: string | null;
  formattedAddress: string | null;
  placeId: string | null;
  locationVisibility: LocationVisibility;
  includeExactPrivateFields: boolean;
}): PrivacyMaskedLocation {
  const rawAddress = input.formattedAddress || input.mapAddress || null;

  if (input.includeExactPrivateFields) {
    return {
      area: input.area,
      latitude: input.latitude,
      longitude: input.longitude,
      mapAddress: rawAddress,
      formattedAddress: rawAddress,
      placeId: input.placeId,
      locationVisibility: input.locationVisibility,
      approximateRadiusKm: input.locationVisibility === 'APPROXIMATE' ? 0.6 : null,
    };
  }

  switch (input.locationVisibility) {
    case 'CITY_ONLY':
      return {
        area: input.city,
        latitude: null,
        longitude: null,
        mapAddress: null,
        formattedAddress: null,
        placeId: null,
        locationVisibility: 'CITY_ONLY',
        approximateRadiusKm: null,
      };
    case 'AREA_ONLY':
      return {
        area: input.area,
        latitude: null,
        longitude: null,
        mapAddress: null,
        formattedAddress: null,
        placeId: null,
        locationVisibility: 'AREA_ONLY',
        approximateRadiusKm: null,
      };
    case 'APPROXIMATE': {
      if (typeof input.latitude === 'number' && typeof input.longitude === 'number') {
        const approx = deterministicOffset(input.id, input.latitude, input.longitude);
        return {
          area: input.area,
          latitude: approx.lat,
          longitude: approx.lng,
          mapAddress: null,
          formattedAddress: null,
          placeId: null,
          locationVisibility: 'APPROXIMATE',
          approximateRadiusKm: 0.6,
        };
      }
      return {
        area: input.area,
        latitude: null,
        longitude: null,
        mapAddress: null,
        formattedAddress: null,
        placeId: null,
        locationVisibility: 'APPROXIMATE',
        approximateRadiusKm: null,
      };
    }
    case 'EXACT':
    default:
      return {
        area: input.area,
        latitude: input.latitude,
        longitude: input.longitude,
        mapAddress: rawAddress,
        formattedAddress: rawAddress,
        placeId: input.placeId,
        locationVisibility: 'EXACT',
        approximateRadiusKm: null,
      };
  }
}

export const PAKISTAN_CITY_CENTERS: Array<{
  city: string;
  province: string;
  area: string;
  lat: number;
  lng: number;
}> = [
  { city: 'Peshawar', province: 'Khyber Pakhtunkhwa', area: 'University Road', lat: 34.0083, lng: 71.519 },
  { city: 'Mardan', province: 'Khyber Pakhtunkhwa', area: 'Bank Road', lat: 34.1986, lng: 72.0404 },
  { city: 'Abbottabad', province: 'Khyber Pakhtunkhwa', area: 'Mansehra Road', lat: 34.1688, lng: 73.2215 },
  { city: 'Islamabad', province: 'Islamabad Capital Territory', area: 'Blue Area', lat: 33.7077, lng: 73.0501 },
  { city: 'Rawalpindi', province: 'Punjab', area: 'Saddar Cantt', lat: 33.5973, lng: 73.0522 },
  { city: 'Lahore', province: 'Punjab', area: 'Gulberg III', lat: 31.5204, lng: 74.3587 },
  { city: 'Multan', province: 'Punjab', area: 'Cantt', lat: 30.1575, lng: 71.5249 },
  { city: 'Karachi', province: 'Sindh', area: 'Clifton Block 4', lat: 24.8607, lng: 67.0011 },
  { city: 'Quetta', province: 'Balochistan', area: 'Jinnah Road', lat: 30.1798, lng: 66.975 },
];

export function findNearestPakistanCity(lat: number, lng: number) {
  let best = PAKISTAN_CITY_CENTERS[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const center of PAKISTAN_CITY_CENTERS) {
    const dist = haversineDistanceKm(lat, lng, center.lat, center.lng);
    if (dist < bestDist) {
      bestDist = dist;
      best = center;
    }
  }
  return { ...best, distanceKm: bestDist };
}
