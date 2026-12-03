import React, {useEffect, useState} from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import {ExternalLink, LocateFixed, MapPin, Navigation} from 'lucide-react';
import {getDistanceKm} from '../data/puneRooms';
import {RoomListing} from '../types';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

function MapCameraSync({
  center,
  zoom,
}: {
  center: {lat: number; lng: number};
  zoom?: number;
}) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    map.panTo(center);
    if (typeof zoom === 'number') {
      map.setZoom(zoom);
    }
  }, [map, center.lat, center.lng, zoom]);
  return null;
}

export function buildGoogleMapsSearchUrl(lat: number, lng: number, label?: string): string {
  const q = `${lat.toFixed(6)},${lng.toFixed(6)}`;
  const url = new URL('https://www.google.com/maps/search/');
  url.searchParams.set('api', '1');
  url.searchParams.set('query', label ? `${q}` : q);
  return url.toString();
}

export function buildGoogleMapsDirectionsUrl(
  destLat: number,
  destLng: number,
  origin?: {lat: number; lng: number} | null
): string {
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('destination', `${destLat.toFixed(6)},${destLng.toFixed(6)}`);
  if (origin) {
    url.searchParams.set('origin', `${origin.lat.toFixed(6)},${origin.lng.toFixed(6)}`);
  }
  url.searchParams.set('travelmode', 'driving');
  return url.toString();
}

interface PropertyLocationMapProps {
  lat: number;
  lng: number;
  title: string;
  address?: string;
  interactivePin?: boolean;
  onPinChange?: (coords: {lat: number; lng: number}) => void;
  userLiveCoords?: {lat: number; lng: number} | null;
  mapsQuotaExceeded?: boolean;
  heightClassName?: string;
  zoom?: number;
}

