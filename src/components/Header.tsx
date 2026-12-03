import React, {useState} from 'react';
import {
  Building2,
  Check,
  Copy,
  Heart,
  HelpCircle,
  Languages,
  Lock,
  Menu,
  Search,
  Users,
  X,
} from 'lucide-react';
import {UserProfile} from '../types';

export type ActiveTab = 'map' | 'messages' | 'bookings' | 'owner' | 'auth';
type DrawerModal = 'invite' | 'help' | 'language' | 'privacy' | null;

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  userProfile: UserProfile | null;
  isSignedInUnverified?: boolean;
  onOpenAuth: () => void;
  onOpenListProperty: () => void;
  onOpenSavedRooms: () => void;
}

const LANGUAGES = [
  'English',
  'हिन्दी (Hindi)',
  'मराठी (Marathi)',
  'বাংলা (Bengali)',
  'తెలుగు (Telugu)',
  'தமிழ் (Tamil)',
  'ગુજરાતી (Gujarati)',
  'ಕನ್ನಡ (Kannada)',
  'മലയാളം (Malayalam)',
  'ਪੰਜਾਬੀ (Punjabi)',
  'ଓଡ଼ିଆ (Odia)',
  'অসমীয়া (Assamese)',
  'اردو (Urdu)',
  'मैथिली (Maithili)',
  'संस्कृतम् (Sanskrit)',
  'कोंकणी (Konkani)',
  'नेपाली (Nepali)',
  'डोगरी (Dogri)',
  'मणिपुरी (Manipuri / Meitei)',
  'बड़ो (Bodo)',
  'संताली (Santali)',
  'कश्मीरी (Kashmiri)',
  'सिंधी (Sindhi)',
] as const;

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  userProfile,
  isSignedInUnverified = false,
  onOpenAuth,
  onOpenListProperty,
  onOpenSavedRooms,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<DrawerModal>(null);
  const [selectedLang, setSelectedLang] = useState<string>(() => {
    if (typeof window === 'undefined') return 'English';
    return window.localStorage.getItem('nearroom_lang') || 'English';
  });
  const [langSearch, setLangSearch] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);

  const navItems: {id: ActiveTab; label: string}[] = [
    {id: 'map', label: 'Rooms'},
    {id: 'messages', label: 'Messages'},
    {id: 'bookings', label: 'Bookings'},
  ];

  const handleSelectListProperty = () => {
    setMenuOpen(false);
    onOpenListProperty();
  };

  const handleSelectSavedRooms = () => {
    setMenuOpen(false);
    onOpenSavedRooms();
  };

  const handleCopyInvite = async () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.origin : 'https://nearroom.app';
    try {
      await navigator.clipboard.writeText(
        `Find verified rooms & zero-brokerage stays on NearRoom: ${shareUrl}`
      );
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      setCopiedInvite(false);
    }
  };

  const handlePickLanguage = (lang: string) => {
    setSelectedLang(lang);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('nearroom_lang', lang);
    }
    setLangSearch('');
    setActiveModal(null);
  };

  const filteredLanguages = LANGUAGES.filter((lang) =>
    lang.toLowerCase().includes(langSearch.trim().toLowerCase())
  );

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-teal-900/10 dark:border-teal-500/15 bg-white/90 dark:bg-[#0B171A]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: 3-line Menu button + NearRoom logo */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-teal-900/15 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-[#1E293B] dark:text-slate-100 hover:bg-teal-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('map')}
              className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00897B] rounded"
            >
              <img
                src="/assets/aistudio/1795967660568_6349e5a6.png"
                alt="NearRoom logo"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover shrink-0 shadow-sm shadow-teal-950/10"
              />
              <span>
                <span className="text-[#00897B] dark:text-teal-400">Near</span>
                <span className="text-[#1E293B] dark:text-slate-100">Room</span>
              </span>
            </button>
          </div>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav className="hidden md:flex items-center gap-6">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    isActive
                      ? 'border-[#00897B] text-[#00897B] dark:text-teal-400 font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-[#1E293B] dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenAuth}
              className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-sm ${
                activeTab === 'auth'
                  ? 'bg-[#00897B] text-white'
                  : 'bg-[#1E293B] dark:bg-[#00897B] text-white hover:bg-slate-800 dark:hover:bg-teal-500'
              }`}
            >
              {userProfile
                ? userProfile.displayName.split(' ')[0]
                : isSignedInUnverified
                ? 'Verify Email'
                : 'Login / Register'}
            </button>
          </div>
        </div>
      </header>

      {/* 3-line Hamburger Slide-Over Menu (matching screenshot style with NearRoom branding) */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[1px] flex"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="w-80 max-w-[85vw] h-full bg-white dark:bg-slate-900 shadow-2xl flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              {/* Top NearRoom Drawer Bar */}
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight">
                  <img
                    src="/assets/aistudio/1795967660568_6349e5a6.png"
                    alt="NearRoom logo"
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-lg object-cover"
                  />
                  <span>
                    <span className="text-[#00897B] dark:text-teal-400">Near</span>
                    <span className="text-[#1E293B] dark:text-slate-100">Room</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Menu Items */}
              <div className="py-2">
                {/* Invite Friends */}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setActiveModal('invite');
                  }}
                  className="w-full px-5 py-3.5 flex items-start gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                >
                  <Users className="w-5 h-5 text-slate-700 dark:text-slate-300 mt-0.5 shrink-0" strokeWidth={1.75} />
                  <div>
                    <p className="text-[15px] font-medium text-[#1E293B] dark:text-slate-100">
                      Invite Friends
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Share NearRoom app with friends and family
                    </p>
                  </div>
                </button>

                <div className="mx-5 my-1 border-b border-slate-100 dark:border-slate-800" />

                {/* View saved NearRooms */}
                <button
                  type="button"
                  onClick={handleSelectSavedRooms}
                  className="w-full px-5 py-3.5 flex items-center gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                >
                  <Heart className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0" strokeWidth={1.75} />
                  <span className="text-[15px] font-medium text-[#1E293B] dark:text-slate-100">
                    View saved NearRooms
                  </span>
                </button>

                {/* Need help */}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setActiveModal('help');
                  }}
                  className="w-full px-5 py-3.5 flex items-center gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                >
                  <HelpCircle className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0" strokeWidth={1.75} />
                  <span className="text-[15px] font-medium text-[#1E293B] dark:text-slate-100">
                    Need help
                  </span>
                </button>

                {/* Change language */}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setActiveModal('language');
                  }}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                >
                  <span className="flex items-center gap-4">
                    <Languages className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0" strokeWidth={1.75} />
                    <span className="text-[15px] font-medium text-[#1E293B] dark:text-slate-100">
                      Change language
                    </span>
                  </span>
                  <span className="text-xs font-medium text-[#00897B] dark:text-teal-400">
                    {selectedLang.split(' ')[0]}
                  </span>
                </button>

                {/* View privacy policy */}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setActiveModal('privacy');
                  }}
                  className="w-full px-5 py-3.5 flex items-center gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                >
                  <Lock className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0" strokeWidth={1.75} />
                  <span className="text-[15px] font-medium text-[#1E293B] dark:text-slate-100">
                    View privacy policy
                  </span>
                </button>

                <div className="mx-5 my-2 border-b border-slate-100 dark:border-slate-800" />

                {/* Are you a property owner? -> List your property */}
                <div className="pt-2 pb-3">
                  <p className="px-5 pb-2 text-lg font-bold text-[#1E293B] dark:text-slate-100">
                    Are you a property owner?
                  </p>
                  <button
                    type="button"
                    onClick={handleSelectListProperty}
                    className="w-full px-5 py-3.5 flex items-center gap-4 text-left hover:bg-teal-50/70 dark:hover:bg-teal-950/30 transition-colors"
                  >
                    <Building2 className="w-5 h-5 text-[#1E293B] dark:text-slate-200 shrink-0" strokeWidth={1.75} />
                    <span className="text-[15px] font-medium text-[#1E293B] dark:text-slate-100">
                      List your property
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Version Footer */}
            <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              NearRoom Version 1.0.0
            </div>
          </div>
        </div>
      )}

      {/* Drawer Item Dialogs */}
      {activeModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-md max-h-[85vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-[#1E293B] dark:text-slate-100">
                {activeModal === 'invite'
                  ? 'Invite Friends to NearRoom'
                  : activeModal === 'help'
                  ? 'NearRoom Help & Support'
                  : activeModal === 'language'
                  ? 'Choose App Language'
                  : 'NearRoom Privacy Policy'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setLangSearch('');
                  setActiveModal(null);
                }}
                aria-label="Close dialog"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm text-slate-600 dark:text-slate-300 overflow-y-auto">
              {activeModal === 'invite' && (
                <>
                  <p className="leading-relaxed">
                    Share NearRoom with friends and colleagues looking for verified rooms and zero-brokerage stays across India.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite()}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#00897B] text-white text-sm font-semibold hover:bg-[#00796B] inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    {copiedInvite ? (
                      <>
                        <Check className="w-4 h-4" />
                        Invite Link Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        Copy Invite Link
                      </>
                    )}
                  </button>
                </>
              )}

              {activeModal === 'help' && (
                <div className="space-y-3 text-xs sm:text-sm leading-relaxed">
                  <p>
                    <strong className="text-[#1E293B] dark:text-slate-100">Finding a Room:</strong>{' '}
                    Search any location, filter by budget starting from ₹3,500, tap any room card to view photos, video tours, owner phone number, and chat directly.
                  </p>
                  <p>
                    <strong className="text-[#1E293B] dark:text-slate-100">Listing a Property:</strong>{' '}
                    Open the top-left 3-line menu and select &ldquo;List your property&rdquo; under &ldquo;Are you a property owner?&rdquo;.
                  </p>
                </div>
              )}

              {activeModal === 'language' && (
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={langSearch}
                      onChange={(e) => setLangSearch(e.target.value)}
                      placeholder="Search Indian language (e.g. Hindi, Tamil, Bengali...)"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm text-[#1E293B] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#00897B]"
                    />
                  </div>
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {filteredLanguages.length > 0 ? (
                      filteredLanguages.map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => handlePickLanguage(lang)}
                          className={`w-full px-4 py-2.5 rounded-xl border text-left text-sm font-medium flex items-center justify-between transition-colors ${
                            selectedLang === lang
                              ? 'border-[#00897B] bg-teal-50/70 dark:bg-teal-950/40 text-[#00897B] dark:text-teal-300 font-semibold'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#1E293B] dark:text-slate-200'
                          }`}
                        >
                          <span>{lang}</span>
                          {selectedLang === lang && <Check className="w-4 h-4 shrink-0" />}
                        </button>
                      ))
                    ) : (
                      <p className="text-center text-xs text-slate-500 dark:text-slate-400 py-6">
                        No matching language found.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {activeModal === 'privacy' && (
                <div className="space-y-2.5 text-xs sm:text-sm leading-relaxed">
                  <p>
                    NearRoom protects your account details with verified authentication and isolated private storage.
                  </p>
                  <p>
                    Your contact details and messages are shared only with the property owner or renter you choose to connect with.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
