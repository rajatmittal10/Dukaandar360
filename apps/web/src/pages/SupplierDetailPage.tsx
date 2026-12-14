import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatINR } from '@ims/shared';
import { paymentLabel } from '@/i18n/helpers';
import { Button, cn } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { useSupplier } from '@/features/purchases/api';
import { SupplierFormModal, SupplierPaymentModal } from '@/features/purchases/SupplierModals';

// The statement mixes bills (we owe more) and payments (we owe less), newest first,
// like the khata page a supplier and a shop owner would compare.
// Returns lower what we owe, like a payment, but link to their purchase.
type StatementRow = { kind: 'bill' | 'payment' | 'return'; id: string; linkId?: string; date: string; label: string; amount: number; cancelled?: boolean };

export function SupplierDetailPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const { data, isLoading, error } = useSupplier(id);
  const [paying, setPaying] = useState(false);
  const [editing, setEditing] = useState(false);

  if (isLoading) return <div className="text-stone-500">{t('common.loading')}</div>;
  if (error || !data) {
    return (
      <div className="mx-auto max-w-4xl">
        <p className="text-stone-600">{t('supplier.notFound')}</p>
        <Link to="/suppliers" className="mt-2 inline-block text-brand-700 hover:underline">
          {t('supplier.back')}
        </Link>
      </div>
    );
  }

  const { supplier: s, purchases, payments, returns } = data;
  const rows: StatementRow[] = [
    ...purchases.map((p) => ({
      kind: 'bill' as const,
      id: p.id,
      date: p.billDate,
      label: p.billNumber ? t('purchase.billNumber', { no: p.billNumber }) : t('supplier.billItems', { count: p.itemCount }),
      amount: p.total,
      linkId: p.id,
    })),
    ...returns.map((r) => {
      const bill = purchases.find((p) => p.id === r.purchaseId);
      return {
        kind: 'return' as const,
        id: r.id,
        linkId: r.purchaseId,
        date: r.date,
        label: bill?.billNumber ? t('fix.statementReturnBill', { no: bill.billNumber }) : t('fix.statementReturn'),
        amount: r.total,
      };
    }),
    ...payments.map((p) => ({
      kind: 'payment' as const,
      id: p.id,
      date: p.date,
      label: `${t('supplier.paidBy', { mode: paymentLabel(p.mode) })}${p.note && p.note !== 'Paid on bill' ? ` · ${p.note}` : p.purchaseId ? ` · ${t('supplier.onBill')}` : ''}`,
      amount: p.amount,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || (a.kind === 'payment' ? -1 : 1));

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/suppliers" className="inline-flex items-center gap-1 text-[13px] text-stone-600 hover:text-stone-900">
        <ArrowLeft size={15} /> {t('supplier.title')}
      </Link>

      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.025em]">{s.name}</h1>
          <p className="text-stone-500">
            {[s.phone, s.gstin && `GSTIN ${s.gstin}`].filter(Boolean).join(' · ') || t('supplier.noContact')}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setEditing(true)}>
            {t('common.edit')}
          </Button>
          <Button onClick={() => setPaying(true)} disabled={s.balance <= 0}>
            {t('common.recordPayment')}
          </Button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="card px-5 py-4">
          <div className="text-[13px] text-stone-500">{t('supplier.youOwe')}</div>
          <div className={cn('num mt-0.5 text-[20px] font-medium', s.balance > 0 && 'text-amber-800', s.balance < 0 && 'text-green-700')}>
            {s.balance < 0 ? t('fix.advance', { amount: formatINR(-s.balance) }) : formatINR(s.balance)}
          </div>
        </div>
        <div className="card px-5 py-4">
          <div className="text-[13px] text-stone-500">{t('supplier.bills')}</div>
          <div className="num mt-0.5 text-[20px] font-medium">{s.purchaseCount}</div>
        </div>
        <div className="col-span-2 card px-5 py-4 sm:col-span-1">
          <div className="text-[13px] text-stone-500">{t('supplier.lastBought')}</div>
          <div className="num mt-0.5 text-[20px] font-medium">{s.lastPurchaseAt ? formatDate(s.lastPurchaseAt) : '—'}</div>
        </div>
      </div>

      <section className="mt-4 overflow-hidden card">
        <div className="border-b border-stone-200 px-4 py-3">
          <h2 className="font-medium">{t('supplier.statement')}</h2>
          <p className="text-[13px] text-stone-500">{t('supplier.statementHint')}</p>
        </div>
        {rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-stone-500">{t('supplier.noStatement')}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-[12px] uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-2 font-medium">{t('common.date')}</th>
                <th className="px-4 py-2 font-medium">{t('common.details')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('invoice.bill')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('common.paid')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.kind}-${r.id}`} className="border-b border-stone-100 last:border-0">
                  <td className="num whitespace-nowrap px-4 py-2.5 text-stone-600">{formatDate(r.date)}</td>
                  <td className="px-4 py-2.5">
                    {r.linkId ? (
                      <Link to={`/purchases/${r.linkId}`} className="hover:underline">
                        {r.label}
                      </Link>
                    ) : (
                      <span className="text-stone-700">{r.label}</span>
                    )}
                  </td>
                  <td className="num whitespace-nowrap px-4 py-2.5 text-right">{r.kind === 'bill' ? formatINR(r.amount) : ''}</td>
                  <td className="num whitespace-nowrap px-4 py-2.5 text-right text-green-700">{r.kind !== 'bill' ? formatINR(r.amount) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <SupplierPaymentModal open={paying} onClose={() => setPaying(false)} supplier={s} />
      <SupplierFormModal open={editing} onClose={() => setEditing(false)} supplier={s} />
    </div>
  );
}
