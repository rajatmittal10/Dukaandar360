import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type ThemeChoice } from '@/lib/theme';
import { SPRING } from './motion';
import { cn } from './ui';

const OPTIONS: { value: ThemeChoice; label: 'theme.light' | 'theme.system' | 'theme.dark'; icon: typeof Sun }[] = [
  { value: 'light', label: 'theme.light', icon: Sun },
  { value: 'system', label: 'theme.system', icon: Monitor },
  { value: 'dark', label: 'theme.dark', icon: Moon },
];

/** Small sun / auto / moon switch. The highlight slides to the chosen option. */
export function ThemeToggle({ id = 'theme' }: { id?: string }) {
  const [choice, setChoice] = useTheme();
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={t('theme.label')} className="inline-flex rounded-full bg-stone-100 p-[3px]">
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={choice === value}
          aria-label={t(label)}
          title={t(label)}
          onClick={() => setChoice(value)}
          className={cn(
            'relative flex h-7 w-8 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/35',
            choice === value ? 'text-stone-900' : 'text-stone-500 hover:text-stone-800',
          )}
        >
          {choice === value && (
            <motion.span layoutId={`${id}-pill`} transition={SPRING} className="absolute inset-0 rounded-full bg-pill shadow-[0_1px_3px_rgb(0_0_0/0.12)]" />
          )}
          <Icon size={15} strokeWidth={2.1} className="relative" />
        </button>
      ))}
    </div>
  );
}
