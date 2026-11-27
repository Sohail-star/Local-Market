import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  CheckCircle2,
  Compass,
  Layers,
  Loader2,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { ProvinceName } from '../../data/locations';
import { getProvinceForCity } from '../../data/locations';
import { apiReverseGeocodeLocation } from '../../services/marketplaceApi';
import {
  getCityCenterCoords,
  matchNearestPakistanLocality,
  parseGoogleAddressComponents,
} from '../../utils/locationUtils';
import { LocationSelector } from '../LocationSelector';
import { useGoogleMapsConfig } from './GoogleMapsProvider';

export interface PickedLocationResult {
  latitude: number;
  longitude: number;
  formattedAddress: string;
  placeId: string | null;
  province: string;
  city: string;
  area: string;
}

interface LocationPickerModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  initialLat?: number | null;
  initialLng?: number | null;
  initialAddress?: string | null;
  initialPlaceId?: string | null;
  initialProvince?: string;
  initialCity?: string;
  initialArea?: string;
  onConfirm: (result: PickedLocationResult) => void;
}

interface MapCameraControllerProps {
  panRequest: { lat: number; lng: number; zoom?: number; seq: number } | null;
  onZoomStateChange: (zoom: number) => void;
}

const MapCameraController: React.FC<MapCameraControllerProps> = ({
  panRequest,
  onZoomStateChange,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!map || !panRequest) return;
    map.panTo({ lat: panRequest.lat, lng: panRequest.lng });
    if (typeof panRequest.zoom === 'number') {
      map.setZoom(panRequest.zoom);
    }
  }, [map, panRequest]);

  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('zoom_changed', () => {
      const z = map.getZoom();
      if (typeof z === 'number') onZoomStateChange(z);
    });
    return () => {
      listener.remove();
    };
  }, [map, onZoomStateChange]);

  return null;
};

interface PlacesSearchBarProps {
  onSelectPlace: (place: google.maps.places.Place) => void;
  onError: (msg: string) => void;
}

