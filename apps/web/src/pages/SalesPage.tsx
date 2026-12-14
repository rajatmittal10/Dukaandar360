import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatINR, type InvoiceStatus } from '@ims/shared';
import { paymentLabel, tMessage } from '@/i18n/helpers';
import { Button, PageHeader, cn } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { useDebounce } from '@/lib/useDebounce';
import { useInvoices } from '@/features/sales/api';

const STATUS_CLS: Record<InvoiceStatus, string> = {
  PAID: 'bg-brand-50 text-brand-800',
  PARTIAL: 'bg-amber-50 text-amber-800',
  UNPAID: 'bg-amber-50 text-amber-800',
  CANCELLED: 'bg-stone-100 text-stone-500 line-through',
};
const STATUSES = ['UNPAID', 'PARTIAL', 'PAID', 'CANCELLED'] as const;

export function SalesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') ?? 1);
  const status = params.get('status') ?? '';
  const [text, setText] = useState(params.get('q') ?? '');
  const search = useDebounce(text.trim());
  const { data, isLoading, isError, error, isPlaceholderData } = useInvoices({ search, status, page });
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={t('sales.title')}
        subtitle={t('sales.subtitle')}
        actions={
          <Button onClick={() => navigate('/billing')}>
            <Plus size={16} /> {t('nav.newBill')}
          </Button>
        }
      />

      <div className="mt-5 flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1 basis-60">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            aria-label={t('sales.searchLabel')}
            placeholder={t('sales.searchPlaceholder')}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (page !== 1) setParam('page', '');
            }}
            className="h-9 w-full rounded-[10px] bg-stone-100 pl-9 pr-3 text-sm focus:outline-none focus:bg-surface focus:ring-4 focus:ring-brand-600/25"
          />
        </div>
        <select
          aria-label={t('sales.filterStatus')}
          value={status}
          onChange={(e) => setParam('status', e.target.value)}
          className="h-9 rounded-[10px] bg-stone-100 px-2.5 text-sm"
        >
          <option value="">{t('nav.allBills')}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`sales.status.${s}`)}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-3 overflow-hidden card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-[12px] uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t('invoice.bill')}</th>
                <th className="hidden px-4 py-2.5 font-medium sm:table-cell">{t('stock.when')}</th>
                <th className="px-4 py-2.5 font-medium">{t('invoice.customer')}</th>
                <th className="hidden px-4 py-2.5 font-medium md:table-cell">{t('purchase.paidBy')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('invoice.total')}</th>
                <th className="hidden px-4 py-2.5 font-medium sm:table-cell">{t('sales.statusCol')}</th>
              </tr>
            </thead>
            <tbody className={cn(isPlaceholderData && 'opacity-60')}>
              {isLoading && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-stone-500">
                    {t('common.loading')}
                  </td>
                </tr>
              )}
              {isError && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-red-700">
                    {t('sales.loadError')} {tMessage(error.message)}
                  </td>
                </tr>
              )}
              {data?.items.map((b) => (
                <tr key={b.id} onClick={() => navigate(`/sales/${b.id}`)} className="cursor-pointer border-b border-stone-100 last:border-0 hover:bg-stone-50">
                  <td className="num whitespace-nowrap px-4 py-2.5 font-medium">{b.invoiceNumber}</td>
                  <td className="num hidden whitespace-nowrap px-4 py-2.5 text-stone-600 sm:table-cell">{formatDateTime(b.date)}</td>
                  <td className="px-4 py-2.5 text-stone-700">{b.customerName ?? b.customer?.name ?? <span className="text-stone-400">{t('sales.walkIn')}</span>}</td>
                  <td className="hidden px-4 py-2.5 text-stone-600 md:table-cell">{paymentLabel(b.paymentMode)}</td>
                  <td className="num whitespace-nowrap px-4 py-2.5 text-right font-medium">{formatINR(b.total)}</td>
                  <td className="hidden px-4 py-2.5 sm:table-cell">
                    <span className={cn('rounded px-1.5 py-0.5 text-[12px] font-medium', STATUS_CLS[b.status])}>{t(`sales.status.${b.status}`)}</span>
                  </td>
                </tr>
              ))}
              {data && data.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-stone-500">
                    {search || status ? t('sales.noMatch') : t('sales.empty')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {data && data.total > data.pageSize && (
          <div className="flex items-center justify-between border-t border-stone-200 px-4 py-2.5 text-[13px] text-stone-600">
            <span className="num">
              {t('common.pageOf', { page, total: totalPages })}
            </span>
            <div className="flex gap-2">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>
                {t('common.previous')}
              </Button>
              <Button variant="secondary" disabled={page >= totalPages} onClick={() => setParam('page', String(page + 1))}>
                {t('common.next')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
