import { useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { tMessage } from '@/i18n/helpers';
import { formatINR } from '@ims/shared';
import { Button, PageHeader, cn } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { usePurchases } from '@/features/purchases/api';

export function PurchasesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') ?? 1);
  const { data, isLoading, isError, error, isPlaceholderData } = usePurchases(page);
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={t('purchase.title')}
        subtitle={t('purchase.subtitle')}
        actions={
          <Button onClick={() => navigate('/purchases/new')}>
            <Plus size={16} /> {t('purchase.new')}
          </Button>
        }
      />

      <div className="mt-5 overflow-hidden card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-[12px] uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t('common.date')}</th>
                <th className="px-4 py-2.5 font-medium">{t('purchase.supplier')}</th>
                <th className="hidden px-4 py-2.5 font-medium sm:table-cell">{t('purchase.billNo')}</th>
                <th className="hidden px-4 py-2.5 text-right font-medium md:table-cell">{t('purchase.items')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('invoice.total')}</th>
                <th className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">{t('purchase.paidOnBill')}</th>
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
                    {t('purchase.loadError')} {tMessage(error.message)}
                  </td>
                </tr>
              )}
              {data?.items.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => navigate(`/purchases/${p.id}`)}
                  className={cn('cursor-pointer border-b border-stone-100 last:border-0 hover:bg-stone-50', p.status === 'CANCELLED' && 'text-stone-400')}
                >
                  <td className="num whitespace-nowrap px-4 py-2.5 text-stone-600">{formatDate(p.billDate)}</td>
                  <td className="px-4 py-2.5 font-medium">{p.supplier?.name ?? <span className="font-normal text-stone-500">{t('purchase.noSupplier')}</span>}
                    {p.hasPhoto && <Camera size={14} aria-label={t('purchase.photoAttached')} className="ml-1.5 inline text-stone-400" />}
                    {p.status === 'CANCELLED' && (
                      <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 text-[11px] font-medium text-stone-500">{t('sales.status.CANCELLED')}</span>
                    )}
                    {p.status !== 'CANCELLED' && p.returnedTotal > 0 && (
                      <span className="ml-2 rounded bg-green-50 px-1.5 py-0.5 text-[11px] font-medium text-green-700">{t('fix.returnedTag')}</span>
                    )}
                  </td>
                  <td className="hidden px-4 py-2.5 text-stone-600 sm:table-cell">{p.billNumber ?? '—'}</td>
                  <td className="num hidden px-4 py-2.5 text-right text-stone-600 md:table-cell">{p.itemCount}</td>
                  <td className={cn('num whitespace-nowrap px-4 py-2.5 text-right font-medium', p.status === 'CANCELLED' && 'line-through')}>{formatINR(p.total)}</td>
                  <td
                    className={cn(
                      'num hidden whitespace-nowrap px-4 py-2.5 text-right sm:table-cell',
                      p.status !== 'CANCELLED' && p.paidAmount + p.returnedTotal < p.total ? 'text-amber-800' : 'text-stone-600',
                    )}
                  >
                    {formatINR(p.paidAmount)}
                  </td>
                </tr>
              ))}
              {data && data.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <div className="font-medium">{t('purchase.empty')}</div>
                    <p className="mt-1 text-stone-500">{t('purchase.emptyHint')}</p>
                    <Button className="mt-4" onClick={() => navigate('/purchases/new')}>
                      <Plus size={16} /> {t('purchase.first')}
                    </Button>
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
              <Button variant="secondary" disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) })}>
                {t('common.previous')}
              </Button>
              <Button variant="secondary" disabled={page >= totalPages} onClick={() => setParams({ page: String(page + 1) })}>
                {t('common.next')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
