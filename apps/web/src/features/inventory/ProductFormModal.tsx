import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  GST_RATES,
  UNITS,
  formatGstRate,
  toPaise,
  toRupees,
  unitSchema,
  type ProductDTO,
} from '@ims/shared';
import { Modal } from '@/components/Modal';
import { Button, ErrorBanner, Field, SelectField } from '@/components/ui';
import { applyServerErrors } from '@/lib/formErrors';
import { useCategories, useCreateProduct, useUpdateProduct } from './api';
import { CategoryCombobox } from './CategoryCombobox';

// The form works in RUPEES as typed text ("28.50"). On submit we convert to
// PAISE integers, which is what the API (and shared schema) expects.
const money = (required: boolean) =>
  z
    .string()
    .trim()
    .refine((v) => (v === '' ? !required : /^\d{1,7}(\.\d{1,2})?$/.test(v)), required ? 'Enter a price' : 'Enter a valid amount');
const qty = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d{1,8}(\.\d{1,3})?$/.test(v), 'Enter a valid quantity');

const formSchema = z.object({
  name: z.string().trim().min(1, 'Enter a product name').max(120),
  categoryName: z.string().trim().max(60),
  unit: unitSchema,
  salePrice: money(true),
  costPrice: money(false),
  mrp: money(false),
  gstRate: z.string(),
  hsnCode: z.string().trim().max(10),
  barcode: z.string().trim().max(40),
  sku: z.string().trim().max(40),
  reorderLevel: qty,
  openingStock: qty,
});
type ProductForm = z.infer<typeof formSchema>;

const rupeeText = (paise: number | null) => (paise == null ? '' : String(toRupees(paise)));

function toDefaults(p?: ProductDTO, keep?: Partial<ProductForm>): ProductForm {
  return {
    name: p?.name ?? '',
    categoryName: p?.category?.name ?? keep?.categoryName ?? '',
    unit: p?.unit ?? keep?.unit ?? 'PCS',
    salePrice: p ? rupeeText(p.salePrice) : '',
    costPrice: p ? rupeeText(p.costPrice) : '',
    mrp: p ? rupeeText(p.mrp) : '',
    gstRate: String(p?.gstRate ?? keep?.gstRate ?? 0),
    hsnCode: p?.hsnCode ?? '',
    barcode: p?.barcode ?? '',
    sku: p?.sku ?? '',
    reorderLevel: p ? String(p.reorderLevel) : '',
    openingStock: '',
  };
}

export function ProductFormModal({
  open,
  onClose,
  product,
}: {
  open: boolean;
  onClose: () => void;
  product?: ProductDTO; // present = edit mode
}) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={product ? t('product.editTitle') : t('stock.addProduct')}>
      <ProductFormBody product={product} onDone={onClose} />
    </Modal>
  );
}

