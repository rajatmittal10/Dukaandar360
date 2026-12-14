import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Unit } from '@ims/shared';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LanguageSwitch } from '@/components/LanguageSwitch';

// Sample stock shown beside the login form (made-up items, mixed business types).
const SAMPLE: { name: string; qty: number; unit: Unit; low: boolean }[] = [
  { name: 'Paracetamol 500mg', qty: 6, unit: 'STRIP', low: true },
  { name: 'PVC Pipe 1 inch', qty: 240, unit: 'FOOT', low: false },
  { name: 'Cotton Shirt, M', qty: 18, unit: 'PCS', low: false },
  { name: 'USB-C Cable 1m', qty: 3, unit: 'PCS', low: true },
];

// Left: the form. Right (desktop only): a plain sample of what the app does.
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_520px]">
      <main className="flex flex-col px-4 py-8 sm:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-[15px] font-semibold tracking-tight text-brand-800">{t('app.name')}</div>
          <div className="flex items-center gap-2">
            <LanguageSwitch />
            <ThemeToggle id="theme-auth" />
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-[30px] font-bold leading-tight tracking-[-0.028em]">{title}</h1>
          <p className="mt-1.5 text-[15px] text-stone-600">{subtitle}</p>
          <div className="mt-7">{children}</div>
        </div>
      </main>

      <aside className="hidden bg-stone-100/60 lg:flex lg:flex-col lg:justify-center lg:px-12">
        <p className="text-[13px] font-medium uppercase tracking-wide text-stone-500">{t('auth.glance')}</p>
        <div className="card mt-4 overflow-hidden">
          {SAMPLE.map((s) => (
            <div key={s.name} className="flex items-center justify-between border-b border-stone-100 px-4 py-3 last:border-0">
              <span>{s.name}</span>
              <span className={s.low ? 'num text-amber-700' : 'num text-stone-500'}>
                {t(s.low ? 'auth.left' : 'auth.inStock', { qty: s.qty, unit: t(`labels.units.${s.unit}`) })}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-6 max-w-sm text-stone-600">{t('auth.pitch')}</p>
      </aside>
    </div>
  );
}
