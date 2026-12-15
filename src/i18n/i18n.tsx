import React, { createContext, useContext, useEffect, useMemo } from 'react';
import {
  LOCALE_REGISTRY,
  formatDate,
  formatList,
  formatNumber,
  formatPercent,
  formatSeconds,
  translate,
  type LocaleCode,
  type MessageKey,
  type MessageParams,
} from './locales';

export interface I18n {
  locale: LocaleCode;
  dir: 'ltr' | 'rtl';
  t: (key: MessageKey, params?: MessageParams) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatPercent: (value: number) => string;
  formatDate: (date: Date, options?: Intl.DateTimeFormatOptions) => string;
  formatList: (items: readonly string[]) => string;
  formatSeconds: (seconds: number) => string;
}

const I18nContext = createContext<I18n | null>(null);

/**
 * Controlled provider: the locale lives in PresentationSettings (persisted
 * with the rest of the settings), App passes it down. Side effects kept
 * here so every consumer agrees: <html lang>, <html dir> and the document
 * title always match the active locale — screen readers use lang to pick
 * a voice/pronunciation, so this is an accessibility requirement, not
 * decoration.
 */
export const I18nProvider: React.FC<{ locale: LocaleCode; children: React.ReactNode }> = ({ locale, children }) => {
  const value = useMemo<I18n>(() => ({
    locale,
    dir: LOCALE_REGISTRY[locale].dir,
    t: (key, params) => translate(locale, key, params),
    formatNumber: (v, options) => formatNumber(locale, v, options),
    formatPercent: (v) => formatPercent(locale, v),
    formatDate: (d, options) => formatDate(locale, d, options),
    formatList: (items) => formatList(locale, items),
    formatSeconds: (s) => formatSeconds(locale, s),
  }), [locale]);

  useEffect(() => {
    const root = document.documentElement;
    const previousLang = root.lang;
    const previousDir = root.dir;
    const previousTitle = document.title;
    root.lang = locale;
    root.dir = LOCALE_REGISTRY[locale].dir;
    document.title = translate(locale, 'app.title');
    return () => {
      root.lang = previousLang;
      root.dir = previousDir;
      document.title = previousTitle;
    };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}
