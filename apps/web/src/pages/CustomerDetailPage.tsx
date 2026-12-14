import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatINR } from '@ims/shared';
import { paymentLabel } from '@/i18n/helpers';
import { Button, cn } from '@/components/ui';
import { formatDate, upiLink, whatsappLink } from '@/lib/format';
import { useCustomer, useShop } from '@/features/sales/api';
import { CustomerFormModal, CustomerPaymentModal, balanceLabel } from '@/features/sales/CustomerModals';

type Row =
  | { kind: 'bill'; id: string; date: string; label: string; amount: number; cancelled: boolean }
  | { kind: 'payment'; id: string; date: string; label: string; amount: number };

export function CustomerDetailPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const { data, isLoading, error } = useCustomer(id);
  const shop = useShop();
  const [paying, setPaying] = useState(false);
  const [editing, setEditing] = useState(false);

  if (isLoading) return <div className="text-stone-500">{t('common.loading')}</div>;
  if (error || !data) {
    return (
      <div className="mx-auto max-w-4xl">
        <p className="text-stone-600">{t('customer.notFound')}</p>
        <Link to="/customers" className="mt-2 inline-block text-brand-700 hover:underline">
          {t('customer.back')}
        </Link>
      </div>
    );
  }

  const { customer: c, invoices, payments } = data;
  const bal = balanceLabel(c.balance);

  const rows: Row[] = [
    ...invoices.map((i) => ({
      kind: 'bill' as const,
      id: i.id,
      date: i.date,
      label: `${i.invoiceNumber}${i.paymentMode === 'CREDIT' ? ` · ${paymentLabel('CREDIT')}` : ''}`,
      amount: i.total,
      cancelled: i.status === 'CANCELLED',
    })),
    ...payments.map((p) => ({
      kind: 'payment' as const,
      id: p.id,
      date: p.date,
      label: `${t('supplier.paidBy', { mode: paymentLabel(p.mode) })}${p.note ? ` · ${p.note}` : ''}`,
      amount: p.amount,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  // A polite reminder, ready to send on WhatsApp, with a UPI link to pay instantly.
  const shopName = shop.data?.name ?? t('customer.ourShop');
  const reminder = [
    t('customer.remindHello', { name: c.name }),
    t('customer.remindPending', { shop: shopName, amount: formatINR(c.balance) }),
    shop.data?.upiId ? t('customer.remindUpi', { link: upiLink(shop.data.upiId, shopName, c.balance, 'Khata payment') }) : null,
    t('thanks.title'),
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/customers" className="inline-flex items-center gap-1 text-[13px] text-stone-600 hover:text-stone-900">
        <ArrowLeft size={15} /> {t('customer.title')}
      </Link>

      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.025em]">{c.name}</h1>
          <p className="num text-stone-500">{c.phone ?? t('customer.noMobile')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setEditing(true)}>
            {t('common.edit')}
          </Button>
          {c.balance > 0 && c.phone && (
            <a
              href={whatsappLink(reminder, c.phone)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-stone-100 px-3.5 text-sm font-medium text-stone-800 hover:bg-stone-100"
            >
              <MessageCircle size={16} /> {t('customer.sendReminder')}
            </a>
          )}
          <Button onClick={() => setPaying(true)} disabled={c.balance <= 0}>
            {t('common.recordPayment')}
          </Button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="card px-5 py-4">
          <div className="text-[13px] text-stone-500">{c.balance < 0 ? t('customer.youOweThem') : t('customer.owesYou')}</div>
          <div className={cn('num mt-0.5 text-[20px] font-medium', bal.cls)}>{c.balance < 0 ? formatINR(-c.balance) : bal.text}</div>
        </div>
        <div className="card px-5 py-4">
          <div className="text-[13px] text-stone-500">{t('supplier.bills')}</div>
          <div className="num mt-0.5 text-[20px] font-medium">{c.invoiceCount}</div>
        </div>
        <div className="col-span-2 card px-5 py-4 sm:col-span-1">
          <div className="text-[13px] text-stone-500">{t('customer.lastBill')}</div>
          <div className="num mt-0.5 text-[20px] font-medium">{c.lastInvoiceAt ? formatDate(c.lastInvoiceAt) : '—'}</div>
        </div>
      </div>

      <section className="mt-4 overflow-hidden card">
        <div className="border-b border-stone-200 px-4 py-3">
          <h2 className="font-medium">{t('customer.khata')}</h2>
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
                    {r.kind === 'bill' ? (
                      <Link to={`/sales/${r.id}`} className={cn('hover:underline', r.cancelled && 'text-stone-400 line-through')}>
                        {r.label}
                      </Link>
                    ) : (
                      <span className="text-stone-700">{r.label}</span>
                    )}
                    {r.kind === 'bill' && r.cancelled && <span className="ml-2 text-[12px] text-stone-400">{t('sales.status.CANCELLED')}</span>}
                  </td>
                  <td className={cn('num whitespace-nowrap px-4 py-2.5 text-right', r.kind === 'bill' && r.cancelled && 'text-stone-400 line-through')}>
                    {r.kind === 'bill' ? formatINR(r.amount) : ''}
                  </td>
                  <td className="num whitespace-nowrap px-4 py-2.5 text-right text-green-700">{r.kind === 'payment' ? formatINR(r.amount) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <CustomerPaymentModal open={paying} onClose={() => setPaying(false)} customer={c} />
      <CustomerFormModal open={editing} onClose={() => setEditing(false)} customer={c} />
    </div>
  );
}
