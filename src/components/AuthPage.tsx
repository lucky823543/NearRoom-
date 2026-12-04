import React, {useEffect, useState} from 'react';
import {ArrowLeft, Eye, EyeOff, ShieldCheck} from 'lucide-react';
import {useLanguage} from '../i18n/LanguageContext';
import {AccountType, FIELD_LIMITS, UserPrivateInfo, UserProfile} from '../types';

interface AuthPageProps {
  userProfile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  pendingVerifyEmail: string | null;
  isVerified: boolean;
  isAdmin: boolean;
  authLoading: boolean;
  hideBackButton?: boolean;
  onBack: () => void;
  onSignInGoogle: () => Promise<void>;
  onSignInEmail: (email: string, password: string) => Promise<void>;
  onRegisterEmail: (params: {
    email: string;
    password: string;
    accountType: AccountType;
  }) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveProfile: (updates: {
    displayName: string;
    accountType: AccountType;
    workplaceOrArea: string;
    phone: string;
    kycReference: string;
  }) => Promise<void>;
}

const KAMRAGO_LOGO = '/src/assets/images/kamrago_shield_pro_1796408874501.jpg';

export const AuthPage: React.FC<AuthPageProps> = ({
  userProfile,
  privateInfo,
  pendingVerifyEmail,
  isVerified,
  isAdmin,
  authLoading,
  hideBackButton = false,
  onBack,
  onSignInGoogle,
  onSignInEmail,
  onRegisterEmail,
  onSendPasswordReset,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
  onSaveProfile,
}) => {
  const {t} = useLanguage();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [editName, setEditName] = useState(userProfile?.displayName || '');
  const [editWorkplace, setEditWorkplace] = useState(userProfile?.workplaceOrArea || '');
  const [editPhone, setEditPhone] = useState(privateInfo?.phone || '');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    if (userProfile) {
      setEditName(userProfile.displayName || '');
      setEditWorkplace(userProfile.workplaceOrArea || '');
    }
    if (privateInfo) {
      setEditPhone(privateInfo.phone || '');
    }
  }, [userProfile, privateInfo]);

  const mapAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('auth/operation-not-allowed')) {
      return 'Enable Email/Password sign-in in Firebase Console (Authentication → Sign-in method → Email/Password), or use Continue with Google below.';
    }
    if (raw.includes('auth/email-already-in-use')) {
      return 'This email is already registered. Please switch to Login.';
    }
    if (
      raw.includes('auth/invalid-credential') ||
      raw.includes('auth/wrong-password') ||
      raw.includes('auth/user-not-found')
    ) {
      return 'Incorrect email or password.';
    }
    if (raw.includes('auth/invalid-email')) {
      return 'Please enter a valid email address.';
    }
    if (raw.includes('auth/weak-password')) {
      return 'Password must be at least 6 characters.';
    }
    if (raw.includes('auth/too-many-requests')) {
      return 'Too many attempts. Please wait a moment and try again.';
    }
    if (raw.includes('auth/popup-closed-by-user')) {
      return 'Google sign-in window was closed before completing.';
    }
    return raw;
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    if (mode === 'register') {
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await onSignInEmail(trimmedEmail, password);
      } else {
        await onRegisterEmail({
          email: trimmedEmail,
          password,
          accountType: 'tenant',
        });
        setInfoMsg('Account created! Please check your email and click the verification link.');
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg('');
    setInfoMsg('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Enter your email address first to reset your password.');
      return;
    }
    setSubmitting(true);
    try {
      await onSendPasswordReset(trimmedEmail);
      setInfoMsg('Password reset link sent to your email.');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    setErrorMsg('');
    setInfoMsg('');
    try {
      await onSignInGoogle();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    }
  };

  const handleSaveProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      await onSaveProfile({
        displayName: editName.trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
        accountType: userProfile?.accountType || 'tenant',
        workplaceOrArea: editWorkplace.trim().slice(0, FIELD_LIMITS.WORKPLACE_MAX),
        phone: editPhone.trim().slice(0, 20),
        kycReference: privateInfo?.kycReference || '',
      });
      setInfoMsg('Account settings saved.');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  // Unverified email holding screen (keeps user on auth gate cleanly)
  if (pendingVerifyEmail && !isVerified) {
    return (
      <div className="w-full max-w-md mx-auto">
        <div className="rounded-2xl border border-teal-900/10 dark:border-teal-500/20 bg-white/95 dark:bg-slate-900/95 shadow-xl shadow-teal-950/10 p-6 sm:p-8 space-y-5 text-center">
          <img
            src={KAMRAGO_LOGO}
            alt="KamraGo Logo"
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-2xl object-cover mx-auto shadow-sm shadow-teal-950/15"
          />
          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Verify your email
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              We sent a verification link to{' '}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {pendingVerifyEmail}
              </span>
              . Click the link in your inbox, then tap Continue.
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 p-3 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/50 p-3 text-xs text-teal-800 dark:text-teal-200">
              {infoMsg}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => void onRefreshVerification()}
              className="w-full py-2.5 rounded-lg bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition-colors"
            >
              I Have Verified — Continue
            </button>
            <button
              type="button"
              onClick={() => void onResendVerification()}
              className="w-full py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Resend Verification Email
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="w-full py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            >
              Use another account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Signed-in Profile Settings View
  if (userProfile && isVerified) {
    return (
      <div className="max-w-lg mx-auto space-y-5 py-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('back')}
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {t('signOut')}
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <img
              src={KAMRAGO_LOGO}
              alt="KamraGo"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                  {userProfile.displayName}
                </h1>
                {(userProfile.verifiedBadge || isAdmin) && (
                  <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {privateInfo?.email || privateInfo?.phone}
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSaveProfileSubmit(e)} className="space-y-4">

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Name
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.DISPLAY_NAME_MAX}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                City / Locality / Workplace
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.WORKPLACE_MAX}
                placeholder="e.g. Mumbai, Delhi, Bengaluru, Patna, Pune"
                value={editWorkplace}
                onChange={(e) => setEditWorkplace(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            {errorMsg && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{errorMsg}</p>
            )}
            {infoMsg && (
              <p className="text-xs font-medium text-teal-700 dark:text-teal-400">{infoMsg}</p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : t('saveSettings')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Initial Login / Register Screen
  return (
    <div
      className={
        hideBackButton
          ? 'w-full max-w-md mx-auto space-y-4'
          : 'max-w-md mx-auto py-4 sm:py-8 space-y-4'
      }
    >
      {!hideBackButton && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <ArrowLeft className="w-4 h-4" />
          {t('back')}
        </button>
      )}

      <div className="rounded-2xl border border-teal-900/10 dark:border-teal-500/20 bg-white/95 dark:bg-slate-900/95 shadow-xl shadow-teal-950/10 p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-2.5">
          <img
            src={KAMRAGO_LOGO}
            alt="KamraGo Logo"
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-2xl object-cover mx-auto shadow-sm shadow-teal-950/15"
          />
          <div>
            <p className="font-display text-lg font-bold tracking-tight">
              <span className="text-[#1E293B] dark:text-slate-100">Kamra</span>
              <span className="text-[#00897B] dark:text-teal-400">Go</span>
            </p>
            <h1 className="font-display text-2xl font-bold text-[#1E293B] dark:text-slate-100">
              {t('loginRegister')}
            </h1>
          </div>
        </div>

        {/* Clean Login / Register Switch */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg('');
              setInfoMsg('');
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors ${
              mode === 'login'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {t('login')}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setErrorMsg('');
              setInfoMsg('');
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors ${
              mode === 'register'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {t('register')}
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 p-3 text-xs text-red-700 dark:text-red-300 leading-relaxed">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/50 p-3 text-xs text-teal-800 dark:text-teal-200 leading-relaxed">
            {infoMsg}
          </div>
        )}

        <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4">

          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-teal-600"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="auth-password"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {mode === 'register' ? 'Set Password' : 'Password'}
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => void handleForgotPassword()}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                placeholder={mode === 'register' ? 'Set password (min 6 chars)' : 'Enter password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-teal-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-confirm-password"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Confirm Password
              </label>
              <input
                id="auth-confirm-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-teal-600"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || authLoading}
            className="w-full py-2.5 rounded-lg bg-[#00897B] text-white text-sm font-semibold hover:bg-[#00796B] shadow-sm shadow-teal-950/10 disabled:opacity-50 transition-colors"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'register'
              ? t('register')
              : t('login')}
          </button>
        </form>

        <div className="relative flex items-center">
          <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
          <span className="px-3 text-xs text-slate-400">or</span>
          <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
        </div>

        <button
          type="button"
          onClick={() => void handleGoogleClick()}
          disabled={authLoading || submitting}
          className="w-full flex items-center justify-center gap-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          {authLoading ? 'Connecting...' : t('continueWithGoogle')}
        </button>
      </div>
    </div>
  );
};
