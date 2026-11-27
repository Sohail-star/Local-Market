import React, { useState } from 'react';
import { Loader2, MapPin, Navigation, Shield, Trash2 } from 'lucide-react';
import type { ProvinceName } from '../../data/locations';
import { getProvinceForCity } from '../../data/locations';
import { apiReverseGeocodeLocation } from '../../services/marketplaceApi';
import type { CityName, LocationVisibility } from '../../types/marketplace';
import { formatVisibilityLabel, matchNearestPakistanLocality } from '../../utils/locationUtils';
import { LocationSelector } from '../LocationSelector';
import { LocationPickerModal, type PickedLocationResult } from './LocationPickerModal';

export interface LocationFieldValue {
  province: ProvinceName;
  city: CityName;
  area: string;
  latitude: number | null;
  longitude: number | null;
  formattedAddress: string | null;
  placeId: string | null;
  locationVisibility: LocationVisibility;
}

interface LocationPickerFieldProps {
  heading?: string;
  value: LocationFieldValue;
  onChange: (next: LocationFieldValue) => void;
}

const VISIBILITY_OPTIONS: Array<{
  value: LocationVisibility;
  label: string;
  hint: string;
}> = [
  {
    value: 'AREA_ONLY',
    label: 'Neighborhood / Area Only (Recommended)',
    hint: 'Buyers see your neighborhood and city; your exact pin stays private.',
  },
  {
    value: 'APPROXIMATE',
    label: 'Approximate Map Area (~500m)',
    hint: 'Shows an approximate neighborhood zone on the map without your street address.',
  },
  {
    value: 'CITY_ONLY',
    label: 'City Only',
    hint: 'Hides your street, coordinates, and neighborhood name publicly.',
  },
  {
    value: 'EXACT',
    label: 'Exact Shop / Pickup Pin',
    hint: 'Displays your exact map pin and address — best for public shops & workshops.',
  },
];

export const LocationPickerField: React.FC<LocationPickerFieldProps> = ({
  heading = 'Product Location',
  value,
  onChange,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  const hasCoordinates =
    typeof value.latitude === 'number' && typeof value.longitude === 'number';

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setGpsNotice('GPS is not supported in this browser. Click "Choose Location on Map" instead.');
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
          onChange({
            ...value,
            province: (resolved.province as ProvinceName) || getProvinceForCity(resolved.city),
            city: resolved.city as CityName,
            area: resolved.area,
            latitude: lat,
            longitude: lng,
            formattedAddress: resolved.formattedAddress,
            placeId: resolved.placeId,
          });
        } catch {
          const fallback = matchNearestPakistanLocality(lat, lng);
          onChange({
            ...value,
            province: fallback.province,
            city: fallback.city as CityName,
            area: fallback.area,
            latitude: lat,
            longitude: lng,
            formattedAddress: `Pinned near ${fallback.area}, ${fallback.city}`,
            placeId: null,
          });
        } finally {
          setLocatingGps(false);
        }
      },
      (err) => {
        setLocatingGps(false);
        setGpsNotice(
          err.code === err.PERMISSION_DENIED
            ? 'GPS permission declined — choose your location manually on the map or via City/Area.'
            : 'Unable to detect GPS coordinates right now. Choose your location manually.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleModalConfirm = (picked: PickedLocationResult) => {
    onChange({
      ...value,
      province: picked.province as ProvinceName,
      city: picked.city as CityName,
      area: picked.area,
      latitude: picked.latitude,
      longitude: picked.longitude,
      formattedAddress: picked.formattedAddress,
      placeId: picked.placeId,
    });
    setGpsNotice(null);
  };

  const activeVisOption =
    VISIBILITY_OPTIONS.find((opt) => opt.value === value.locationVisibility) ||
    VISIBILITY_OPTIONS[0];

  return (
    <div className="rounded-xl bg-[#FFF9ED] border border-[#EADBC2] p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-[#382619] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#C98A09]" />
            <span>{heading}</span>
          </p>
          <p className="text-[11px] text-[#6F5643]">
            Pin your real location for accurate nearby search results across Pakistan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-[#593B2A] hover:bg-[#3B2518] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-[#F5B82E]" />
            <span>{hasCoordinates ? 'Change Pin on Map' : 'Choose Location on Map'}</span>
          </button>

          <button
            type="button"
            onClick={handleUseCurrentGps}
            disabled={locatingGps}
            className="px-3 py-1.5 rounded-lg border border-[#D8C5A5] bg-white hover:bg-[#FFF2D6] text-[#382619] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {locatingGps ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C98A09]" />
            ) : (
              <Navigation className="w-3.5 h-3.5 text-[#C98A09]" />
            )}
            <span>{locatingGps ? 'Detecting...' : 'Use Current Location'}</span>
          </button>
        </div>
      </div>

      {gpsNotice && (
        <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-medium text-amber-900">
          {gpsNotice}
        </p>
      )}

      {hasCoordinates && (
        <div className="rounded-lg bg-white border border-[#EADBC2] px-3 py-2.5 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#1D8348]">
              Map pin saved ({formatVisibilityLabel(value.locationVisibility)})
            </p>
            <p className="text-xs text-[#382619] mt-0.5 break-words">
              {value.formattedAddress || `${value.area}, ${value.city}, ${value.province}`}
            </p>
            <p className="text-[11px] text-[#6F5643] tabular-nums mt-0.5">
              {value.latitude?.toFixed(5)}, {value.longitude?.toFixed(5)}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...value,
                latitude: null,
                longitude: null,
                formattedAddress: null,
                placeId: null,
              })
            }
            className="p-1.5 rounded-lg text-[#8A7158] hover:text-[#B42318] hover:bg-red-50 cursor-pointer shrink-0"
            title="Clear pinned coordinates"
            aria-label="Clear pinned coordinates"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <LocationSelector
        compact={true}
        province={value.province}
        onProvinceChange={(province) => onChange({ ...value, province })}
        city={value.city}
        onCityChange={(city) => onChange({ ...value, city: city as CityName })}
        area={value.area}
        onAreaChange={(area) => onChange({ ...value, area })}
      />

      {/* Privacy Mode Selector */}
      <div className="pt-2 border-t border-[#EADBC2]">
        <label className="block text-[11px] font-bold uppercase tracking-wide text-[#593B2A] mb-1 flex items-center gap-1">
          <Shield className="w-3.5 h-3.5 text-[#1D8348]" />
          <span>Public Location Privacy</span>
        </label>
        <select
          value={value.locationVisibility}
          onChange={(e) =>
            onChange({
              ...value,
              locationVisibility: e.target.value as LocationVisibility,
            })
          }
          aria-label="Public location privacy"
          className="w-full rounded-lg border border-[#D8C5A5] bg-white px-3 py-2 text-xs font-semibold text-[#382619] focus:outline-none focus:border-[#593B2A]"
        >
          {VISIBILITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-[#6F5643] mt-1">{activeVisOption.hint}</p>
      </div>

      <LocationPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={`Pick ${heading}`}
        initialLat={value.latitude}
        initialLng={value.longitude}
        initialAddress={value.formattedAddress}
        initialPlaceId={value.placeId}
        initialProvince={value.province}
        initialCity={value.city === 'All Cities' ? 'Peshawar' : value.city}
        initialArea={value.area}
        onConfirm={handleModalConfirm}
      />
    </div>
  );
};
