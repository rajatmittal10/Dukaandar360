import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en';

// ─────────────────────────────────────────────────────────────────────────────
// Languages. English is built in; every other language is a separate file that
// is downloaded only when someone picks it, so the app stays fast for everyone.
// Anything not yet translated in a language falls back to English.
// Free and offline: no translation service is called at any time.
// ─────────────────────────────────────────────────────────────────────────────

export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'mr', name: 'मराठी' },
  { code: 'gu', name: 'ગુજરાતી' },
  { code: 'bn', name: 'বাংলা' },
  { code: 'ta', name: 'தமிழ்' },
  { code: 'te', name: 'తెలుగు' },
  { code: 'kn', name: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'മലയാളം' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ' },
] as const;
export type LangCode = (typeof LANGUAGES)[number]['code'];

/** Same shape as English, but every text is just "a string". */
type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type Translations = Widen<typeof en>;
/**
 * Regional languages cover every screen: a missing or misspelled key fails the
 * type check, so a new English text must be added to every language file.
 */
export type RegionalTranslations = Translations;

const loaders: Record<Exclude<LangCode, 'en'>, () => Promise<{ default: RegionalTranslations }>> = {
  hi: () => import('./locales/hi'),
  mr: () => import('./locales/mr'),
  gu: () => import('./locales/gu'),
  bn: () => import('./locales/bn'),
  ta: () => import('./locales/ta'),
  te: () => import('./locales/te'),
  kn: () => import('./locales/kn'),
  ml: () => import('./locales/ml'),
  pa: () => import('./locales/pa'),
};

const KEY = 'ims.lang';
const isLang = (v: unknown): v is LangCode => LANGUAGES.some((l) => l.code === v);

function savedLanguage(): LangCode {
  try {
    const v = localStorage.getItem(KEY);
    if (isLang(v)) return v;
  } catch {
    /* private mode */
  }
  return 'en';
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React already escapes text
  returnNull: false,
});

export async function setLanguage(code: LangCode) {
  if (code !== 'en' && !i18n.hasResourceBundle(code, 'translation')) {
    const mod = await loaders[code]();
    i18n.addResourceBundle(code, 'translation', mod.default, true, true);
  }
  await i18n.changeLanguage(code);
  document.documentElement.lang = code; // screen readers and fonts pick the right language
  try {
    localStorage.setItem(KEY, code);
  } catch {
    /* private mode: works for this visit */
  }
}

/** Resolves once the saved language is loaded; render after this to avoid a flash of English. */
export const i18nReady = setLanguage(savedLanguage()).catch(() => setLanguage('en'));

/** Locale for dates and month names in the chosen language, always with 0-9 digits. */
export const dateLocale = () => `${i18n.language === 'en' ? 'en' : i18n.language}-IN-u-nu-latn`;

export default i18n;