function ProductFormBody({ product, onDone }: { product?: ProductDTO; onDone: () => void }) {
  const { t } = useTranslation();
  const isEdit = !!product;
  const categories = useCategories();
  const create = useCreateProduct();
  const update = useUpdateProduct(product?.id ?? '');

  const {
    register,
    handleSubmit,
    setError,
    reset,
    watch,
    setFocus,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ProductForm>({ resolver: zodResolver(formSchema), defaultValues: toDefaults(product) });

  const [sale, cost] = watch(['salePrice', 'costPrice']);
  const sellingBelowCost = sale !== '' && cost !== '' && Number(sale) < Number(cost);

  const save = (addAnother: boolean) =>
    handleSubmit(async (v) => {
      const fields = {
        name: v.name,
        categoryName: v.categoryName || null,
        unit: v.unit,
        salePrice: toPaise(v.salePrice),
        costPrice: v.costPrice ? toPaise(v.costPrice) : 0,
        mrp: v.mrp ? toPaise(v.mrp) : null,
        gstRate: Number(v.gstRate),
        hsnCode: v.hsnCode || null,
        barcode: v.barcode || null,
        sku: v.sku || null,
        reorderLevel: Number(v.reorderLevel || 0),
      };
      try {
        if (isEdit) {
          await update.mutateAsync(fields);
        } else {
          await create.mutateAsync({ ...fields, openingStock: Number(v.openingStock || 0) });
        }
        if (addAnother) {
          // Entering many items in a row: keep category, unit and GST, clear the rest.
          reset(toDefaults(undefined, { categoryName: v.categoryName, unit: v.unit, gstRate: v.gstRate }));
          setFocus('name');
        } else {
          onDone();
        }
      } catch (err) {
        applyServerErrors(err, setError);
      }
    });

  return (
    <form onSubmit={save(false)} noValidate className="space-y-4">
      <ErrorBanner message={errors.root?.message} />

      {!isEdit && (
        <p className="rounded-[12px] bg-brand-50 px-3 py-2 text-[13px] text-brand-800">
          {t('product.purchaseHint')}{' '}
          <Link to="/purchases/new" onClick={onDone} className="font-semibold underline underline-offset-2">
            {t('home.addPurchase')}
          </Link>
        </p>
      )}

      <Field label={t('product.name')} autoFocus placeholder={t('product.namePlaceholder')} {...register('name')} error={errors.name?.message} />

      <div className="grid grid-cols-2 gap-3">
        <Controller
          control={control}
          name="categoryName"
          render={({ field }) => (
            <CategoryCombobox
              value={field.value}
              onChange={field.onChange}
              categories={categories.data ?? []}
              error={errors.categoryName?.message}
            />
          )}
        />
        <SelectField label={t('product.soldBy')} {...register('unit')} error={errors.unit?.message}>
          {UNITS.map((u) => (
            <option key={u} value={u}>
              {t(`labels.units.${u}`)}
            </option>
          ))}
        </SelectField>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Field label={t('product.salePrice')} inputMode="decimal" {...register('salePrice')} error={errors.salePrice?.message} />
        <Field label={t('product.costPrice')} inputMode="decimal" {...register('costPrice')} error={errors.costPrice?.message} />
        <Field label={t('product.mrp')} inputMode="decimal" {...register('mrp')} error={errors.mrp?.message} />
      </div>
      {sellingBelowCost && (
        <p className="-mt-2 text-[12px] text-amber-700">{t('product.belowCost')}</p>
      )}

      <div className="grid grid-cols-3 gap-3">
        <SelectField label={t('invoice.gst')} {...register('gstRate')}>
          {GST_RATES.map((r) => (
            <option key={r} value={r}>
              {formatGstRate(r)}
            </option>
          ))}
        </SelectField>
        {!isEdit && (
          <Field
            label={t('product.stockNow')}
            inputMode="decimal"
            placeholder="0"
            {...register('openingStock')}
            error={errors.openingStock?.message}
          />
        )}
        <Field
          label={t('product.alertBelow')}
          inputMode="decimal"
          placeholder="0"
          {...register('reorderLevel')}
          error={errors.reorderLevel?.message}
        />
      </div>

      <details className="group rounded-[10px] border border-stone-200 px-3 py-2" open={!!(product?.barcode || product?.sku || product?.hsnCode)}>
        <summary className="cursor-pointer select-none text-[13px] font-medium text-stone-700">{t('product.codes')}</summary>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <Field
            label={t('product.barcode')}
            inputMode="numeric"
            placeholder={t('product.barcodePlaceholder')}
            {...register('barcode')}
            // A USB scanner "types" the code and then presses Enter.
            // Stop that Enter from submitting the half-filled form.
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setFocus('sku');
              }
            }}
            error={errors.barcode?.message}
          />
          <Field label={t('product.sku')} placeholder={t('product.skuPlaceholder')} {...register('sku')} error={errors.sku?.message} />
          <Field label={t('product.hsn')} inputMode="numeric" placeholder={t('product.hsnPlaceholder')} {...register('hsnCode')} error={errors.hsnCode?.message} />
        </div>
        <p className="mt-2 pb-1 text-[12px] text-stone-500">
          {t('product.hsnHint')}
        </p>
      </details>

      {isEdit && (
        <p className="text-[12px] text-stone-500">{t('product.editStockHint')}</p>
      )}

      <div className="flex flex-wrap justify-end gap-2 border-t border-stone-200 pt-4">
        {!isEdit && (
          <Button type="button" variant="secondary" disabled={isSubmitting} onClick={save(true)}>
            {t('product.saveAnother')}
          </Button>
        )}
        <Button type="submit" loading={isSubmitting}>
          {isEdit ? t('common.saveChanges') : t('product.save')}
        </Button>
      </div>
    </form>
  );
}
