import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { tMessage } from '@/i18n/helpers';
import { formatINR } from '@ims/shared';
import { Button, PageHeader, cn } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { useSuppliers } from '@/features/purchases/api';
import { SupplierFormModal } from '@/features/purchases/SupplierModals';

export function SuppliersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data, isLoading, isError, error } = useSuppliers();
  const [adding, setAdding] = useState(false);
  const totalOwed = data?.reduce((s, x) => s + Math.max(0, x.balance), 0) ?? 0;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={t('supplier.title')}
        subtitle={
          data && data.length > 0 ? (
            <>
              {t('supplier.owedTotal')} <span className="num font-medium text-stone-800">{formatINR(totalOwed)}</span>
            </>
          ) : (
            t('supplier.subtitle')
          )
        }
        actions={
          <Button variant="secondary" onClick={() => setAdding(true)}>
            <Plus size={16} /> {t('supplier.add')}
          </Button>
        }
      />

      <div className="mt-5 overflow-hidden card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-[12px] uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t('purchase.supplier')}</th>
                <th className="hidden px-4 py-2.5 font-medium sm:table-cell">{t('common.phone')}</th>
                <th className="hidden px-4 py-2.5 text-right font-medium md:table-cell">{t('supplier.bills')}</th>
                <th className="hidden px-4 py-2.5 font-medium md:table-cell">{t('supplier.lastBought')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('supplier.youOwe')}</th>
              </tr>
            </thead>
            <tbody>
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
                    {t('supplier.loadError')} {tMessage(error.message)}
                  </td>
                </tr>
              )}
              {data?.map((s) => (
                <tr
                  key={s.id}
                  onClick={() => navigate(`/suppliers/${s.id}`)}
                  className="cursor-pointer border-b border-stone-100 last:border-0 hover:bg-stone-50"
                >
                  <td className="px-4 py-2.5 font-medium">{s.name}</td>
                  <td className="num hidden px-4 py-2.5 text-stone-600 sm:table-cell">{s.phone ?? '—'}</td>
                  <td className="num hidden px-4 py-2.5 text-right text-stone-600 md:table-cell">{s.purchaseCount}</td>
                  <td className="num hidden px-4 py-2.5 text-stone-600 md:table-cell">{s.lastPurchaseAt ? formatDate(s.lastPurchaseAt) : '—'}</td>
                  <td className={cn('num whitespace-nowrap px-4 py-2.5 text-right font-medium', s.balance > 0 ? 'text-amber-800' : s.balance < 0 ? 'text-green-700' : 'text-stone-400')}>
                    {s.balance < 0 ? t('fix.advance', { amount: formatINR(-s.balance) }) : formatINR(s.balance)}
                  </td>
                </tr>
              ))}
              {data && data.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-stone-500">
                    {t('supplier.empty')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <SupplierFormModal open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
