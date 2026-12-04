import React, {useMemo, useState} from 'react';
import {
  CreditCard,
  Home,
  KeyRound,
  MapPin,
  MessageSquare,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {useLanguage} from '../i18n/LanguageContext';

interface HelpGuideItem {
  id: string;
  category: 'Payments' | 'Account' | 'Location' | 'Owners' | 'Booking';
  title: string;
  keywords: string[];
  Icon: React.ComponentType<{className?: string}>;
  steps: string[];
}

const HELP_GUIDES: HelpGuideItem[] = [
  {
    id: 'payment',
    category: 'Payments',
    title: 'Payment Failed & HRA Rent Receipts',
    keywords: ['pay', 'payment', 'upi', 'razorpay', 'card', 'refund', 'receipt', 'hra', 'deposit', 'rent', 'delete'],
    Icon: CreditCard,
    steps: [
      'Kamrago supports Razorpay UPI, Cards & NetBanking. If money was debited on a failed booking, Razorpay auto-refunds it to your bank/UPI within 5–7 business days.',
      'Open the Bookings tab to verify payment status using your Transaction or UPI Reference ID.',
      'For HRA Rent Receipts: open Bookings -> tap HRA Receipt on any lease or payment row to view/print, or tap Delete to remove an old receipt.',
    ],
  },
  {
    id: 'password',
    category: 'Account',
    title: 'Password Reset & Account Login',
    keywords: ['password', 'reset', 'forgot', 'login', 'sign in', 'account', 'google'],
    Icon: KeyRound,
    steps: [
      'Tap Login / Register (top-right) -> Sign In -> tap "Forgot Password?" to receive a password reset link on your registered email.',
      'Check both your Inbox and Spam/Junk folders for the reset email, set a new password, and log back in.',
      'You can also sign in directly in one tap using Continue with Google.',
    ],
  },
  {
    id: 'verification',
    category: 'Account',
    title: 'Email Verification Not Received',
    keywords: ['verify', 'verification', 'otp', 'confirm', 'spam', 'resend', 'email'],
    Icon: ShieldCheck,
    steps: [
      'Check your email Spam, Junk, and Promotions folders for the Kamrago verification link.',
      'Click the verification link inside the email, then return to Kamrago and tap "I\'ve Verified, Continue".',
      'If the link expired or is missing, tap "Resend Verification Email" or sign in using Google Sign-In.',
    ],
  },
  {
    id: 'location',
    category: 'Location',
    title: 'Property Live Location & Google Map',
    keywords: ['map', 'location', 'live', 'gps', 'direction', 'distance', 'address'],
    Icon: MapPin,
    steps: [
      'On Home, use the Rooms / Google Map toggle next to the search bar to see available rooms pinned on Google Maps.',
      'Open any room card and scroll down to the Property Google Map section, or tap the "Live Location" button at the bottom to see real-time GPS distance and open Google Maps directions.',
    ],
  },
  {
    id: 'owner',
    category: 'Owners',
    title: 'List, Edit or Delete Your Property (Owners)',
    keywords: ['list', 'property', 'owner', 'room', 'post', 'edit', 'delete', 'photo', 'video', 'upload'],
    Icon: Home,
    steps: [
      'Open the top-left 3-line menu -> tap "List your property" under "Are you a property owner?".',
      'In Detailed Address, tap "Use Live GPS" or "Pin on Google Map" so renters get your exact building pin.',
      'Upload 3–4 property photos, enter Monthly Rent & Deposit, and edit or delete rooms anytime under Owner Hub -> My Listings.',
    ],
  },
  {
    id: 'booking-chat',
    category: 'Booking',
    title: 'Direct Owner Chat, Zero Brokerage & Policies',
    keywords: ['chat', 'message', 'brokerage', 'booking', 'terms', 'privacy', 'lease'],
    Icon: MessageSquare,
    steps: [
      'Open any room and tap Chat to message the verified property owner directly with zero brokerage.',
      'Review monthly rent, deposit, and Leave & License terms in the Bookings tab before confirming a stay.',
      'Read Kamrago Privacy Policy and Terms & Conditions anytime from the top-left 3-line menu.',
    ],
  },
];

const CATEGORIES = ['All', 'Payments', 'Account', 'Location', 'Owners', 'Booking'] as const;

export const HelpGuides: React.FC = () => {
  const {t} = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORIES)[number]>('All');

  const filteredGuides = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return HELP_GUIDES.filter((guide) => {
      const categoryOk = selectedCategory === 'All' || guide.category === selectedCategory;
      if (!categoryOk) return false;
      if (!q) return true;
      return (
        guide.title.toLowerCase().includes(q) ||
        guide.category.toLowerCase().includes(q) ||
        guide.keywords.some((kw) => kw.includes(q)) ||
        guide.steps.some((step) => step.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, selectedCategory]);

  return (
    <div className="flex flex-col h-[430px] sm:h-[470px] gap-3">
      {/* Search Help Guides */}
      <div className="relative shrink-0">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t('searchHelpPlaceholder')}
          className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs sm:text-sm text-[#1E293B] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#00897B]"
        />
      </div>

      {/* Category Filter Strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 shrink-0">
        {CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setSelectedCategory(category)}
            className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition-colors ${
              selectedCategory === category
                ? 'bg-[#00897B] border-[#00897B] text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {category === 'All' ? t('helpAll') : category}
          </button>
        ))}
      </div>

      {/* Step-by-Step Guide Cards */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-0.5">
        {filteredGuides.length > 0 ? (
          filteredGuides.map((guide) => {
            const Icon = guide.Icon;
            return (
              <div
                key={guide.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4 text-[#00897B] dark:text-teal-400 shrink-0" />
                  <h4 className="text-xs font-bold text-[#1E293B] dark:text-slate-100">
                    {guide.title}
                  </h4>
                </div>
                <ol className="space-y-1.5 pl-4 list-decimal text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {guide.steps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
            );
          })
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {t('noHelpMatch')}
          </div>
        )}
      </div>
    </div>
  );
};
