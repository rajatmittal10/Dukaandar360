import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatQty, type ProductDTO } from '@ims/shared';
import { Modal } from '@/components/Modal';
import { Button, ErrorBanner, Field, cn } from '@/components/ui';
import { useAdjustStock } from './api';

const kinds = ['ADD', 'REMOVE', 'DAMAGE'] as const;

export function StockAdjustModal({ open, onClose, product }: { open: boolean; onClose: () => void; product: ProductDTO }) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={t('adjust.title', { name: product.name })}>
      <AdjustBody product={product} onDone={onClose} />
    </Modal>
  );
}

function AdjustBody({ product, onDone }: { product: ProductDTO; onDone: () => void }) {
  const { t } = useTranslation();
  const adjust = useAdjustStock(product.id);
  const [kind, setKind] = useState<(typeof kinds)[number]>('ADD');
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  const qty = Number(quantity);
  const valid = quantity !== '' && /^\d{1,8}(\.\d{1,3})?$/.test(quantity) && qty > 0;
  const after = valid ? product.currentStock + (kind === 'ADD' ? qty : -qty) : null;
  const unit = t(`labels.units.${product.unit}`);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return setError(t('adjust.errQty'));
    try {
      await adjust.mutateAsync({ kind, quantity: qty, note: note.trim() || undefined });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.couldNotSave'));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ErrorBanner message={error} />

      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium text-stone-700">{t('adjust.what')}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {kinds.map((k) => (
            <label
              key={k}
              className={cn(
                'cursor-pointer rounded-[14px] px-3.5 py-2.5 ring-2 transition-[background-color,box-shadow] duration-200',
                kind === k ? 'bg-brand-50 ring-brand-600' : 'bg-stone-100 ring-transparent hover:bg-stone-200',
              )}
            >
              <input
                type="radio"
                name="kind"
                value={k}
                checked={kind === k}
                onChange={() => setKind(k)}
                className="sr-only"
              />
              <div className="text-[13px] font-medium">{t(`adjust.kinds.${k}`)}</div>
              <div className="text-[12px] text-stone-500">{t(`adjust.hints.${k}`)}</div>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <Field
          label={t('adjust.quantity', { unit })}
          inputMode="decimal"
          autoFocus
          value={quantity}
          onChange={(e) => {
            setQuantity(e.target.value);
            setError(undefined);
          }}
        />
        <div>
          <div className="mb-1 text-[13px] font-medium text-stone-700">{t('adjust.after')}</div>
          <div className="num flex h-9 items-center text-[15px]">
            {formatQty(product.currentStock)} → {' '}
            <span className={cn('ml-1 font-medium', after !== null && after < 0 && 'text-red-600')}>
              {after === null ? '–' : formatQty(after)}
            </span>
            <span className="ml-1 text-stone-500">{unit}</span>
          </div>
        </div>
      </div>

      <Field label={t('common.noteOptional')} placeholder={t('adjust.notePlaceholder')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />

      <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" loading={adjust.isPending} disabled={after !== null && after < 0}>
          {t('adjust.save')}
        </Button>
      </div>
    </form>
  );
}
