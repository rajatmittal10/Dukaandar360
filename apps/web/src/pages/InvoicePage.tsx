import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MessageCircle, Plus, Printer } from 'lucide-react';
import {
  formatGstRate,
  formatINR,
  formatQty,
  type InvoiceDTO,
  type Unit,
} from '@ims/shared';
import { Button, cn } from '@/components/ui';
import { formatDateTime, whatsappLink } from '@/lib/format';
import { useAuth } from '@/features/auth/authStore';
import { useCancelInvoice, useInvoice } from '@/features/sales/api';
import { UpiQr } from '@/features/billing/UpiQr';
import { SuccessCheck } from '@/components/motion';
import { ThankYou } from '@/features/billing/ThankYou';

type Paper = 'a4' | 'thermal';
const PAPER_KEY = 'ims.paper';

function readPaper(): Paper {
  try {
    return localStorage.getItem(PAPER_KEY) === 'thermal' ? 'thermal' : 'a4';
  } catch {
    return 'a4';
  }
}

export function InvoicePage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const justSaved = (location.state as { justSaved?: boolean } | null)?.justSaved;
  const isOwner = useAuth((s) => s.user?.role === 'OWNER');
  const { data: inv, isLoading, error } = useInvoice(id);
  const cancel = useCancelInvoice();
  const [paper, setPaper] = useState<Paper>(readPaper);
  const [thanks, setThanks] = useState(!!justSaved); // big thank-you right after saving

  useEffect(() => {
    try {
      localStorage.setItem(PAPER_KEY, paper);
    } catch {
      /* private mode: just don't remember */
    }
  }, [paper]);

  // F2 from the bill goes straight to a new bill, like at the counter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        navigate('/billing');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  if (isLoading) return <div className="text-stone-500">{t('common.loading')}</div>;
  if (error || !inv) {
    return (
      <div className="mx-auto max-w-3xl">
        <p className="text-stone-600">{t('invoice.notFound')}</p>
        <Link to="/sales" className="mt-2 inline-block text-brand-700 hover:underline">
          {t('invoice.back')}
        </Link>
      </div>
    );
  }

  const due = inv.total - inv.paidAmount;
  const cancelled = inv.status === 'CANCELLED';

  async function onCancel() {
    if (!confirm(t('invoice.cancelConfirm', { no: inv!.invoiceNumber }))) return;
    await cancel.mutateAsync(inv!.id);
  }

  return (
    <div className="mx-auto max-w-3xl">
      {/* Paper size for printing: thermal receipt printers are 80mm wide. */}
      {paper === 'thermal' && <style>{'@page { size: 80mm auto; margin: 3mm; }'}</style>}
      {paper === 'a4' && <style>{'@page { size: A4; margin: 12mm; }'}</style>}

      <div className="print:hidden">
        <Link to="/sales" className="inline-flex items-center gap-1 text-[13px] text-stone-600 hover:text-stone-900">
          <ArrowLeft size={15} /> {t('invoice.back')}
        </Link>

        {justSaved && !cancelled && (
          <div role="status" className="mt-3 flex animate-[sheet-in_0.4s_cubic-bezier(0.22,1,0.36,1)] items-center gap-3 rounded-[16px] bg-green-50 px-4 py-3 text-[15px] font-medium text-green-700">
            <SuccessCheck size={28} /> {t('invoice.saved', { no: inv.invoiceNumber })}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button onClick={() => window.print()}>
            <Printer size={16} /> {t('invoice.print')}
          </Button>
          <select
            aria-label={t('invoice.paperSize')}
            value={paper}
            onChange={(e) => setPaper(e.target.value as Paper)}
            className="h-9 rounded-[10px] bg-stone-100 px-2 text-sm"
          >
            <option value="a4">{t('invoice.paperA4')}</option>
            <option value="thermal">{t('invoice.paperThermal')}</option>
          </select>
          <a
            href={whatsappLink(whatsappText(inv), inv.customer?.phone)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-stone-100 px-3.5 text-sm font-medium text-stone-800 hover:bg-stone-100"
          >
            <MessageCircle size={16} /> {t('invoice.whatsapp')}
          </a>
          <Button variant="secondary" onClick={() => navigate('/billing')}>
            <Plus size={16} /> {t('invoice.newBill')} <span className="text-[12px] text-stone-400">F2</span>
          </Button>
          {isOwner && !cancelled && (
            <Button variant="danger" className="ml-auto" onClick={onCancel} loading={cancel.isPending}>
              {t('invoice.cancelBill')}
            </Button>
          )}
        </div>
      </div>

      {/* ── The printable bill ── */}
      <article
        className={cn(
          'relative mt-4 card print:mt-0 print:rounded-none print:shadow-none',
          paper === 'thermal' ? 'mx-auto max-w-[80mm] p-3 text-[12px] print:max-w-none print:p-0' : 'p-6 sm:p-8 print:p-0',
        )}
      >
        {cancelled && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="-rotate-12 rounded border-4 border-red-600/60 px-4 py-1 text-[28px] font-bold uppercase tracking-widest text-red-600/60">
              {t('invoice.cancelled')}
            </span>
          </div>
        )}

        <header className={cn(paper === 'thermal' ? 'text-center' : 'flex flex-wrap justify-between gap-4')}>
          <div>
            <h1 className={cn('font-semibold tracking-tight', paper === 'thermal' ? 'text-[15px]' : 'text-[20px]')}>{inv.shop.name}</h1>
            {inv.shop.address && <p className="text-stone-600">{inv.shop.address}</p>}
            {inv.shop.phone && <p className="text-stone-600">{t('invoice.phone')}: {inv.shop.phone}</p>}
            {inv.shop.gstin && <p className="text-stone-600">GSTIN: {inv.shop.gstin}</p>}
          </div>
          <div className={cn(paper === 'thermal' ? 'mt-2 border-y border-dashed border-stone-400 py-1' : 'text-right')}>
            <p className="font-semibold uppercase tracking-wide">{inv.shop.gstin ? t('invoice.taxInvoice') : t('invoice.bill')}</p>
            <p className="num">{inv.invoiceNumber}</p>
            <p className="num text-stone-600">{formatDateTime(inv.date)}</p>
          </div>
        </header>

        {(inv.customer || inv.customerName) && (
          <p className={cn('text-stone-700', paper === 'thermal' ? 'mt-2' : 'mt-5')}>
            <span className="text-stone-500">{t('invoice.customer')}: </span>
            {inv.customerName ?? inv.customer?.name}
            {inv.customer?.phone && <span className="num"> · {inv.customer.phone}</span>}
          </p>
        )}

        <table className={cn('w-full text-left', paper === 'thermal' ? 'mt-2' : 'mt-5 text-sm')}>
          <thead className="border-b border-stone-300 text-stone-500">
            <tr>
              <th className="py-1.5 pr-2 font-medium">{t('invoice.item')}</th>
              <th className="py-1.5 pr-2 text-right font-medium">{t('invoice.qty')}</th>
              <th className="py-1.5 pr-2 text-right font-medium">{t('invoice.rate')}</th>
              <th className="py-1.5 text-right font-medium">{t('invoice.amount')}</th>
            </tr>
          </thead>
          <tbody>
            {inv.items.map((i) => (
              <tr key={i.id} className="border-b border-stone-100 align-top">
                <td className="py-1.5 pr-2">
                  {i.name}
                  {inv.shop.gstin && paper === 'a4' && <span className="ml-1 text-[11px] text-stone-400">{t('invoice.gst')} {formatGstRate(i.gstRate)}</span>}
                </td>
                <td className="num whitespace-nowrap py-1.5 pr-2 text-right">
                  {formatQty(i.quantity)} {paper === 'a4' && <span className="text-stone-500">{t(`labels.units.${i.unit as Unit}`)}</span>}
                </td>
                <td className="num whitespace-nowrap py-1.5 pr-2 text-right">{formatINR(i.unitPrice)}</td>
                <td className="num whitespace-nowrap py-1.5 text-right">{formatINR(Math.round(i.unitPrice * i.quantity))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className={cn('mt-3 flex gap-6', paper === 'thermal' ? 'flex-col' : 'flex-wrap items-start justify-between')}>
          {/* GST breakup (GST-registered shops): tax is split equally into CGST and SGST for sales within the state. */}
          {inv.shop.gstin ? <GstSummary inv={inv} compact={paper === 'thermal'} /> : <div />}

          <dl className={cn('space-y-1', paper === 'thermal' ? 'w-full' : 'w-64')}>
            <Line label={t('invoice.subtotal')} value={formatINR(inv.subtotal)} />
            {inv.discount > 0 && <Line label={t('invoice.discount')} value={`− ${formatINR(inv.discount)}`} />}
            {inv.roundOff !== 0 && <Line label={t('invoice.roundOff')} value={formatINR(inv.roundOff)} />}
            <div className="flex justify-between border-t border-stone-300 pt-1.5 text-[16px] font-semibold">
              <dt>{t('invoice.total')}</dt>
              <dd className="num">{formatINR(inv.total)}</dd>
            </div>
            <Line label={t('invoice.paid', { mode: t(`labels.payment.${inv.paymentMode === 'CREDIT' ? 'CASH' : (inv.paymentMode as 'CASH' | 'UPI' | 'CARD' | 'BANK')}`) })} value={formatINR(inv.paidAmount)} />
            {due > 0 && !cancelled && (
              <div className="flex justify-between font-medium text-amber-800">
                <dt>{t('invoice.balanceDue')}</dt>
                <dd className="num">{formatINR(due)}</dd>
              </div>
            )}
          </dl>
        </div>

        {due > 0 && !cancelled && inv.shop.upiId && (
          <div className="mt-4 flex flex-col items-center border-t border-dashed border-stone-300 pt-3">
            <p className="mb-1 text-[12px] text-stone-600">{t('invoice.scanToPay', { amount: formatINR(due) })}</p>
            <UpiQr upiId={inv.shop.upiId} payeeName={inv.shop.name} amount={due} note={inv.invoiceNumber} size={paper === 'thermal' ? 120 : 140} />
          </div>
        )}

        <div className="mt-6 border-t border-dashed border-stone-300 pt-4 text-center">
          <p className={cn('font-semibold tracking-[-0.01em]', paper === 'thermal' ? 'text-[14px]' : 'text-[17px]')}>
            {(inv.customerName ?? inv.customer?.name)
              ? t('invoice.thanksName', { name: (inv.customerName ?? inv.customer?.name)!.split(' ')[0] ?? '' })
              : t('invoice.thanks')}
          </p>
        </div>
      </article>
      <ThankYou
        open={thanks && !cancelled}
        onClose={() => setThanks(false)}
        customerName={inv.customerName ?? inv.customer?.name ?? null}
        invoiceNumber={inv.invoiceNumber}
        total={inv.total}
      />
    </div>
  );
}

function GstSummary({ inv, compact }: { inv: InvoiceDTO; compact: boolean }) {
  const byRate = new Map<number, { taxable: number; tax: number }>();
  for (const i of inv.items) {
    const row = byRate.get(i.gstRate) ?? { taxable: 0, tax: 0 };
    row.taxable += i.lineTotal - i.taxAmount;
    row.tax += i.taxAmount;
    byRate.set(i.gstRate, row);
  }
  return (
    <table className={cn('text-[11px] text-stone-600', compact ? 'w-full' : '')}>
      <thead>
        <tr className="border-b border-stone-200">
          <th className="py-1 pr-3 text-left font-medium">{i18n.t('invoice.gst')}</th>
          <th className="py-1 pr-3 text-right font-medium">{i18n.t('invoice.taxable')}</th>
          <th className="py-1 pr-3 text-right font-medium">{i18n.t('invoice.cgst')}</th>
          <th className="py-1 text-right font-medium">{i18n.t('invoice.sgst')}</th>
        </tr>
      </thead>
      <tbody>
        {[...byRate.entries()].map(([rate, r]) => {
          const cgst = Math.floor(r.tax / 2);
          return (
            <tr key={rate}>
              <td className="py-0.5 pr-3">{formatGstRate(rate)}</td>
              <td className="num py-0.5 pr-3 text-right">{formatINR(r.taxable)}</td>
              <td className="num py-0.5 pr-3 text-right">{formatINR(cgst)}</td>
              <td className="num py-0.5 text-right">{formatINR(r.tax - cgst)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-stone-600">{label}</dt>
      <dd className="num">{value}</dd>
    </div>
  );
}

/** Plain-text bill for WhatsApp. Free: opens WhatsApp with the message ready to send. */
function whatsappText(inv: InvoiceDTO): string {
  const lines = inv.items.map((i) => `${i.name} × ${formatQty(i.quantity)} = ${formatINR(i.lineTotal)}`);
  const due = inv.total - inv.paidAmount;
  return [
    `*${inv.shop.name}*`,
    `${i18n.t('invoice.bill')} ${inv.invoiceNumber} · ${formatDateTime(inv.date)}`,
    '',
    ...lines,
    '',
    inv.discount > 0 ? `${i18n.t('invoice.discount')}: − ${formatINR(inv.discount)}` : null,
    `*${i18n.t('invoice.total')}: ${formatINR(inv.total)}*`,
    due > 0 ? `${i18n.t('invoice.balanceDue')}: ${formatINR(due)}` : i18n.t('invoice.paidInFull'),
  ]
    .filter((l) => l !== null)
    .join('\n');
}
