import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatGstRate, formatINR, formatQty } from '@ims/shared';
import { formatDateTime } from '@/lib/format';
import { Button, cn } from '@/components/ui';
import { useAuth } from '@/features/auth/authStore';
import { useArchiveProduct, useProduct } from '@/features/inventory/api';
import { ProductFormModal } from '@/features/inventory/ProductFormModal';
import { StockAdjustModal } from '@/features/inventory/StockAdjustModal';
import { StockBadge } from '@/features/inventory/StockBadge';

export function ProductDetailPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const isOwner = useAuth((s) => s.user?.role === 'OWNER');
  const { data, isLoading, error } = useProduct(id);
  const archive = useArchiveProduct();
  const [editing, setEditing] = useState(false);
  const [adjusting, setAdjusting] = useState(false);

  if (isLoading) return <div className="text-stone-500">{t('common.loading')}</div>;
  if (error || !data) {
    return (
      <div className="mx-auto max-w-6xl">
        <p className="text-stone-600">{t('stock.notFound')}</p>
        <Link to="/inventory" className="mt-2 inline-block text-brand-700 hover:underline">
          {t('stock.back')}
        </Link>
      </div>
    );
  }

  const { product: p, movements } = data;
  const unit = t(`labels.units.${p.unit}`);
  const margin = p.salePrice > 0 && p.costPrice > 0 ? ((p.salePrice - p.costPrice) / p.salePrice) * 100 : null;

  async function onArchive() {
    if (!confirm(t('stock.archiveConfirm', { name: p.name }))) return;
    await archive.mutateAsync(p.id);
    navigate('/inventory', { replace: true });
  }

  return (
    <div className="mx-auto max-w-6xl">
      <Link to="/inventory" className="inline-flex items-center gap-1 text-[13px] text-stone-600 hover:text-stone-900">
        <ArrowLeft size={15} /> {t('stock.title')}
      </Link>

      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.025em]">{p.name}</h1>
          <p className="text-stone-500">{p.category?.name ?? t('stock.noCategory')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isOwner && (
            <Button variant="ghost" onClick={onArchive} loading={archive.isPending}>
              {t('stock.archive')}
            </Button>
          )}
          <Button variant="secondary" onClick={() => setEditing(true)}>
            {t('common.edit')}
          </Button>
          <Button onClick={() => setAdjusting(true)}>{t('stock.adjust')}</Button>
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[320px_1fr]">
        {/* Facts */}
        <section className="card">
          <div className="border-b border-stone-200 px-4 py-4">
            <div className="text-[13px] text-stone-500">{t('stock.inStock')}</div>
            <StockBadge product={p} className="mt-1 text-[24px] font-medium" />
            <div className="mt-1 text-[13px] text-stone-500">
              {t('stock.alertAt', { qty: formatQty(p.reorderLevel), unit })}
            </div>
          </div>
          <dl className="divide-y divide-stone-100 text-sm">
            <Row label={t('stock.salePrice')} value={formatINR(p.salePrice)} />
            <Row label={t('stock.costPrice')} value={formatINR(p.costPrice)} />
            <Row label={t('stock.margin')} value={margin === null ? '—' : `${margin.toFixed(1)}%`} warn={margin !== null && margin < 0} />
            <Row label={t('stock.mrp')} value={p.mrp === null ? '—' : formatINR(p.mrp)} />
            <Row label={t('invoice.gst')} value={formatGstRate(p.gstRate)} />
            <Row label={t('product.soldBy')} value={unit} plain />
            <Row label={t('stock.hsn')} value={p.hsnCode ?? '—'} />
            <Row label={t('product.barcode')} value={p.barcode ?? '—'} />
            <Row label={t('stock.sku')} value={p.sku ?? '—'} />
          </dl>
        </section>

        {/* Ledger */}
        <section className="overflow-hidden card">
          <div className="border-b border-stone-200 px-4 py-3">
            <h2 className="font-medium">{t('stock.history')}</h2>
            <p className="text-[13px] text-stone-500">{t('stock.historyHint')}</p>
          </div>
          {movements.length === 0 ? (
            <p className="px-4 py-10 text-center text-stone-500">{t('stock.noHistory')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-stone-200 bg-stone-50 text-[12px] uppercase tracking-wide text-stone-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">{t('stock.when')}</th>
                    <th className="px-4 py-2 font-medium">{t('stock.what')}</th>
                    <th className="px-4 py-2 text-right font-medium">{t('stock.change')}</th>
                    <th className="hidden px-4 py-2 font-medium sm:table-cell">{t('common.note')}</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((m) => (
                    <tr key={m.id} className="border-b border-stone-100 last:border-0">
                      <td className="num whitespace-nowrap px-4 py-2.5 text-stone-600">{formatDateTime(m.createdAt)}</td>
                      <td className="px-4 py-2.5">{t(`stock.movements.${m.type}`)}</td>
                      <td
                        className={cn(
                          'num whitespace-nowrap px-4 py-2.5 text-right font-medium',
                          m.quantity > 0 ? 'text-green-700' : 'text-red-700',
                        )}
                      >
                        {m.quantity > 0 ? '+' : '−'}
                        {formatQty(Math.abs(m.quantity))} {unit}
                      </td>
                      <td className="hidden px-4 py-2.5 text-stone-600 sm:table-cell">{m.note ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ProductFormModal open={editing} onClose={() => setEditing(false)} product={p} />
      <StockAdjustModal open={adjusting} onClose={() => setAdjusting(false)} product={p} />
    </div>
  );
}

function Row({ label, value, warn, plain }: { label: string; value: string; warn?: boolean; plain?: boolean }) {
  return (
    <div className="flex justify-between gap-3 px-4 py-2">
      <dt className="text-stone-500">{label}</dt>
      <dd className={cn(!plain && 'num', warn && 'text-red-700')}>{value}</dd>
    </div>
  );
}
