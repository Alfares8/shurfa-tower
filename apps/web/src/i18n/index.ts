import type { Span } from '@shurfa/core';
import { createContext, useContext, useEffect, useState } from 'react';
import { ar } from './ar.ts';
import { de } from './de.ts';
import { en } from './en.ts';
import { es } from './es.ts';
import { fa } from './fa.ts';
import { fr } from './fr.ts';
import { it } from './it.ts';
import { nl } from './nl.ts';
import { pl } from './pl.ts';
import { ru } from './ru.ts';
import { tr } from './tr.ts';
import { uk } from './uk.ts';
import type { Texts } from './texts.ts';

interface LanguageEntry {
  readonly name: string;
  readonly direction: 'ltr' | 'rtl';
  /** For dates, numbers and prices. Latin digits everywhere, so prices read the same in every language. */
  readonly locale: string;
  readonly texts: Texts;
}

/** To add a language: copy en.ts, translate it and add one line here. */
export const LANGUAGES = {
  ar: { name: 'العربية', direction: 'rtl', locale: 'ar-u-ca-gregory-nu-latn', texts: ar },
  en: { name: 'English', direction: 'ltr', locale: 'en-GB', texts: en },
  de: { name: 'Deutsch', direction: 'ltr', locale: 'de-DE', texts: de },
  es: { name: 'Español', direction: 'ltr', locale: 'es-ES', texts: es },
  fr: { name: 'Français', direction: 'ltr', locale: 'fr-FR', texts: fr },
  it: { name: 'Italiano', direction: 'ltr', locale: 'it-IT', texts: it },
  nl: { name: 'Nederlands', direction: 'ltr', locale: 'nl-NL', texts: nl },
  pl: { name: 'Polski', direction: 'ltr', locale: 'pl-PL', texts: pl },
  tr: { name: 'Türkçe', direction: 'ltr', locale: 'tr-TR', texts: tr },
  ru: { name: 'Русский', direction: 'ltr', locale: 'ru-RU', texts: ru },
  uk: { name: 'Українська', direction: 'ltr', locale: 'uk-UA', texts: uk },
  fa: { name: 'فارسی', direction: 'rtl', locale: 'fa-u-ca-gregory-nu-latn', texts: fa },
} as const satisfies Record<string, LanguageEntry>;

export type Language = keyof typeof LANGUAGES;
export const LANGUAGE_IDS = Object.keys(LANGUAGES) as Language[];
const DEFAULT_LANGUAGE: Language = 'ar';

/** 18:35 in every language. */
export const formatTime = (minute: number): string =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

/** Isolated from the text around it, so Arabic does not turn the two times round. */
export const formatSpan = ({ start, end }: Span): string => `\u2066${formatTime(start)}\u2013${formatTime(end)}\u2069`;

export function createLocale(language: Language) {
  const { locale, direction, texts } = LANGUAGES[language];
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const euros = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 });
  const moment = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const list = new Intl.ListFormat(locale, { type: 'conjunction' });
  return {
    texts,
    direction,
    number: (value: number): string => number.format(value),
    price: (value: number): string => euros.format(value),
    area: (value: number): string => `${number.format(value)} ${texts.squareMetres}`,
    moment: (time: Date): string => moment.format(time),
    list: (items: readonly string[]): string => list.format(items),
  };
}

export const LocaleContext = createContext(createLocale(DEFAULT_LANGUAGE));
export const useLocale = (): ReturnType<typeof createLocale> => useContext(LocaleContext);

/** The language lives in the address, so a shared link opens in the language it was sent in. */
export function useLanguage(): readonly [Language, (language: Language) => void] {
  const [language, setLanguage] = useState<Language>(() => {
    const wanted = new URLSearchParams(location.search).get('lang');
    return LANGUAGE_IDS.find((id) => id === wanted) ?? DEFAULT_LANGUAGE;
  });
  useEffect(() => {
    const { direction, texts } = LANGUAGES[language];
    document.documentElement.lang = language;
    document.documentElement.dir = direction;
    document.title = `${texts.brand} | ${texts.intro}`;
    const address = new URL(location.href);
    address.searchParams.set('lang', language);
    history.replaceState(null, '', address);
  }, [language]);
  return [language, setLanguage];
}
