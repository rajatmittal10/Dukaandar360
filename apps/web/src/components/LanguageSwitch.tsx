import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Languages } from 'lucide-react';
import { LANGUAGES, setLanguage, type LangCode } from '@/i18n';

/**
 * Language picker in the top corner. Each language is shown in its own script
 * (हिन्दी, தமிழ், …) so people can find theirs without reading English.
 * A native <select> is used on purpose: on phones it opens the system picker.
 */
export function LanguageSwitch() {
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState(false);
  const current = (LANGUAGES.find((l) => l.code === i18n.language) ?? LANGUAGES[0]).code;

  return (
    <label className="relative inline-flex h-[34px] items-center gap-1.5 rounded-full bg-stone-100 pl-2.5 pr-2 text-[13px] font-medium text-stone-700 focus-within:ring-4 focus-within:ring-brand-600/35">
      <Languages size={15} strokeWidth={2.1} aria-hidden className={busy ? 'animate-pulse' : ''} />
      <span className="sr-only">{t('language.label')}</span>
      <select
        value={current}
        disabled={busy}
        onChange={async (e) => {
          setBusy(true);
          try {
            await setLanguage(e.target.value as LangCode);
          } finally {
            setBusy(false);
          }
        }}
        className="cursor-pointer appearance-none bg-transparent pr-1 text-[13px] font-medium text-stone-800 focus:outline-none"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );
}
