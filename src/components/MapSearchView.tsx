import React, {useEffect, useMemo, useRef, useState} from 'react';
import {LayoutGrid, MapPin, Search, ShieldCheck, Video, X} from 'lucide-react';
import {getDistanceKm, PUNE_CENTER} from '../data/puneRooms';
import {RoomListing} from '../types';
import {MultiRoomGoogleMap} from './PropertyGoogleMap';
import {useLanguage} from '../i18n/LanguageContext';

interface MapSearchViewProps {
  rooms: RoomListing[];
  savedRoomIds?: string[];
  offlineModeView?: boolean;
  searchFocusNonce?: number;
  userCoords: {lat: number; lng: number} | null;
  onSelectRoom: (room: RoomListing) => void;
  onStartChat: (room: RoomListing) => void;
  onExitOfflineMode?: () => void;
  isOnline: boolean;
  mapsQuotaExceeded: boolean;
}

export const MapSearchView: React.FC<MapSearchViewProps> = ({
  rooms,
  savedRoomIds = [],
  offlineModeView = false,
  searchFocusNonce = 0,
  userCoords,
  onSelectRoom,
  onExitOfflineMode,
  mapsQuotaExceeded,
}) => {
  const {t} = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const focusCoords = userCoords || PUNE_CENTER;

  useEffect(() => {
    if (searchFocusNonce > 0) {
      searchInputRef.current?.focus();
      searchInputRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
    }
  }, [searchFocusNonce]);

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return rooms
      .filter((room) => {
        if (offlineModeView && !savedRoomIds.includes(room.id)) {
          return false;
        }
        if (!q) return true;
        const haystack = [
          room.title,
          room.area,
          room.nearbyTechPark,
          room.address,
          room.roomType,
          room.ownerName,
          String(room.monthlyRent),
          ...room.amenities,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .map((room) => ({
        ...room,
        distanceKm: getDistanceKm(focusCoords.lat, focusCoords.lng, room.lat, room.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [rooms, offlineModeView, savedRoomIds, searchQuery, focusCoords]);

  return (
    <div className="space-y-4">
      {/* Top Search Bar + Rooms / Google Map View Toggle */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#00897B] dark:text-teal-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('searchRoomsPlaceholder')}
            className="w-full rounded-xl border border-teal-900/15 dark:border-slate-700 bg-white/95 dark:bg-slate-900 pl-10 pr-10 py-2.5 text-sm text-[#1E293B] dark:text-slate-100 shadow-sm shadow-teal-950/5 focus:outline-2 focus:outline-[#00897B]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                searchInputRef.current?.focus();
              }}
              aria-label={t('clearSearch')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="inline-flex items-center rounded-xl border border-teal-900/15 dark:border-slate-700 bg-white/95 dark:bg-slate-900 p-1 shadow-sm self-end sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === 'grid'
                ? 'bg-[#00897B] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            {t('navRooms')}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === 'map'
                ? 'bg-[#00897B] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            {t('googleMap')}
          </button>
        </div>
      </div>

      {offlineModeView && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-teal-900/10 dark:border-slate-800 bg-white/95 dark:bg-slate-900 px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300 shadow-sm">
          <span className="font-medium">{t('savedRooms')} ({filteredRooms.length})</span>
          {onExitOfflineMode && (
            <button
              type="button"
              onClick={onExitOfflineMode}
              className="font-semibold text-[#00897B] dark:text-teal-400 hover:underline"
            >
              {t('showAllRooms')}
            </button>
          )}
        </div>
      )}

      {/* 2-Column Room Picture Grid (Desktop 3-Col) OR Interactive Google Map */}
      {filteredRooms.length === 0 ? (
        <div className="rounded-xl border border-teal-900/10 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 shadow-sm p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-[#1E293B] dark:text-slate-100">
            {t('noMatchingRooms')}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('noMatchingRoomsSub')}
          </p>
          {searchQuery.trim() !== '' && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#00897B] text-white hover:bg-[#00796B] transition-colors"
            >
              {t('clearSearch')}
            </button>
          )}
          {offlineModeView && onExitOfflineMode && (
            <button
              type="button"
              onClick={onExitOfflineMode}
              className="px-4 py-1.5 text-xs font-semibold rounded-lg border border-[#00897B] text-[#00897B] dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 transition-colors"
            >
              {t('browseAllRooms')}
            </button>
          )}
        </div>
      ) : viewMode === 'map' ? (
        <MultiRoomGoogleMap
          rooms={filteredRooms}
          center={focusCoords}
          userCoords={userCoords}
          mapsQuotaExceeded={mapsQuotaExceeded}
          onSelectRoom={onSelectRoom}
        />
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
          {filteredRooms.map((room) => (
            <button
              key={room.id}
              type="button"
              onClick={() => onSelectRoom(room)}
              className="group text-left rounded-xl border border-teal-900/10 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 shadow-sm shadow-teal-950/5 overflow-hidden hover:border-[#00897B] dark:hover:border-teal-500 hover:shadow-md transition-all flex flex-col"
            >
              <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <img
                  src={room.photoUrls[0]}
                  alt={room.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                />
              </div>

              <div className="p-3 sm:p-4 space-y-1.5 flex-1 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-[#1E293B] dark:text-slate-100">
                      ₹{room.monthlyRent.toLocaleString('en-IN')}
                      <span className="text-[11px] font-sans font-normal text-slate-500 dark:text-slate-400">
                        /mo
                      </span>
                    </span>
                    {room.verified && (
                      <ShieldCheck
                        aria-label="Verified Room"
                        className="w-4 h-4 text-[#00897B] dark:text-teal-400 shrink-0"
                      />
                    )}
                  </div>

                  <h3 className="text-xs sm:text-sm font-semibold text-[#1E293B] dark:text-slate-100 line-clamp-2 leading-snug">
                    {room.title}
                  </h3>
                </div>

                <div className="pt-1 space-y-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                  <p className="truncate">
                    {room.area} ·{' '}
                    <span className="font-mono tabular-nums text-[#00897B] dark:text-teal-400 font-medium">
                      {room.distanceKm} km
                    </span>
                  </p>
                  <p className="truncate flex items-center gap-1.5">
                    <span>{room.roomType}</span>
                    {room.videoUrl && (
                      <span className="inline-flex items-center gap-0.5 text-[#EA580C] dark:text-orange-400 font-medium">
                        · <Video className="w-3 h-3" /> {t('video')}
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
