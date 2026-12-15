import { createI18n } from '@kdgbduyu28/rn-kit/i18n';
import { fil } from './fil';

export type { Lang } from '@kdgbduyu28/rn-kit/i18n';

/**
 * Translate by English text; untranslated strings fall back to English and `{name}`
 * placeholders are filled from `vars`. Like the theme, call `setLang` before rendering;
 * the root layout keys the app on the language so every screen re-renders with it.
 */
export const { t, setLang, getLang } = createI18n(fil);

/** Locale for dates: "Martes, Okt 20" in Filipino. */
export function locale(): string | undefined {
  return getLang() === 'fil' ? 'fil-PH' : undefined;
}

/** fmtDay's words ("today", "in 3 days", "2 days ago") in the current language. */
export function tDay(s: string): string {
  if (getLang() !== 'fil') return s;
  const n = /^in (\d+) days$/.exec(s) ?? /^(\d+) days ago$/.exec(s);
  if (n) return s.startsWith('in') ? `sa ${n[1]} araw` : `${n[1]} araw na ang nakaraan`;
  return fil[s] ?? s;
}
