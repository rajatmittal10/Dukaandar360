import { BillPhotoCard } from '@/features/purchases/BillPhoto';
import { useState } from 'react';
import { Button, ErrorBanner, cn } from '@/components/ui';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, Pencil, Undo2 } from 'lucide-react';
import { useAuth } from '@/features/auth/authStore';
import { EditPurchaseModal, ReturnModal } from '@/features/purchases/FixPurchase';
import { tMessage } from '@/i18n/helpers';
import { useTranslation } from 'react-i18next';
import { SuccessCheck } from '@/components/motion';
import { formatGstRate, formatINR, formatQty, type Unit } from '@ims/shared';
import { formatDate, formatDateTime } from '@/lib/format';
import { useCancelPurchase, usePurchase } from '@/features/purchases/api';

export function PurchaseDetailPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const location = useLocation();
  const state = location.state as { justSaved?: boolean; photoFailed?: boolean } | null;
  const justSaved = state?.justSaved;
  const { data: p, isLoading, error } = usePurchase(id);
  const isOwner = useAuth((s) => s.user?.role === 'OWNER');
  const cancel = useCancelPurchase(id);
  const [editing, setEditing] = useState(false);
  const [returning, setReturning] = useState(false);
  const [cancelError, setCancelError] = useState<string>();

  if (isLoading) return <div className="text-stone-500">{t('common.loading')}</div>;
  if (error || !p) {
    return (
      <div className="mx-auto max-w-4xl">
        <p className="text-stone-600">{t('purchase.notFound')}</p>
        <Link to="/purchases" className="mt-2 inline-block text-brand-700 hover:underline">
          {t('purchase.back')}
        </Link>
      </div>
    );
  }

  const cancelled = p.status === 'CANCELLED';
  const hasReturns = p.returns.length > 0;
  const canReturnSomething = p.items.some((i) => i.quantity - i.returnedQty > 0);
  // What is still owed for THIS bill: total, minus paid on the bill, minus returns.
  const unpaid = p.total - p.paidAmount - p.returnedTotal;

  async function onCancel() {
    if (!p || !confirm(t('fix.cancelConfirm'))) return;
    setCancelError(undefined);
    try {
      await cancel.mutateAsync();
    } catch (err) {
      setCancelError(err instanceof Error ? tMessage(err.message) : t('common.couldNotSave'));
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/purchases" className="inline-flex items-center gap-1 text-[13px] text-stone-600 hover:text-stone-900">
        <ArrowLeft size={15} /> {t('purchase.title')}
      </Link>

      {justSaved && (
        <div role="status" className="mt-3 flex animate-[sheet-in_0.4s_cubic-bezier(0.22,1,0.36,1)] items-center gap-3 rounded-[16px] bg-green-50 px-4 py-3 text-[15px] font-medium text-green-700">
          <SuccessCheck size={28} /> {t('purchase.saved', { count: p.itemCount })}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.025em]">
            {p.supplier ? (
              <>
                {t('purchase.from')}{' '}
                <Link to={`/suppliers/${p.supplier.id}`} className="hover:underline">
                  {p.supplier.name}
                </Link>
              </>
            ) : (
              t('purchase.one')
            )}
          </h1>
          <p className="text-stone-500">
            {p.billNumber ? `${t('purchase.billNumber', { no: p.billNumber })} · ` : ''}
            {formatDate(p.billDate)}
          </p>
        </div>
        <p className="text-[12px] text-stone-400">{t('purchase.entered', { when: formatDateTime(p.createdAt) })}</p>
      </div>

      {cancelled && (
        <div role="status" className="mt-4 flex items-start gap-3 rounded-[16px] bg-red-50 px-4 py-3 text-red-700">
          <Ban size={20} className="mt-0.5 shrink-0" />
          <div>
            <div className="font-semibold">{t('fix.cancelledTitle', { when: p.cancelledAt ? formatDateTime(p.cancelledAt) : '' })}</div>
            <div className="text-[13px]">{t('fix.cancelledBody')}</div>
          </div>
        </div>
      )}

      {isOwner && !cancelled && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setEditing(true)} disabled={hasReturns} title={hasReturns ? t('fix.noEditAfterReturn') : undefined}>
            <Pencil size={15} /> {t('common.edit')}
          </Button>
          <Button variant="secondary" onClick={() => setReturning(true)} disabled={!canReturnSomething}>
            <Undo2 size={15} /> {t('fix.returnButton')}
          </Button>
          <Button variant="danger" onClick={onCancel} loading={cancel.isPending}>
            <Ban size={15} /> {t('fix.cancelButton')}
          </Button>
        </div>
      )}
      {hasReturns && !cancelled && isOwner && <p className="mt-2 text-[12px] text-stone-500">{t('fix.noEditAfterReturn')}</p>}
      {cancelError && (
        <div className="mt-3">
          <ErrorBanner message={cancelError} />
        </div>
      )}

      <section className={cn('mt-5 overflow-hidden card', cancelled && 'opacity-70')}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-[12px] uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t('invoice.item')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('invoice.qty')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('invoice.rate')}</th>
                <th className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">{t('invoice.gst')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('invoice.amount')}</th>
              </tr>
            </thead>
            <tbody>
              {p.items.map((i) => (
                <tr key={i.id} className="border-b border-stone-100 last:border-0">
                  <td className="px-4 py-2.5">
                    {i.productId ? (
                      <Link to={`/inventory/${i.productId}`} className="hover:underline">
                        {i.name}
                      </Link>
                    ) : (
                      i.name
                    )}
                  </td>
                  <td className="num whitespace-nowrap px-4 py-2.5 text-right">
                    {formatQty(i.quantity)} <span className="text-stone-500">{t(`labels.units.${i.unit as Unit}`)}</span>
                    {i.returnedQty > 0 && (
                      <div className="text-[12px] font-medium text-green-700">{t('fix.returnedQty', { qty: formatQty(i.returnedQty) })}</div>
                    )}
                  </td>
                  <td className="num whitespace-nowrap px-4 py-2.5 text-right">{formatINR(i.unitCost)}</td>
                  <td className="num hidden px-4 py-2.5 text-right text-stone-600 sm:table-cell">{formatGstRate(i.gstRate)}</td>
                  <td className="num whitespace-nowrap px-4 py-2.5 text-right font-medium">{formatINR(i.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="ml-auto max-w-sm space-y-1.5 border-t border-stone-200 p-4 text-sm">
          <Row label={t('invoice.subtotal')} value={formatINR(p.subtotal)} />
          <Row label={t('invoice.gst')} value={formatINR(p.taxTotal)} />
          {p.adjustment !== 0 && <Row label={t('purchase.roundOffDiscount')} value={formatINR(p.adjustment)} />}
          <div className="flex justify-between border-t border-stone-200 pt-2 font-medium">
            <dt>{t('invoice.total')}</dt>
            <dd className="num text-[16px]">{formatINR(p.total)}</dd>
          </div>
          <Row label={t('purchase.paidOnBill')} value={formatINR(p.paidAmount)} />
          {p.returnedTotal > 0 && (
            <div className="flex justify-between gap-3 text-green-700">
              <dt>{t('fix.returnedRow')}</dt>
              <dd className="num">− {formatINR(p.returnedTotal)}</dd>
            </div>
          )}
          {!cancelled && unpaid > 0 && (
            <div className="flex justify-between text-amber-800">
              <dt>{t('purchase.leftUnpaid')}</dt>
              <dd className="num">{formatINR(unpaid)}</dd>
            </div>
          )}
        </dl>
      </section>

      {hasReturns && (
        <section className="mt-4 card p-5">
          <h2 className="text-[17px] font-semibold">{t('fix.returnsTitle')}</h2>
          <ul className="mt-2 divide-y divide-stone-100">
            {p.returns.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <div className="num text-stone-600">{formatDate(r.date)}</div>
                  <div>
                    {r.items.map((i) => `${i.name} × ${formatQty(i.quantity)} ${t(`labels.units.${i.unit as Unit}`)}`).join(', ')}
                  </div>
                  {r.note && <div className="text-[12px] text-stone-500">{r.note}</div>}
                </div>
                <span className="num shrink-0 font-medium text-green-700">− {formatINR(r.total)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {state?.photoFailed && (
        <div className="mt-4">
          <ErrorBanner message={t('purchase.photoFailed')} />
        </div>
      )}
      <div className="mt-4">
        <BillPhotoCard purchaseId={p.id} hasPhoto={p.hasPhoto} />
      </div>

      {editing && <EditPurchaseModal open onClose={() => setEditing(false)} purchase={p} />}
      {returning && <ReturnModal open onClose={() => setReturning(false)} purchase={p} />}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-stone-600">{label}</dt>
      <dd className="num">{value}</dd>
    </div>
  );
}
