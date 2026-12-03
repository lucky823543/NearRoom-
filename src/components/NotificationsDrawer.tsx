import React from 'react';
import {AlertTriangle, BellRing, CalendarClock, Home, Search, Wrench, X} from 'lucide-react';
import {AppNotification} from '../types';

interface NotificationsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  pushPermission: NotificationPermission | 'unsupported';
  onRequestPushPermission: () => Promise<void>;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  isOpen,
  onClose,
  notifications,
  pushPermission,
  onRequestPushPermission,
}) => {
  if (!isOpen) return null;

  const getIcon = (type: AppNotification['type']) => {
    switch (type) {
      case 'rent_due':
        return <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
      case 'lease_renewal':
        return <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />;
      case 'search_match':
        return <Search className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />;
      case 'maintenance':
        return <Wrench className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />;
      default:
        return <Home className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
      <div className="w-full max-w-md h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Alerts &amp; Deadlines
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close alerts"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <BellRing className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>
              {pushPermission === 'granted'
                ? 'Push alerts active for new rooms & lease renewals'
                : 'Enable instant browser push alerts'}
            </span>
          </div>
          {pushPermission !== 'granted' && pushPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={() => void onRequestPushPermission()}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-600 text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
            >
              Enable Push
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {notifications.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No urgent alerts right now
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Save a search filter or book a room to receive automated rent due dates, lease renewal alerts, and matching listings across India.
              </p>
            </div>
          ) : (
            notifications.map((note) => (
              <div key={note.id} className="p-4 flex items-start gap-3">
                <div className="mt-0.5">{getIcon(note.type)}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {note.title}
                    </p>
                    {note.urgent && (
                      <span className="text-[11px] font-semibold text-red-600 dark:text-red-400 shrink-0">
                        Urgent
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {note.body}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                    {note.timestamp}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