export const PropertyLocationMap: React.FC<PropertyLocationMapProps> = ({
  lat,
  lng,
  title,
  address,
  interactivePin = false,
  onPinChange,
  userLiveCoords = null,
  mapsQuotaExceeded = false,
  heightClassName = 'h-64 sm:h-72',
  zoom = 15,
}) => {
  const [showInfo, setShowInfo] = useState(false);
  const canUseSdk = Boolean(MAPS_API_KEY) && !mapsQuotaExceeded;

  const embedUrl = `https://maps.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}&z=${zoom}&output=embed`;
  const mapsSearchUrl = buildGoogleMapsSearchUrl(lat, lng, title);
  const directionsUrl = buildGoogleMapsDirectionsUrl(lat, lng, userLiveCoords);
  const liveDistKm = userLiveCoords
    ? getDistanceKm(userLiveCoords.lat, userLiveCoords.lng, lat, lng)
    : null;

  return (
    <div className="space-y-2.5">
      <div
        className={`relative w-full ${heightClassName} rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800`}
      >
        {canUseSdk ? (
          <APIProvider
            apiKey={MAPS_API_KEY}
            libraries={['marker']}
            language="en"
            region="IN"
          >
            <GoogleMap
              defaultCenter={{lat, lng}}
              defaultZoom={zoom}
              mapId="DEMO_MAP_ID"
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={false}
              fullscreenControl
              internalUsageAttributionIds={ATTRIBUTION_IDS}
              onClick={(ev) => {
                if (!interactivePin || !onPinChange || !ev.detail.latLng) return;
                onPinChange({
                  lat: Number(ev.detail.latLng.lat.toFixed(6)),
                  lng: Number(ev.detail.latLng.lng.toFixed(6)),
                });
              }}
              className="w-full h-full"
            >
              <MapCameraSync center={{lat, lng}} />

              <AdvancedMarker
                position={{lat, lng}}
                title={title}
                draggable={interactivePin}
                onClick={() => setShowInfo((prev) => !prev)}
                onDragEnd={(ev) => {
                  if (!interactivePin || !onPinChange || !ev.latLng) return;
                  onPinChange({
                    lat: Number(ev.latLng.lat().toFixed(6)),
                    lng: Number(ev.latLng.lng().toFixed(6)),
                  });
                }}
              >
                <Pin
                  background="#00897B"
                  borderColor="#065F46"
                  glyphColor="#FFFFFF"
                />
              </AdvancedMarker>

              {userLiveCoords && (
                <AdvancedMarker
                  position={userLiveCoords}
                  title="Your Live GPS Location"
                >
                  <div className="flex items-center justify-center">
                    <span className="w-5 h-5 rounded-full bg-blue-600 border-2 border-white shadow-md flex items-center justify-center">
                      <span className="w-2 h-2 rounded-full bg-white" />
                    </span>
                  </div>
                </AdvancedMarker>
              )}

              {showInfo && (
                <InfoWindow
                  position={{lat, lng}}
                  onCloseClick={() => setShowInfo(false)}
                >
                  <div className="p-1 max-w-[210px] space-y-1 text-slate-900">
                    <p className="text-xs font-bold leading-snug">{title}</p>
                    {address && <p className="text-[11px] text-slate-600">{address}</p>}
                    <p className="text-[10px] font-mono text-teal-700">
                      {lat.toFixed(5)}, {lng.toFixed(5)}
                    </p>
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>
          </APIProvider>
        ) : (
          <iframe
            title={`Google Map for ${title}`}
            src={embedUrl}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="w-full h-full border-0"
          />
        )}

        {interactivePin && (
          <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 rounded-lg bg-slate-900/85 px-2.5 py-1 text-[11px] font-medium text-white shadow">
            {canUseSdk
              ? 'Tap map or drag pin to adjust exact property location'
              : 'Live property preview — use GPS button above to update pin'}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
            <MapPin className="w-3.5 h-3.5 text-[#00897B] dark:text-teal-400" />
            {lat.toFixed(5)}, {lng.toFixed(5)}
          </span>
          {liveDistKm !== null && (
            <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
              <LocateFixed className="w-3 h-3" />
              {liveDistKm} km from your live GPS
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <a
            href={mapsSearchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#00897B]" />
            View on Google Maps
          </a>
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-[#00897B] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#00796B] transition-colors"
          >
            <Navigation className="w-3.5 h-3.5" />
            Directions
          </a>
        </div>
      </div>
    </div>
  );
};

interface MultiRoomGoogleMapProps {
  rooms: RoomListing[];
  center: {lat: number; lng: number};
  userCoords?: {lat: number; lng: number} | null;
  mapsQuotaExceeded?: boolean;
  onSelectRoom: (room: RoomListing) => void;
}

export const MultiRoomGoogleMap: React.FC<MultiRoomGoogleMapProps> = ({
  rooms,
  center,
  userCoords = null,
  mapsQuotaExceeded = false,
  onSelectRoom,
}) => {
  const [focusedRoom, setFocusedRoom] = useState<RoomListing | null>(rooms[0] || null);
  const canUseSdk = Boolean(MAPS_API_KEY) && !mapsQuotaExceeded;

  const activeFocus = focusedRoom || rooms[0] || null;
  const activeLat = activeFocus?.lat ?? center.lat;
  const activeLng = activeFocus?.lng ?? center.lng;

  return (
    <div className="space-y-3">
      <div className="relative w-full h-[360px] sm:h-[430px] rounded-xl overflow-hidden border border-teal-900/15 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 shadow-sm">
        {canUseSdk ? (
          <APIProvider
            apiKey={MAPS_API_KEY}
            libraries={['marker']}
            language="en"
            region="IN"
          >
            <GoogleMap
              defaultCenter={{lat: activeLat, lng: activeLng}}
              defaultZoom={12}
              mapId="DEMO_MAP_ID"
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={false}
              fullscreenControl
              internalUsageAttributionIds={ATTRIBUTION_IDS}
              className="w-full h-full"
            >
              <MapCameraSync center={{lat: activeLat, lng: activeLng}} />

              {rooms.map((room) => {
                const isSelected = activeFocus?.id === room.id;
                return (
                  <AdvancedMarker
                    key={room.id}
                    position={{lat: room.lat, lng: room.lng}}
                    title={`${room.title} — ₹${room.monthlyRent.toLocaleString('en-IN')}/mo`}
                    onClick={() => setFocusedRoom(room)}
                  >
                    <Pin
                      background={isSelected ? '#EA580C' : '#00897B'}
                      borderColor={isSelected ? '#9A3412' : '#065F46'}
                      glyphColor="#FFFFFF"
                    />
                  </AdvancedMarker>
                );
              })}

              {userCoords && (
                <AdvancedMarker position={userCoords} title="Your Live Location">
                  <div className="w-5 h-5 rounded-full bg-blue-600 border-2 border-white shadow-md flex items-center justify-center">
                    <span className="w-2 h-2 rounded-full bg-white" />
                  </div>
                </AdvancedMarker>
              )}

              {activeFocus && (
                <InfoWindow
                  position={{lat: activeFocus.lat, lng: activeFocus.lng}}
                  onCloseClick={() => setFocusedRoom(null)}
                >
                  <div className="p-1 max-w-[220px] space-y-1.5 text-slate-900">
                    <p className="text-xs font-bold leading-snug line-clamp-2">
                      {activeFocus.title}
                    </p>
                    <p className="text-[11px] text-slate-600 truncate">
                      {activeFocus.area} · {activeFocus.roomType}
                    </p>
                    <p className="text-xs font-mono font-bold text-teal-700">
                      ₹{activeFocus.monthlyRent.toLocaleString('en-IN')}/mo
                    </p>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onSelectRoom(activeFocus)}
                        className="px-2.5 py-1 rounded bg-[#00897B] text-white text-[11px] font-semibold hover:bg-[#00796B]"
                      >
                        Open Room
                      </button>
                      <a
                        href={buildGoogleMapsDirectionsUrl(
                          activeFocus.lat,
                          activeFocus.lng,
                          userCoords
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 rounded border border-slate-300 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Directions
                      </a>
                    </div>
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>
          </APIProvider>
        ) : (
          <iframe
            title="NearRoom Live Google Map"
            src={`https://maps.google.com/maps?q=${activeLat.toFixed(6)},${activeLng.toFixed(6)}&z=14&output=embed`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="w-full h-full border-0"
          />
        )}
      </div>

      {/* Quick horizontal property selector synced with the map */}
      {rooms.length > 0 && (
        <div className="flex gap-2.5 overflow-x-auto pb-1">
          {rooms.map((room) => {
            const isSelected = activeFocus?.id === room.id;
            return (
              <div
                key={room.id}
                className={`min-w-[220px] max-w-[240px] rounded-xl border p-2.5 flex flex-col justify-between gap-2 shrink-0 transition-colors ${
                  isSelected
                    ? 'border-[#00897B] bg-teal-50/70 dark:bg-teal-950/40'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setFocusedRoom(room)}
                  className="text-left space-y-0.5"
                >
                  <p className="text-xs font-bold text-[#1E293B] dark:text-slate-100 line-clamp-1">
                    {room.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {room.area}
                  </p>
                  <p className="text-xs font-mono font-semibold text-[#00897B] dark:text-teal-400">
                    ₹{room.monthlyRent.toLocaleString('en-IN')}/mo
                  </p>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectRoom(room)}
                    className="flex-1 rounded-lg bg-[#00897B] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#00796B]"
                  >
                    View Details
                  </button>
                  <a
                    href={buildGoogleMapsSearchUrl(room.lat, room.lng, room.title)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Open live location in Google Maps"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
