import React from 'react';
import {CalendarCheck, Home, MessageSquare, Search} from 'lucide-react';
import {useLanguage} from '../i18n/LanguageContext';

export type RenterBottomTab = 'home' | 'booking' | 'search' | 'chat';

interface RenterBottomNavProps {
  activeItem: RenterBottomTab;
  unreadChatsCount?: number;
  onSelectHome: () => void;
  onSelectBooking: () => void;
  onSelectSearch: () => void;
  onSelectChat: () => void;
}

export const RenterBottomNav: React.FC<RenterBottomNavProps> = ({
  activeItem,
  unreadChatsCount = 0,
  onSelectHome,
  onSelectBooking,
  onSelectSearch,
  onSelectChat,
}) => {
  const {t} = useLanguage();
  const items: {
    id: RenterBottomTab;
    label: string;
    icon: React.ComponentType<{className?: string}>;
    onClick: () => void;
    badgeCount?: number;
  }[] = [
    {id: 'home', label: t('bottomHome'), icon: Home, onClick: onSelectHome},
    {id: 'booking', label: t('bottomBooking'), icon: CalendarCheck, onClick: onSelectBooking},
    {id: 'search', label: t('bottomSearch'), icon: Search, onClick: onSelectSearch},
    {
      id: 'chat',
      label: t('bottomChat'),
      icon: MessageSquare,
      onClick: onSelectChat,
      badgeCount: unreadChatsCount,
    },
  ];

  return (
    <nav
      aria-label="Renter quick navigation"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-teal-900/15 dark:border-teal-500/20 bg-white/95 dark:bg-[#0B171A]/95 backdrop-blur-md shadow-[0_-4px_16px_rgba(15,23,42,0.06)]"
    >
      <div className="max-w-lg mx-auto grid grid-cols-4 h-16 px-2">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeItem === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`relative flex flex-col items-center justify-center gap-1 rounded-xl my-1 transition-colors ${
                isActive
                  ? 'text-[#00897B] dark:text-teal-400 bg-teal-50/80 dark:bg-teal-950/50 font-semibold'
                  : 'text-[#1E293B]/75 dark:text-slate-400 hover:text-[#00897B] dark:hover:text-teal-300'
              }`}
            >
              <span className="relative">
                <Icon className="w-5 h-5" />
                {Boolean(item.badgeCount && item.badgeCount > 0) && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#F97316]"
                  />
                )}
              </span>
              <span className="text-[11px] leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
