import React, {useState} from 'react';
import {Bookmark, Building2, MessageSquare, ShieldCheck, Star} from 'lucide-react';
import {RoomListing} from '../types';
import {useLanguage} from '../i18n/LanguageContext';

interface RoomCardProps {
  room: RoomListing;
  distanceKm?: number | null;
  isSaved: boolean;
  onToggleSave: (roomId: string) => void;
  onSelectRoom: (room: RoomListing) => void;
  onStartChat: (room: RoomListing) => void;
}

export const RoomCard: React.FC<RoomCardProps> = ({
  room,
  distanceKm,
  isSaved,
  onToggleSave,
  onSelectRoom,
  onStartChat,
}) => {
  const {t} = useLanguage();
  const [imgFailed, setImgFailed] = useState(false);
  const coverImage = room.photoUrls[0];

  return (
    <article className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 flex flex-col">
      <div
        className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden cursor-pointer"
        onClick={() => onSelectRoom(room)}
      >
        {coverImage && !imgFailed ? (
          <img
            src={coverImage}
            alt={room.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 p-4 text-center">
            <Building2 className="w-8 h-8 text-teal-600 dark:text-teal-400 mb-2" />
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {room.area}
            </span>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/35 to-transparent pointer-events-none" />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(room.id);
          }}
          aria-label={isSaved ? 'Remove from saved rooms' : 'Save room for offline access'}
          className="absolute top-3 right-3 p-2 rounded-lg bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-900 transition-colors"
        >
          <Bookmark
            className={`w-4 h-4 ${isSaved ? 'fill-teal-600 text-teal-600 dark:fill-teal-400 dark:text-teal-400' : ''}`}
          />
        </button>

        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between text-white">
          <div className="font-mono tabular-nums">
            <span className="text-lg font-semibold">
              ₹{room.monthlyRent.toLocaleString('en-IN')}
            </span>
            <span className="text-xs text-slate-200">{t('perMonth')}</span>
          </div>
          {room.status !== 'available' && (
            <span className="text-xs font-medium text-amber-200">
              {room.status === 'booked' ? t('booked') : t('maintenance')}
            </span>
          )}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">
              {room.area} · {room.roomType}
            </span>
            {room.verified && (
              <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400 shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" />
                {t('verified')}
              </span>
            )}
          </div>

          <h3
            onClick={() => onSelectRoom(room)}
            className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 cursor-pointer hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
          >
            {room.title}
          </h3>

          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 truncate">
            {t('near')} {room.nearbyTechPark}
            {typeof distanceKm === 'number' ? ` · ${distanceKm} ${t('kmFromYou')}` : ''}
          </p>

          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 truncate">
            {room.amenities.slice(0, 4).join(' · ')}
          </p>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
            <span className="font-mono tabular-nums font-medium">
              {room.ratingAvg.toFixed(1)}
            </span>
            <span className="text-slate-400 dark:text-slate-500">
              ({room.ratingCount}) · {room.genderPreference}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onStartChat(room)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              {t('bottomChat')}
            </button>
            <button
              type="button"
              onClick={() => onSelectRoom(room)}
              className="rounded-lg bg-slate-900 dark:bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-teal-500 transition-colors whitespace-nowrap"
            >
              {t('details')}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
