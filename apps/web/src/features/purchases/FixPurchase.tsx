import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Undo2, X } from 'lucide-react';
import {
  GST_RATES,
  calcBill,
  calcLine,
  formatGstRate,
  formatINR,
  formatQty,
  toPaise,
  toRupees,
  type PurchaseDetailDTO,
  type Unit,
} from '@ims/shared';
import { Modal } from '@/components/Modal';
import { Button, ErrorBanner, Field, cn } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { isMoneyText, isQtyText, isSignedMoneyText, todayISO } from '@/lib/format';
import { isoDay } from '@/features/staff/api';
import { useReturnPurchase, useUpdatePurchase } from './api';

const messageOf = (err: unknown, fallback: string) =>
  err instanceof ApiError && err.fields
    ? (Object.values(err.fields).flat().filter(Boolean)[0] ?? err.message)
    : err instanceof Error
      ? err.message
      : fallback;

const inputCls =
  'num h-9 rounded-[10px] bg-stone-100 px-2.5 text-sm focus:bg-surface focus:outline-none focus:ring-4 focus:ring-brand-600/25';

// ── Edit: fix quantities, rates, GST, bill number, date, round-off ──

export function EditPurchaseModal({ open, onClose, purchase }: { open: boolean; onClose: () => void; purchase: PurchaseDetailDTO }) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={t('fix.editTitle')}>
      <EditForm purchase={purchase} onDone={onClose} />
    </Modal>
  );
}

