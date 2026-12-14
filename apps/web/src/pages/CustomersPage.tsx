import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { tMessage } from '@/i18n/helpers';
import { formatINR } from '@ims/shared';
import { Button, PageHeader, cn } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { useDebounce } from '@/lib/useDebounce';
import { useCustomers, useSalesSummary } from '@/features/sales/api';
import { CustomerFormModal, balanceLabel } from '@/features/sales/CustomerModals';

export function CustomersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [duesOnly, setDuesOnly] = useState(false);
  const search = useDebounce(text.trim());
  const { data, isLoading, isError, error, isPlaceholderData } = useCustomers(search, duesOnly);
  const summary = useSalesSummary();
  const [adding, setAdding] = useState(false);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={t('customer.title')}
        subtitle={
          summary.data && summary.data.customerDues > 0 ? (
            <>
              {t('customer.duesTotal')} <span className="num font-medium text-amber-800">{formatINR(summary.data.customerDues)}</span>
            </>
          ) : (
            t('customer.subtitle')
          )
        }
        actions={
          <Button variant="secondary" onClick={() => setAdding(true)}>
            <Plus size={16} /> {t('customer.add')}
          </Button>
        }
      />

      <div className="mt-5 flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1 basis-60">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            aria-label={t('customer.searchLabel')}
            placeholder={t('customer.searchPlaceholder')}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="h-9 w-full rounded-[10px] bg-stone-100 pl-9 pr-3 text-sm focus:outline-none focus:bg-surface focus:ring-4 focus:ring-brand-600/25"
          />
        </div>
        <label className="flex h-9 cursor-pointer items-center gap-2 rounded-[10px] bg-stone-100 px-3 text-sm">
          <input type="checkbox" checked={duesOnly} onChange={(e) => setDuesOnly(e.target.checked)} className="accent-brand-700" />
          {t('customer.duesOnly')}
        </label>
      </div>

      <div className="mt-3 overflow-hidden card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-[12px] uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t('invoice.customer')}</th>
                <th className="px-4 py-2.5 font-medium">{t('customer.mobile')}</th>
                <th className="hidden px-4 py-2.5 text-right font-medium md:table-cell">{t('supplier.bills')}</th>
                <th className="hidden px-4 py-2.5 font-medium md:table-cell">{t('customer.lastBill')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('customer.owesYou')}</th>
              </tr>
            </thead>
            <tbody className={cn(isPlaceholderData && 'opacity-60')}>
              {isLoading && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-stone-500">
                    {t('common.loading')}
                  </td>
                </tr>
              )}
              {isError && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-red-700">
                    {t('customer.loadError')} {tMessage(error.message)}
                  </td>
                </tr>
              )}
              {data?.map((c) => {
                const b = balanceLabel(c.balance);
                return (
                  <tr key={c.id} onClick={() => navigate(`/customers/${c.id}`)} className="cursor-pointer border-b border-stone-100 last:border-0 hover:bg-stone-50">
                    <td className="px-4 py-2.5 font-medium">{c.name}</td>
                    <td className="num px-4 py-2.5 text-stone-600">{c.phone ?? '—'}</td>
                    <td className="num hidden px-4 py-2.5 text-right text-stone-600 md:table-cell">{c.invoiceCount}</td>
                    <td className="num hidden px-4 py-2.5 text-stone-600 md:table-cell">{c.lastInvoiceAt ? formatDate(c.lastInvoiceAt) : '—'}</td>
                    <td className={cn('num whitespace-nowrap px-4 py-2.5 text-right font-medium', b.cls)}>{b.text}</td>
                  </tr>
                );
              })}
              {data && data.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-stone-500">
                    {search || duesOnly
                      ? t('customer.noMatch')
                      : t('customer.empty')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CustomerFormModal open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