const PlacesSearchBar: React.FC<PlacesSearchBarProps> = ({ onSelectPlace, onError }) => {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [selecting, setSelecting] = useState(false);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    setSuggestions([]);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!placesLib || trimmed.length < 2) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new AutocompleteSessionToken();
        }
        setSearching(true);
        const res = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: sessionTokenRef.current,
          includedRegionCodes: ['pk'],
        });
        if (!cancelled) {
          setSuggestions(res.suggestions || []);
        }
      } catch (err) {
        if (!cancelled) {
          const text = String(err);
          if (
            text.includes('429') ||
            text.includes('RESOURCE_EXHAUSTED') ||
            text.includes('OVER_QUERY_LIMIT')
          ) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setSuggestions([]);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, query]);

  const handleChooseSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!suggestion.placePrediction) return;
    setSelecting(true);
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'addressComponents',
          'viewport',
        ],
      });
      setQuery(place.formattedAddress || suggestion.placePrediction.text.text || '');
      resetSession();
      onSelectPlace(place);
    } catch (err) {
      const text = String(err);
      if (
        text.includes('429') ||
        text.includes('RESOURCE_EXHAUSTED') ||
        text.includes('OVER_QUERY_LIMIT')
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      onError('Could not load details for the selected place. You can click directly on the map instead.');
    } finally {
      setSelecting(false);
    }
  };

  return (
    <div className="relative flex-1">
      <Search className="w-4 h-4 text-[#593B2A] absolute left-3 top-2.5 pointer-events-none" />
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search address, market, sector, or landmark in Pakistan..."
        aria-label="Search location or address on Google Maps"
        className="w-full rounded-xl border border-[#D8C5A5] bg-[#FFF9ED] pl-9 pr-9 py-2 text-xs sm:text-sm text-[#382619] focus:outline-none focus:border-[#593B2A]"
      />
      {(searching || selecting) && (
        <Loader2 className="w-4 h-4 text-[#C98A09] animate-spin absolute right-3 top-2.5" />
      )}
      {!searching && !selecting && query && (
        <button
          type="button"
          onClick={() => {
            setQuery('');
            resetSession();
          }}
          aria-label="Clear location search"
          className="absolute right-2.5 top-2 p-0.5 text-[#8A7158] hover:text-[#382619] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      {suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white rounded-xl border border-[#EADBC2] shadow-xl max-h-56 overflow-y-auto divide-y divide-[#F5EBDC]">
          {suggestions.map((suggestion, index) => {
            const label = suggestion.placePrediction?.text.text || '';
            if (!label) return null;
            return (
              <li key={`${label}-${index}`}>
                <button
                  type="button"
                  onClick={() => void handleChooseSuggestion(suggestion)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-[#FFF9ED] text-xs text-[#382619] flex items-start gap-2 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#C98A09] shrink-0 mt-0.5" />
                  <span className="line-clamp-2 font-medium">{label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export const LocationPickerModal: React.FC<LocationPickerModalProps> = ({
  open,
  onClose,
  title = 'Choose Location on Google Maps',
  initialLat,
  initialLng,
  initialAddress,
  initialPlaceId,
  initialProvince,
  initialCity = 'Peshawar',
  initialArea = 'University Road',
  onConfirm,
}) => {
  const { hasApiKey, mapId, quotaExceeded } = useGoogleMapsConfig();

  const initialCenter =
    typeof initialLat === 'number' && typeof initialLng === 'number'
      ? { lat: initialLat, lng: initialLng }
      : getCityCenterCoords(initialCity);

  const [pinCoords, setPinCoords] = useState<{ lat: number; lng: number }>(initialCenter);
  const [panRequest, setPanRequest] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq: number;
  } | null>(null);
  const [zoom, setZoom] = useState<number>(
    typeof initialLat === 'number' && typeof initialLng === 'number' ? 16 : 13
  );
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [formattedAddress, setFormattedAddress] = useState<string>(initialAddress || '');
  const [placeId, setPlaceId] = useState<string | null>(initialPlaceId || null);
  const [province, setProvince] = useState<ProvinceName>(
    (initialProvince as ProvinceName) || getProvinceForCity(initialCity)
  );
  const [city, setCity] = useState<string>(initialCity || 'Peshawar');
  const [area, setArea] = useState<string>(initialArea || 'University Road');
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const center =
      typeof initialLat === 'number' && typeof initialLng === 'number'
        ? { lat: initialLat, lng: initialLng }
        : getCityCenterCoords(initialCity);
    setPinCoords(center);
    setZoom(typeof initialLat === 'number' && typeof initialLng === 'number' ? 16 : 13);
    setPanRequest({ lat: center.lat, lng: center.lng, zoom: typeof initialLat === 'number' ? 16 : 13, seq: Date.now() });
    setFormattedAddress(initialAddress || '');
    setPlaceId(initialPlaceId || null);
    setProvince((initialProvince as ProvinceName) || getProvinceForCity(initialCity || 'Peshawar'));
    setCity(initialCity || 'Peshawar');
    setArea(initialArea || 'University Road');
    setStatusNote(null);
  }, [open, initialLat, initialLng, initialAddress, initialPlaceId, initialProvince, initialCity, initialArea]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const reverseLookupCoords = useCallback(async (lat: number, lng: number) => {
    setResolvingAddress(true);
    setStatusNote(null);
    try {
      const resolved = await apiReverseGeocodeLocation(lat, lng);
      setFormattedAddress(resolved.formattedAddress);
      setPlaceId(resolved.placeId);
      setProvince((resolved.province as ProvinceName) || getProvinceForCity(resolved.city));
      setCity(resolved.city);
      setArea(resolved.area);
    } catch (err) {
      const fallback = matchNearestPakistanLocality(lat, lng);
      setFormattedAddress(
        `Pinned near ${fallback.area}, ${fallback.city} (${lat.toFixed(5)}, ${lng.toFixed(5)})`
      );
      setPlaceId(null);
      setProvince(fallback.province);
      setCity(fallback.city);
      setArea(fallback.area);
      setStatusNote(
        err instanceof Error
          ? err.message
          : 'Could not look up street address automatically; coordinates were still saved.'
      );
    } finally {
      setResolvingAddress(false);
    }
  }, []);

  const handlePinMove = useCallback(
    (lat: number, lng: number, shouldPan = false, nextZoom?: number) => {
      setPinCoords({ lat, lng });
      if (shouldPan) {
        setPanRequest({ lat, lng, zoom: nextZoom, seq: Date.now() });
      }
      void reverseLookupCoords(lat, lng);
    },
    [reverseLookupCoords]
  );

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setStatusNote(
        'Your browser does not support GPS location. Pick your location directly on the map or choose your city below.'
      );
      return;
    }
    setLocatingGps(true);
    setStatusNote(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setZoom(16);
        handlePinMove(lat, lng, true, 16);
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setStatusNote(
            'Location permission was declined. That is completely optional — move the map pin or search an address instead.'
          );
        } else {
          setStatusNote(
            'Current location is currently unavailable. Please move the map pin or select your city/area manually.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handlePlaceSelected = (place: google.maps.places.Place) => {
    const loc = place.location;
    if (!loc) return;
    const lat = loc.lat();
    const lng = loc.lng();
    const parsed = parseGoogleAddressComponents(place.addressComponents, lat, lng);
    setPinCoords({ lat, lng });
    setZoom(16);
    setPanRequest({ lat, lng, zoom: 16, seq: Date.now() });
    setFormattedAddress(
      place.formattedAddress || `${parsed.area}, ${parsed.city}, ${parsed.province}`
    );
    setPlaceId(place.id || null);
    setProvince(parsed.province);
    setCity(parsed.city);
    setArea(parsed.area);
    setStatusNote(null);
  };

  const handleConfirm = () => {
    const safeCity = city === 'All Cities' ? 'Peshawar' : city;
    const safeProvince =
      province === 'All Provinces' ? getProvinceForCity(safeCity) : province;
    const safeArea = area === 'All Areas' || !area.trim() ? safeCity : area.trim();
    const finalAddress =
      formattedAddress.trim() || `${safeArea}, ${safeCity}, ${safeProvince}`;

    onConfirm({
      latitude: Number(pinCoords.lat.toFixed(6)),
      longitude: Number(pinCoords.lng.toFixed(6)),
      formattedAddress: finalAddress,
      placeId,
      province: safeProvince,
      city: safeCity,
      area: safeArea,
    });
    onClose();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-3xl h-[94vh] sm:h-auto sm:max-h-[92vh] rounded-t-2xl sm:rounded-2xl shadow-2xl border border-[#EADBC2] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#593B2A] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-5 h-5 text-[#F5B82E] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold truncate">{title}</h2>
              <p className="text-[11px] text-[#F7DC94] truncate">
                Tap map, drag the pin, search a place, or optionally use your current GPS location
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close location picker"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {/* Search + Optional GPS Bar */}
          <div className="flex flex-col sm:flex-row gap-2">
            {hasApiKey && !quotaExceeded ? (
              <PlacesSearchBar
                onSelectPlace={handlePlaceSelected}
                onError={(msg) => setStatusNote(msg)}
              />
            ) : (
              <div className="flex-1 rounded-xl border border-[#D8C5A5] bg-[#FFF9ED] px-3 py-2 text-xs text-[#6F5643] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#C98A09] shrink-0" />
                <span>Select Province, City, and Area below or use GPS coordinates.</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={locatingGps}
              className="px-3.5 py-2 rounded-xl bg-[#F5B82E] hover:bg-[#E5A71D] disabled:opacity-60 text-[#382619] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
            >
              {locatingGps ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Navigation className="w-3.5 h-3.5" />
              )}
              <span>{locatingGps ? 'Locating...' : 'Use My Current Location'}</span>
            </button>
          </div>

          {statusNote && (
            <p className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-medium text-amber-900">
              {statusNote}
            </p>
          )}

          {/* Interactive Google Map Canvas */}
          {hasApiKey && !quotaExceeded ? (
            <div className="relative h-[300px] sm:h-[360px] w-full rounded-2xl overflow-hidden border border-[#EADBC2] bg-[#FFF9ED]">
              <GoogleMap
                mapId={mapId}
                defaultCenter={initialCenter}
                defaultZoom={zoom}
                mapTypeId={mapTypeId}
                gestureHandling="greedy"
                disableDefaultUI={true}
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                onClick={(event) => {
                  const latLng = event.detail.latLng;
                  if (latLng) {
                    handlePinMove(latLng.lat, latLng.lng, false);
                  }
                }}
              >
                <MapCameraController
                  panRequest={panRequest}
                  onZoomStateChange={(z) => setZoom(z)}
                />
                <AdvancedMarker
                  position={pinCoords}
                  draggable={true}
                  title="Drag to adjust exact location"
                  onDragEnd={(event) => {
                    const latLng = event.latLng;
                    if (latLng) {
                      handlePinMove(latLng.lat(), latLng.lng(), false);
                    }
                  }}
                >
                  <Pin
                    background="#F5B82E"
                    borderColor="#593B2A"
                    glyphColor="#593B2A"
                    scale={1.15}
                  />
                </AdvancedMarker>
              </GoogleMap>

              {/* Floating Map Controls: Map/Satellite, Zoom +/-, Recenter */}
              <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => setMapTypeId((t) => (t === 'roadmap' ? 'hybrid' : 'roadmap'))}
                  className="px-2.5 py-1.5 rounded-lg bg-white/95 hover:bg-white border border-[#EADBC2] shadow-sm text-[11px] font-bold text-[#382619] inline-flex items-center gap-1 cursor-pointer"
                  title="Toggle Map / Satellite view"
                >
                  <Layers className="w-3.5 h-3.5 text-[#593B2A]" />
                  <span>{mapTypeId === 'roadmap' ? 'Satellite' : 'Map'}</span>
                </button>

                <div className="bg-white/95 border border-[#EADBC2] rounded-lg shadow-sm flex flex-col overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(20, zoom + 1);
                      setZoom(next);
                      setPanRequest({ lat: pinCoords.lat, lng: pinCoords.lng, zoom: next, seq: Date.now() });
                    }}
                    aria-label="Zoom in"
                    className="w-9 h-9 flex items-center justify-center hover:bg-[#FFF9ED] text-[#382619] border-b border-[#F0E3CC] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(5, zoom - 1);
                      setZoom(next);
                      setPanRequest({ lat: pinCoords.lat, lng: pinCoords.lng, zoom: next, seq: Date.now() });
                    }}
                    aria-label="Zoom out"
                    className="w-9 h-9 flex items-center justify-center hover:bg-[#FFF9ED] text-[#382619] cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setPanRequest({
                      lat: pinCoords.lat,
                      lng: pinCoords.lng,
                      zoom: Math.max(zoom, 15),
                      seq: Date.now(),
                    })
                  }
                  aria-label="Center map on pin"
                  title="Center map on selected pin"
                  className="w-9 h-9 rounded-lg bg-white/95 hover:bg-white border border-[#EADBC2] shadow-sm flex items-center justify-center text-[#593B2A] cursor-pointer"
                >
                  <Compass className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#D8C5A5] bg-[#FFF9ED] p-5 text-center space-y-1.5">
              <MapPin className="w-7 h-7 text-[#C98A09] mx-auto" />
              <p className="text-xs font-bold text-[#382619]">
                Interactive map preview unavailable right now
              </p>
              <p className="text-[11px] text-[#6F5643]">
                You can still use GPS or choose your Province, City, and Area below to save your location.
              </p>
            </div>
          )}

          {/* Selected Location Preview */}
          <div className="rounded-xl bg-[#FFF9ED] border border-[#EADBC2] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#593B2A] flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1D8348]" />
                  <span>Selected Location Preview</span>
                  {resolvingAddress && (
                    <span className="text-[10px] font-semibold text-[#C98A09]">
                      Updating address...
                    </span>
                  )}
                </p>
                <p className="text-xs font-bold text-[#382619] mt-1 break-words">
                  {formattedAddress || `${area}, ${city}, ${province}`}
                </p>
                <p className="text-[11px] text-[#6F5643] tabular-nums mt-0.5">
                  Lat: {pinCoords.lat.toFixed(5)} · Lng: {pinCoords.lng.toFixed(5)}
                </p>
              </div>
            </div>

            {/* Editable Province / City / Area refinement */}
            <LocationSelector
              compact={true}
              province={province}
              onProvinceChange={setProvince}
              city={city}
              onCityChange={(nextCity) => {
                setCity(nextCity);
                if (nextCity !== 'All Cities') {
                  const center = getCityCenterCoords(nextCity);
                  setPinCoords(center);
                  setZoom(13);
                  setPanRequest({ lat: center.lat, lng: center.lng, zoom: 13, seq: Date.now() });
                }
              }}
              area={area}
              onAreaChange={setArea}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-[#EADBC2] bg-[#FFF9ED] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#D8C5A5] bg-white text-xs font-bold text-[#593B2A] hover:bg-[#FFF9ED] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-5 py-2 rounded-xl bg-[#593B2A] hover:bg-[#3B2518] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-[#F5B82E]" />
            <span>Confirm Location</span>
          </button>
        </div>
      </div>
    </div>
  );
};