function EditForm({ purchase: p, onDone }: { purchase: PurchaseDetailDTO; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useUpdatePurchase(p.id);
  const [billNumber, setBillNumber] = useState(p.billNumber ?? '');
  const [billDate, setBillDate] = useState(isoDay(new Date(p.billDate)));
  const [adjustment, setAdjustment] = useState(p.adjustment ? String(toRupees(p.adjustment)) : '');
  const [lines, setLines] = useState(
    p.items.map((i) => ({
      id: i.id,
      name: i.name,
      unit: i.unit as Unit,
      qty: String(i.quantity),
      rate: String(toRupees(i.unitCost)),
      gst: String(i.gstRate),
      removed: false,
    })),
  );
  const [error, setError] = useState<string>();

  const kept = lines.filter((l) => !l.removed);
  const valid = (l: (typeof lines)[number]) => isQtyText(l.qty) && isMoneyText(l.rate);
  const amounts = kept.map((l) => (valid(l) ? calcLine(Number(l.qty), toPaise(l.rate), Number(l.gst)) : calcLine(0, 0, 0)));
  const adjPaise = isSignedMoneyText(adjustment) ? toPaise(adjustment) : 0;
  const totals = calcBill(amounts, adjPaise);
  const change = totals.total - p.total;

  const update = (id: string, patch: Partial<(typeof lines)[number]>) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (kept.length === 0) return setError(t('fix.errKeepOne'));
    if (kept.some((l) => !valid(l))) return setError(t('fix.errLines'));
    if (adjustment && !isSignedMoneyText(adjustment)) return setError(t('purchase.errAdjust'));
    if (p.paidAmount > totals.total) return setError(t('fix.errPaidMore', { amount: formatINR(p.paidAmount) }));
    try {
      await save.mutateAsync({
        billNumber: billNumber.trim() || null,
        billDate,
        adjustment: adjPaise,
        items: kept.map((l) => ({ id: l.id, quantity: Number(l.qty), unitCost: toPaise(l.rate), gstRate: Number(l.gst) })),
      });
      onDone();
    } catch (err) {
      setError(messageOf(err, t('common.couldNotSave')));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" onKeyDown={(e) => e.key === 'Enter' && e.target instanceof HTMLInputElement && e.preventDefault()}>
      <ErrorBanner message={error} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('purchase.billNumberLabel')} placeholder={t('common.optional')} value={billNumber} onChange={(e) => setBillNumber(e.target.value)} />
        <Field label={t('purchase.billDate')} type="date" max={todayISO()} value={billDate} onChange={(e) => setBillDate(e.target.value)} />
      </div>

      <ul className="space-y-2">
        {lines.map((l) => (
          <li key={l.id} className={cn('rounded-[14px] bg-stone-100/70 p-3', l.removed && 'opacity-60')}>
            <div className="flex items-center justify-between gap-2">
              <span className={cn('truncate font-medium', l.removed && 'line-through')}>{l.name}</span>
              <button
                type="button"
                onClick={() => update(l.id, { removed: !l.removed })}
                className="flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[12px] font-medium text-stone-600 hover:bg-stone-200 hover:text-stone-900"
              >
                {l.removed ? (
                  <>
                    <Undo2 size={13} /> {t('fix.keepLine')}
                  </>
                ) : (
                  <>
                    <X size={13} /> {t('fix.removeLine')}
                  </>
                )}
              </button>
            </div>
            {!l.removed && (
              <div className="mt-2 grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="mb-1 block text-[12px] text-stone-500">
                    {t('invoice.qty')} ({t(`labels.units.${l.unit}`)})
                  </span>
                  <input inputMode="decimal" value={l.qty} onChange={(e) => update(l.id, { qty: e.target.value })} className={cn(inputCls, 'w-full')} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[12px] text-stone-500">{t('purchase.rate')}</span>
                  <input inputMode="decimal" value={l.rate} onChange={(e) => update(l.id, { rate: e.target.value })} className={cn(inputCls, 'w-full')} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[12px] text-stone-500">{t('invoice.gst')}</span>
                  <select value={l.gst} onChange={(e) => update(l.id, { gst: e.target.value })} className="h-9 w-full rounded-[10px] bg-stone-100 px-2 text-sm focus:outline-none">
                    {GST_RATES.map((r) => (
                      <option key={r} value={r}>
                        {formatGstRate(r)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="text-[12px] text-stone-500">{t('fix.newItemsHint')}</p>

      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-stone-600">
          {t('purchase.roundOffDiscount')}
          <span className="block text-[11px] text-stone-400">{t('purchase.minusHint')}</span>
        </span>
        <input aria-label={t('purchase.roundOffDiscount')} inputMode="decimal" placeholder="0" value={adjustment} onChange={(e) => setAdjustment(e.target.value)} className={cn(inputCls, 'w-28 shrink-0 text-right')} />
      </div>

      <dl className="space-y-1 rounded-[14px] bg-stone-100 p-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-stone-600">{t('fix.oldTotal')}</dt>
          <dd className="num">{formatINR(p.total)}</dd>
        </div>
        <div className="flex justify-between font-semibold">
          <dt>{t('fix.newTotal')}</dt>
          <dd className="num">{formatINR(totals.total)}</dd>
        </div>
        {p.supplier && change !== 0 && (
          <p className={cn('pt-1 text-[13px]', change > 0 ? 'text-amber-700' : 'text-green-700')}>
            {change > 0
              ? t('fix.oweMore', { name: p.supplier.name, amount: formatINR(change) })
              : t('fix.oweLess', { name: p.supplier.name, amount: formatINR(-change) })}
          </p>
        )}
      </dl>

      <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" loading={save.isPending}>
          {t('common.saveChanges')}
        </Button>
      </div>
    </form>
  );
}

// ── Return: send some goods back to the supplier ──

export function ReturnModal({ open, onClose, purchase }: { open: boolean; onClose: () => void; purchase: PurchaseDetailDTO }) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={t('fix.returnTitle')}>
      <ReturnForm purchase={purchase} onDone={onClose} />
    </Modal>
  );
}

function ReturnForm({ purchase: p, onDone }: { purchase: PurchaseDetailDTO; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useReturnPurchase(p.id);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  const lines = p.items
    .map((i) => ({ ...i, canReturn: Math.round((i.quantity - i.returnedQty) * 1000) / 1000 }))
    .filter((i) => i.canReturn > 0);
  const picked = lines.filter((l) => (qty[l.id] ?? '').trim() !== '');
  const tooMany = picked.find((l) => !isQtyText(qty[l.id]!) || Number(qty[l.id]) > l.canReturn);
  const credit = Math.min(
    calcBill(picked.filter((l) => l !== tooMany).map((l) => calcLine(Number(qty[l.id]), l.unitCost, l.gstRate))).total,
    p.total - p.returnedTotal,
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (picked.length === 0) return setError(t('fix.errPickReturn'));
    if (tooMany) return setError(t('fix.errTooMany', { name: tooMany.name, qty: formatQty(tooMany.canReturn) }));
    try {
      await save.mutateAsync({
        date,
        note: note.trim() || undefined,
        items: picked.map((l) => ({ purchaseItemId: l.id, quantity: Number(qty[l.id]) })),
      });
      onDone();
    } catch (err) {
      setError(messageOf(err, t('common.couldNotSave')));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" onKeyDown={(e) => e.key === 'Enter' && e.target instanceof HTMLInputElement && e.preventDefault()}>
      <ErrorBanner message={error} />
      <p className="text-[14px] text-stone-600">{t('fix.returnHint')}</p>

      {lines.length === 0 ? (
        <p className="rounded-[14px] bg-stone-100 p-4 text-center text-stone-500">{t('fix.nothingToReturn')}</p>
      ) : (
        <ul className="space-y-2">
          {lines.map((l) => {
            const unit = t(`labels.units.${l.unit as Unit}`);
            return (
              <li key={l.id} className="flex items-center gap-3 rounded-[14px] bg-stone-100/70 p-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{l.name}</div>
                  <div className="text-[12px] text-stone-500">
                    {t('fix.canReturn', { qty: formatQty(l.canReturn), unit, rate: formatINR(l.unitCost) })}
                  </div>
                </div>
                <button type="button" onClick={() => setQty((q) => ({ ...q, [l.id]: String(l.canReturn) }))} className="shrink-0 rounded-full px-2 py-1 text-[12px] font-medium text-brand-700 hover:bg-brand-50">
                  {t('fix.all')}
                </button>
                <input
                  aria-label={t('fix.qtyToReturn', { name: l.name })}
                  inputMode="decimal"
                  placeholder="0"
                  value={qty[l.id] ?? ''}
                  onChange={(e) => setQty((q) => ({ ...q, [l.id]: e.target.value }))}
                  className={cn(inputCls, 'w-20 shrink-0 text-right', qty[l.id] && tooMany?.id === l.id && 'ring-2 ring-red-500')}
                />
              </li>
            );
          })}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label={t('common.date')} type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
        <Field label={t('common.note')} placeholder={t('fix.notePlaceholder')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      </div>

      <div className="flex items-center justify-between rounded-[14px] bg-stone-100 p-3 text-sm">
        <span className="text-stone-600">{p.supplier ? t('fix.creditWith', { name: p.supplier.name }) : t('fix.credit')}</span>
        <span className="num text-[17px] font-semibold text-green-700">{formatINR(credit)}</span>
      </div>

      <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" loading={save.isPending} disabled={lines.length === 0}>
          {t('fix.saveReturn')}
        </Button>
      </div>
    </form>
  );
}
