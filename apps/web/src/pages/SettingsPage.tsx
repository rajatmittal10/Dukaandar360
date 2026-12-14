import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BusinessType } from '@ims/shared';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button, ErrorBanner, Field, PageHeader } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/features/auth/authStore';
import { useShop, useUpdateShop } from '@/features/sales/api';

export function SettingsPage() {
  const { t } = useTranslation();
  const shop = useShop();
  const update = useUpdateShop();
  const isOwner = useAuth((s) => s.user?.role === 'OWNER');
  const [form, setForm] = useState({ name: '', address: '', phone: '', gstin: '', state: '', upiId: '' });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (shop.data) {
      const s = shop.data;
      setForm({
        name: s.name,
        address: s.address ?? '',
        phone: s.phone ?? '',
        gstin: s.gstin ?? '',
        state: s.state ?? '',
        upiId: s.upiId ?? '',
      });
    }
  }, [shop.data]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setSaved(false);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    setFieldErrors({});
    try {
      await update.mutateAsync({
        name: form.name.trim(),
        address: form.address.trim() || null,
        phone: form.phone.trim() || null,
        gstin: form.gstin.trim() || null,
        state: form.state.trim() || null,
        upiId: form.upiId.trim() || null,
      });
      setSaved(true);
      // Keep the name in the sidebar in sync.
      useAuth.setState((s) => (s.shop ? { shop: { ...s.shop, name: form.name.trim() } } : s));
    } catch (err) {
      if (err instanceof ApiError && err.fields) {
        setFieldErrors(Object.fromEntries(Object.entries(err.fields).map(([k, v]) => [k, v?.[0] ?? ''])));
      } else setError(err instanceof Error ? err.message : t('common.couldNotSave'));
    }
  }

  if (shop.isLoading) return <div className="text-stone-500">{t('common.loading')}</div>;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t('nav.settings')} subtitle={t('settings.subtitle')} />

      {/* Language and look: the same switches as in the corner, easy to find here too. */}
      <section className="mt-5 flex flex-wrap items-center justify-between gap-3 card p-5">
        <div>
          <h2 className="font-medium">{t('settings.appearance')}</h2>
          <p className="text-[13px] text-stone-500">{t('settings.appearanceHint')}</p>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitch />
          <ThemeToggle />
        </div>
      </section>

      <form onSubmit={submit} className="mt-5 space-y-4 card p-5">
        <ErrorBanner message={error} />
        {!isOwner && <p className="rounded-[10px] bg-stone-50 px-3 py-2 text-[13px] text-stone-600">{t('settings.ownerOnly')}</p>}
        <fieldset disabled={!isOwner} className="space-y-4">
          <Field label={t('auth.businessName')} value={form.name} onChange={set('name')} error={fieldErrors.name} />
          <div className="text-[13px] text-stone-600">
            {t('settings.businessType')}{' '}
            <span className="font-medium text-stone-800">{t(`labels.business.${(shop.data?.businessType ?? 'OTHER') as BusinessType}`)}</span>
          </div>
          <Field label={t('settings.address')} placeholder={t('settings.addressPlaceholder')} value={form.address} onChange={set('address')} error={fieldErrors.address} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('common.phone')} inputMode="tel" value={form.phone} onChange={set('phone')} error={fieldErrors.phone} />
            <Field label={t('settings.state')} placeholder={t('settings.statePlaceholder')} value={form.state} onChange={set('state')} error={fieldErrors.state} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Field label="GSTIN" placeholder={t('settings.gstinPlaceholder')} maxLength={15} value={form.gstin} onChange={set('gstin')} error={fieldErrors.gstin} />
              <p className="mt-1 text-[12px] text-stone-500">{t('settings.gstinHint')}</p>
            </div>
            <div>
              <Field label="UPI ID" placeholder={t('settings.upiPlaceholder')} value={form.upiId} onChange={set('upiId')} error={fieldErrors.upiId} />
              <p className="mt-1 text-[12px] text-stone-500">{t('settings.upiHint')}</p>
            </div>
          </div>
        </fieldset>
        {isOwner && (
          <div className="flex items-center justify-end gap-3 border-t border-stone-200 pt-4">
            {saved && (
              <span role="status" className="flex items-center gap-1.5 text-[13px] text-green-700">
                <CheckCircle2 size={15} /> {t('settings.saved')}
              </span>
            )}
            <Button type="submit" loading={update.isPending}>
              {t('common.save')}
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
