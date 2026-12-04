import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {
  LANGUAGE_META,
  LANGUAGES,
  LanguageMeta,
  SupportedLanguage,
  TRANSLATIONS,
  TranslationKey,
} from './translations';

interface LanguageContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  t: (key: TranslationKey) => string;
  langMeta: LanguageMeta;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function normalizeStoredLanguage(raw: string | null): SupportedLanguage {
  if (!raw) return 'English';
  const matched = (LANGUAGES as readonly string[]).find((item) => item === raw);
  return (matched as SupportedLanguage) || 'English';
}

export const LanguageProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [language, setLanguageState] = useState<SupportedLanguage>(() => {
    if (typeof window === 'undefined') return 'English';
    const saved =
      window.localStorage.getItem('kamrago_lang') ||
      window.localStorage.getItem('nearroom_lang');
    return normalizeStoredLanguage(saved);
  });

  useEffect(() => {
    const meta = LANGUAGE_META[language] || LANGUAGE_META.English;
    if (typeof document !== 'undefined') {
      document.documentElement.lang = meta.code;
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('kamrago_lang', language);
    }
  }, [language]);

  const setLanguage = useCallback((lang: SupportedLanguage) => {
    setLanguageState(lang);
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => {
      const dict = TRANSLATIONS[language] || TRANSLATIONS.English;
      return dict[key] || TRANSLATIONS.English[key];
    },
    [language]
  );

  const langMeta = LANGUAGE_META[language] || LANGUAGE_META.English;

  return (
    <LanguageContext.Provider value={{language, setLanguage, t, langMeta}}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: 'English',
      setLanguage: () => {},
      t: (key: TranslationKey) => TRANSLATIONS.English[key],
      langMeta: LANGUAGE_META.English,
    };
  }
  return ctx;
}
