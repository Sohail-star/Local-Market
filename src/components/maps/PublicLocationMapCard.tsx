import React, { useEffect, useState } from 'react';
import { AdvancedMarker, Map as GoogleMap, Pin } from '@vis.gl/react-google-maps';
import {
  Compass,
  ExternalLink,
  MapPin,
  Navigation,
  Shield,
  Wrench,
  X,
} from 'lucide-react';
import type { LocationVisibility, ServiceCoverageMode } from '../../types/marketplace';
import {
  buildGoogleMapsExternalUrl,
  formatCoverageModeLabel,
  formatVisibilityLabel,
  getCityCenterCoords,
} from '../../utils/locationUtils';
import { useGoogleMapsConfig } from './GoogleMapsProvider';

export interface PublicLocationMapCardProps {
  title: string;
  area: string;
  city: string;
  province: string;
  latitude?: number | null;
  longitude?: number | null;
  formattedAddress?: string | null;
  locationVisibility?: LocationVisibility;
  approximateRadiusKm?: number | null;
  distanceKm?: number | null;
  coverageMode?: ServiceCoverageMode;
  serviceRadiusKm?: number | null;
  serviceAreas?: string[];
  entityType: 'product' | 'service';
}

export const PublicLocationMapCard: React.FC<PublicLocationMapCardProps> = ({
  title,
  area,
  city,
  province,
  latitude,
  longitude,
  formattedAddress,
  locationVisibility,
  approximateRadiusKm,
  distanceKm,
  coverageMode,
  serviceRadiusKm,
  serviceAreas,
  entityType,
}) => {
  const { hasApiKey, mapId, quotaExceeded } = useGoogleMapsConfig();
  const [mapModalOpen, setMapModalOpen] = useState(false);

  useEffect(() => {
    if (!mapModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMapModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mapModalOpen]);

  const vis: LocationVisibility = locationVisibility || 'AREA_ONLY';
  const hasVisibleCoords =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const cityCenter = getCityCenterCoords(city);
  const mapCenter = hasVisibleCoords
    ? { lat: latitude as number, lng: longitude as number }
    : cityCenter;
  const mapZoom =
    vis === 'EXACT' && hasVisibleCoords
      ? 16
      : vis === 'APPROXIMATE' && hasVisibleCoords
        ? 14
        : vis === 'CITY_ONLY'
          ? 12
          : 13;

  const publicLocationSummary =
    vis === 'CITY_ONLY'
      ? `${city}, ${province}`
      : vis === 'EXACT' && formattedAddress
        ? formattedAddress
        : `${area}, ${city}, ${province}`;

  const externalMapsUrl = buildGoogleMapsExternalUrl({
    latitude: vis === 'EXACT' ? latitude : null,
    longitude: vis === 'EXACT' ? longitude : null,
    area,
    city,
    province,
    locationVisibility: vis,
  });

  const privacyHint =
    vis === 'EXACT'
      ? 'Exact verified map pin shared by the lister.'
      : vis === 'APPROXIMATE'
        ? `Approximate neighborhood zone (~${Math.round((approximateRadiusKm || 0.5) * 1000)}m) shown to protect privacy.`
        : vis === 'CITY_ONLY'
          ? 'City-only privacy selected; street address and exact pin remain private.'
          : 'Neighborhood/area shown; exact street pin stays private.';

  return (
    <>
      <div className="rounded-xl bg-[#FFF9ED] border border-[#EADBC2] p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-[#382619] inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#C98A09] shrink-0" />
                <span>{entityType === 'service' ? 'Service Location & Coverage' : 'Item Location'}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#EADBC2] text-[10px] font-bold text-[#593B2A]">
                <Shield className="w-3 h-3 text-[#1D8348]" />
                <span>{formatVisibilityLabel(vis)}</span>
              </span>
              {typeof distanceKm === 'number' && Number.isFinite(distanceKm) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1D8348] text-white text-[10px] font-bold tabular-nums">
                  <Navigation className="w-3 h-3" />
                  <span>{distanceKm.toFixed(1)} km away</span>
                </span>
              )}
            </div>

            <p className="font-semibold text-[#382619] break-words">{publicLocationSummary}</p>
            <p className="text-[11px] text-[#6F5643]">{privacyHint}</p>
          </div>
        </div>

        {entityType === 'service' && (
          <div className="pt-2.5 border-t border-[#EADBC2] space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 font-bold text-[#593B2A] bg-white border border-[#EADBC2] px-2.5 py-1 rounded-md">
                <Wrench className="w-3 h-3 text-[#C98A09]" />
                <span>{formatCoverageModeLabel(coverageMode)}</span>
              </span>
              {typeof serviceRadiusKm === 'number' && serviceRadiusKm > 0 && (
                <span className="inline-flex items-center gap-1 font-bold text-[#1D8348] bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md tabular-nums">
                  <Compass className="w-3 h-3" />
                  <span>Covers within {serviceRadiusKm} km</span>
                </span>
              )}
            </div>

            {serviceAreas && serviceAreas.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {serviceAreas.map((areaItem) => (
                  <span
                    key={areaItem}
                    className="bg-white border border-[#EADBC2] text-[#382619] px-2 py-0.5 rounded-md text-[11px] font-medium"
                  >
                    {areaItem}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setMapModalOpen(true)}
            className="px-3.5 py-2 rounded-lg bg-[#593B2A] hover:bg-[#3B2518] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <MapPin className="w-3.5 h-3.5 text-[#F5B82E]" />
            <span>View on Map</span>
          </button>

          <a
            href={externalMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-lg border border-[#D8C5A5] bg-white hover:bg-[#FFF2D6] text-[#382619] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#593B2A]" />
            <span>Open in Google Maps</span>
          </a>
        </div>
      </div>

      {mapModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Location map for ${title}`}
          onClick={() => setMapModalOpen(false)}
        >
          <div
            className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-2xl border border-[#EADBC2]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 bg-[#593B2A] text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold truncate">{title}</h2>
                <p className="text-[11px] text-[#F7DC94] truncate">{publicLocationSummary}</p>
              </div>
              <button
                type="button"
                onClick={() => setMapModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Close map viewer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="rounded-xl bg-[#FFF9ED] border border-[#EADBC2] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-[#382619] font-medium">
                  <Shield className="w-4 h-4 text-[#1D8348] shrink-0" />
                  <span>{privacyHint}</span>
                </div>
                {typeof distanceKm === 'number' && Number.isFinite(distanceKm) && (
                  <span className="font-bold text-[#1D8348] tabular-nums">
                    {distanceKm.toFixed(1)} km from you
                  </span>
                )}
              </div>

              {hasApiKey && !quotaExceeded ? (
                <div className="h-[320px] sm:h-[380px] w-full rounded-xl overflow-hidden border border-[#EADBC2] bg-[#FFF9ED]">
                  <GoogleMap
                    mapId={mapId}
                    defaultCenter={mapCenter}
                    defaultZoom={mapZoom}
                    gestureHandling="greedy"
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  >
                    <AdvancedMarker position={mapCenter} title={publicLocationSummary}>
                      <Pin
                        background={vis === 'EXACT' ? '#F5B82E' : '#FFF4D6'}
                        borderColor="#593B2A"
                        glyphColor="#593B2A"
                        scale={vis === 'EXACT' ? 1.15 : 1}
                      />
                    </AdvancedMarker>
                  </GoogleMap>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#D8C5A5] bg-[#FFF9ED] p-6 text-center space-y-2">
                  <MapPin className="w-7 h-7 text-[#C98A09] mx-auto" />
                  <p className="text-xs font-bold text-[#382619]">{publicLocationSummary}</p>
                  <p className="text-[11px] text-[#6F5643]">
                    Inline map tiles are currently unavailable. Use &ldquo;Open in Google Maps&rdquo; below to view this location.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <a
                  href={externalMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-[#F5B82E] hover:bg-[#E5A71D] text-[#382619] text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in Google Maps</span>
                </a>
                <button
                  type="button"
                  onClick={() => setMapModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#D8C5A5] bg-white text-xs font-bold text-[#593B2A] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
