import React, { useState } from 'react';
import { Loader2, MapPin, Navigation, RotateCcw } from 'lucide-react';
import { getProvinceForCity } from '../../data/locations';
import { apiReverseGeocodeLocation } from '../../services/marketplaceApi';
import type { BuyerPreferredLocation } from '../../types/marketplace';
import { matchNearestPakistanLocality } from '../../utils/locationUtils';
import { LocationPickerModal, type PickedLocationResult } from './LocationPickerModal';

interface BuyerLocationBarProps {
  buyerLocation: BuyerPreferredLocation | null;
  onChangeBuyerLocation: (loc: BuyerPreferredLocation | null) => void;
  sortBy?: string;
  onChangeSortBy?: (val: string) => void;
  showRadiusSelector?: boolean;
  compact?: boolean;
}

const RADIUS_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Any Distance' },
  { value: 5, label: 'Within 5 km' },
  { value: 10, label: 'Within 10 km' },
  { value: 20, label: 'Within 20 km' },
  { value: 50, label: 'Within 50 km' },
];

export const BuyerLocationBar: React.FC<BuyerLocationBarProps> = ({
  buyerLocation,
  onChangeBuyerLocation,
  sortBy,
  onChangeSortBy,
  showRadiusSelector = true,
  compact = false,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsNotice('GPS is not supported in this browser. Pick a spot on the map instead.');
      return;
    }
    setLocatingGps(true);
    setGpsNotice(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        try {
          const resolved = await apiReverseGeocodeLocation(lat, lng);
          onChangeBuyerLocation({
            label: `${resolved.area}, ${resolved.city}`,
            city: resolved.city,
            province: resolved.province || getProvinceForCity(resolved.city),
            area: resolved.area,
            latitude: lat,
            longitude: lng,
            radiusKm: buyerLocation?.radiusKm ?? 20,
            source: 'gps',
          });
        } catch {
          const fallback = matchNearestPakistanLocality(lat, lng);
          onChangeBuyerLocation({
            label: `${fallback.area}, ${fallback.city}`,
            city: fallback.city,
            province: fallback.province,
            area: fallback.area,
            latitude: lat,
            longitude: lng,
            radiusKm: buyerLocation?.radiusKm ?? 20,
            source: 'gps',
          });
        } finally {
          setLocatingGps(false);
          if (onChangeSortBy) onChangeSortBy('nearest');
        }
      },
      (err) => {
        setLocatingGps(false);
        setGpsNotice(
          err.code === err.PERMISSION_DENIED
            ? 'GPS permission declined — click "Pick on Map" anytime to search nearby.'
            : 'Unable to detect your location right now. Use "Pick on Map" instead.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handlePickConfirm = (picked: PickedLocationResult) => {
    onChangeBuyerLocation({
      label: `${picked.area}, ${picked.city}`,
      city: picked.city,
      province: picked.province,
      area: picked.area,
      latitude: picked.latitude,
      longitude: picked.longitude,
      radiusKm: buyerLocation?.radiusKm ?? 20,
      source: 'map',
    });
    setGpsNotice(null);
    if (onChangeSortBy) onChangeSortBy('nearest');
  };

  return (
    <div
      className={`rounded-2xl border border-[#EADBC2] bg-[#FFF9ED] ${
        compact ? 'px-3.5 py-2.5' : 'px-4 py-3'
      } space-y-2`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#F5B82E]/25 text-[#593B2A] flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4 text-[#C98A09]" />
          </div>
          <div className="min-w-0">
            {buyerLocation ? (
              <p className="text-xs font-bold text-[#382619] truncate">
                Nearby: <span className="text-[#9A5D0A]">{buyerLocation.label}</span>
                {buyerLocation.radiusKm ? (
                  <span className="text-[#1D8348]"> · within {buyerLocation.radiusKm} km</span>
                ) : (
                  <span className="text-[#6F5643]"> · any distance</span>
                )}
              </p>
            ) : (
              <p className="text-xs font-semibold text-[#593B2A]">
                Find nearby products &amp; technicians{' '}
                <span className="text-[#6F5643] font-normal">(optional location filter)</span>
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUseGps}
            disabled={locatingGps}
            className="px-3 py-1.5 rounded-lg bg-[#F5B82E] hover:bg-[#E5A71D] disabled:opacity-60 text-[#382619] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {locatingGps ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Navigation className="w-3.5 h-3.5" />
            )}
            <span>{locatingGps ? 'Locating...' : 'Use Current Location'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#FFF2D6] border border-[#D8C5A5] text-[#382619] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-[#593B2A]" />
            <span>{buyerLocation ? 'Change Pin' : 'Pick on Map'}</span>
          </button>

          {buyerLocation && showRadiusSelector && (
            <select
              aria-label="Search radius in kilometers"
              value={buyerLocation.radiusKm === null ? '' : String(buyerLocation.radiusKm)}
              onChange={(e) => {
                const raw = e.target.value;
                onChangeBuyerLocation({
                  ...buyerLocation,
                  radiusKm: raw ? Number(raw) : null,
                });
              }}
              className="rounded-lg border border-[#D8C5A5] bg-white px-2.5 py-1.5 text-xs font-bold text-[#382619] cursor-pointer focus:outline-none"
            >
              {RADIUS_OPTIONS.map((opt) => (
                <option key={opt.label} value={opt.value === null ? '' : String(opt.value)}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          {buyerLocation && onChangeSortBy && (
            <button
              type="button"
              onClick={() => onChangeSortBy(sortBy === 'nearest' ? 'featured' : 'nearest')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                sortBy === 'nearest'
                  ? 'bg-[#593B2A] border-[#593B2A] text-white'
                  : 'bg-white border-[#D8C5A5] text-[#382619] hover:bg-[#FFF2D6]'
              }`}
            >
              Nearest First
            </button>
          )}

          {buyerLocation && (
            <button
              type="button"
              onClick={() => {
                onChangeBuyerLocation(null);
                setGpsNotice(null);
                if (sortBy === 'nearest' && onChangeSortBy) {
                  onChangeSortBy('featured');
                }
              }}
              className="px-2.5 py-1.5 rounded-lg border border-[#D8C5A5] bg-white hover:bg-red-50 text-[#6F5643] hover:text-[#B42318] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              title="Clear nearby location filter"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {gpsNotice && (
        <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px] font-medium text-amber-900">
          {gpsNotice}
        </p>
      )}

      <LocationPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Set Your Search Location"
        initialLat={buyerLocation?.latitude}
        initialLng={buyerLocation?.longitude}
        initialCity={buyerLocation?.city || 'Peshawar'}
        initialProvince={buyerLocation?.province}
        initialArea={buyerLocation?.area}
        onConfirm={handlePickConfirm}
      />
    </div>
  );
};
