import type { ProvinceName } from '../data/locations';
import type { LocationVisibility, ServiceCoverageMode } from '../types/marketplace';

export const PAKISTAN_CITY_COORDS: Record<
  string,
  { lat: number; lng: number; province: Exclude<ProvinceName, 'All Provinces'>; defaultArea: string }
> = {
  Peshawar: { lat: 34.0083, lng: 71.519, province: 'Khyber Pakhtunkhwa', defaultArea: 'University Road' },
  Mardan: { lat: 34.1986, lng: 72.0404, province: 'Khyber Pakhtunkhwa', defaultArea: 'Bank Road' },
  Abbottabad: { lat: 34.1688, lng: 73.2215, province: 'Khyber Pakhtunkhwa', defaultArea: 'Mansehra Road' },
  Islamabad: { lat: 33.7077, lng: 73.0501, province: 'Islamabad Capital Territory', defaultArea: 'Blue Area' },
  Rawalpindi: { lat: 33.5973, lng: 73.0522, province: 'Punjab', defaultArea: 'Saddar Cantt' },
  Lahore: { lat: 31.5204, lng: 74.3587, province: 'Punjab', defaultArea: 'Gulberg III' },
  Multan: { lat: 30.1575, lng: 71.5249, province: 'Punjab', defaultArea: 'Cantt' },
  Karachi: { lat: 24.8607, lng: 67.0011, province: 'Sindh', defaultArea: 'Clifton Block 4' },
  Quetta: { lat: 30.1798, lng: 66.975, province: 'Balochistan', defaultArea: 'Jinnah Road' },
};

export function getCityCenterCoords(city?: string | null): { lat: number; lng: number } {
  if (city && PAKISTAN_CITY_COORDS[city]) {
    const entry = PAKISTAN_CITY_COORDS[city];
    return { lat: entry.lat, lng: entry.lng };
  }
  return { lat: 34.0083, lng: 71.519 }; // Default: Peshawar, Pakistan
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((6371 * c).toFixed(1));
}

export function matchNearestPakistanLocality(lat: number, lng: number) {
  let bestCity = 'Peshawar';
  let bestMeta = PAKISTAN_CITY_COORDS.Peshawar;
  let minKm = Number.POSITIVE_INFINITY;

  for (const [city, meta] of Object.entries(PAKISTAN_CITY_COORDS)) {
    const dist = haversineKm(lat, lng, meta.lat, meta.lng);
    if (dist < minKm) {
      minKm = dist;
      bestCity = city;
      bestMeta = meta;
    }
  }

  return {
    city: bestCity,
    province: bestMeta.province,
    area: bestMeta.defaultArea,
  };
}

export function normalizePakistanProvinceName(
  raw?: string | null,
  fallback: Exclude<ProvinceName, 'All Provinces'> = 'Khyber Pakhtunkhwa'
): Exclude<ProvinceName, 'All Provinces'> {
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  if (lower.includes('khyber') || lower === 'kp' || lower === 'kpk') return 'Khyber Pakhtunkhwa';
  if (lower.includes('punjab')) return 'Punjab';
  if (lower.includes('sindh')) return 'Sindh';
  if (lower.includes('islamabad')) return 'Islamabad Capital Territory';
  if (lower.includes('balochistan')) return 'Balochistan';
  return fallback;
}

export function normalizePakistanCityName(raw?: string | null, fallback = 'Peshawar'): string {
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  for (const city of Object.keys(PAKISTAN_CITY_COORDS)) {
    if (lower.includes(city.toLowerCase())) return city;
  }
  return raw.trim() || fallback;
}

export function parseGoogleAddressComponents(
  components: google.maps.places.AddressComponent[] | undefined,
  lat: number,
  lng: number
): {
  province: Exclude<ProvinceName, 'All Provinces'>;
  city: string;
  area: string;
} {
  const nearest = matchNearestPakistanLocality(lat, lng);
  if (!components || components.length === 0) {
    return nearest;
  }

  const findText = (...types: string[]) =>
    components.find((c) => types.some((t) => c.types.includes(t)))?.longText || '';

  const rawCity = findText('locality', 'administrative_area_level_2');
  const rawProv = findText('administrative_area_level_1');
  const rawArea = findText(
    'sublocality_level_1',
    'sublocality',
    'neighborhood',
    'route',
    'premise'
  );

  const city = normalizePakistanCityName(rawCity, nearest.city);
  const cityMeta = PAKISTAN_CITY_COORDS[city];
  const province = normalizePakistanProvinceName(
    rawProv,
    cityMeta?.province || nearest.province
  );
  const area = rawArea || cityMeta?.defaultArea || nearest.area;

  return { province, city, area };
}

export function buildGoogleMapsExternalUrl(params: {
  latitude?: number | null;
  longitude?: number | null;
  area: string;
  city: string;
  province?: string;
  locationVisibility?: LocationVisibility;
}): string {
  const vis = params.locationVisibility || 'AREA_ONLY';
  if (
    vis === 'EXACT' &&
    typeof params.latitude === 'number' &&
    typeof params.longitude === 'number'
  ) {
    return `https://www.google.com/maps/search/?api=1&query=${params.latitude},${params.longitude}`;
  }
  const queryParts =
    vis === 'CITY_ONLY'
      ? [params.city, params.province, 'Pakistan']
      : [params.area, params.city, params.province, 'Pakistan'];
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    queryParts.filter(Boolean).join(', ')
  )}`;
}

export function formatVisibilityLabel(vis?: LocationVisibility): string {
  switch (vis) {
    case 'CITY_ONLY':
      return 'City Only';
    case 'APPROXIMATE':
      return 'Approximate Area';
    case 'EXACT':
      return 'Exact Map Pin';
    case 'AREA_ONLY':
    default:
      return 'Neighborhood / Area Only';
  }
}

export function formatCoverageModeLabel(mode?: ServiceCoverageMode): string {
  switch (mode) {
    case 'AT_MY_LOCATION':
      return 'At Provider Shop / Location';
    case 'BOTH':
      return 'Visits Customer & Shop Available';
    case 'CUSTOMER_LOCATION':
    default:
      return 'Visits Customer Location';
  }
}
