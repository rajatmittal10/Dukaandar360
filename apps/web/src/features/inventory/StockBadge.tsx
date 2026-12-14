import { useTranslation } from 'react-i18next';
import { formatQty, type ProductDTO } from '@ims/shared';
import { cn } from '@/components/ui';

/** Stock number with its status: red when out, amber when low. */
export function StockBadge({ product, className }: { product: ProductDTO; className?: string }) {
  const { t } = useTranslation();
  const out = product.currentStock <= 0;
  const low = !out && product.isLowStock;
  return (
    <span className={cn('num inline-flex items-center gap-1.5', className)}>
      {(out || low) && (
        <span className={cn('h-1.5 w-1.5 rounded-full', out ? 'bg-red-600' : 'bg-amber-500')} aria-hidden />
      )}
      <span className={cn(out && 'text-red-700', low && 'text-amber-800')}>{formatQty(product.currentStock)}</span>
      <span className="text-stone-500">{t(`labels.units.${product.unit}`)}</span>
      {out && <span className="sr-only">({t('stock.srOut')})</span>}
      {low && <span className="sr-only">({t('stock.srLow')})</span>}
    </span>
  );
}
