import 'i18next';
import type en from './locales/en';

// Lets TypeScript check every t('...') key against the English file:
// a typo in a key is caught when building, not shown to a shopkeeper.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof en };
    returnNull: false;
  }
}
