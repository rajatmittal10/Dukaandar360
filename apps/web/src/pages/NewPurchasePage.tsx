import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  GST_RATES,
  PAYMENT_OUT_MODES,
  UNITS,
  calcBill,
  calcLine,
  formatGstRate,
  formatINR,
  toPaise,
  toRupees,
  type BillScanDTO,
  type CreatePurchaseInput,
  type PaymentOutMode,
  type ProductDTO,
  type Unit,
} from '@ims/shared';
import { Button, ErrorBanner, Field, PageHeader, cn } from '@/components/ui';
import { Combobox, buildOptions } from '@/components/Combobox';
import { ApiError, uploadFile } from '@/lib/api';
import { BillPhotoPicker } from '@/features/purchases/BillPhoto';
import { ScanBillButton, ScanSummary } from '@/features/purchases/ScanBill';
import { isMoneyText, isQtyText, isSignedMoneyText, todayISO } from '@/lib/format';
import { useCategories } from '@/features/inventory/api';
import { CategoryCombobox } from '@/features/inventory/CategoryCombobox';
import { ProductPicker } from '@/features/purchases/ProductPicker';
import { useCreatePurchase, useSuppliers } from '@/features/purchases/api';

// One row of the bill, kept as TEXT while the user types ("12.5", ""),
// converted to numbers/paise only when calculating or saving.
interface Line {
  key: string;
  product: ProductDTO | null;
  newProduct: { name: string; categoryName: string; unit: Unit; salePrice: string } | null;
  quantity: string;
  unitCost: string; // ₹ per unit, before GST
  gstRate: string; // basis points
}

let lineSeq = 0;
const emptyLine = (): Line => ({
  key: `l${++lineSeq}`,
  product: null,
  newProduct: null,
  quantity: '',
  unitCost: '',
  gstRate: '0',
});

/** Returns what is wrong with a line (shown translated), or null if it can be saved. */
function lineError(l: Line): 'pick' | 'name' | 'qty' | 'rate' | 'salePrice' | null {
  if (!l.product && !l.newProduct) return 'pick';
  if (l.newProduct && !l.newProduct.name.trim()) return 'name';
  if (!isQtyText(l.quantity)) return 'qty';
  if (!isMoneyText(l.unitCost)) return 'rate';
  if (l.newProduct && !isMoneyText(l.newProduct.salePrice)) return 'salePrice';
  return null;
}

function lineAmounts(l: Line) {
  if (!isQtyText(l.quantity) || !isMoneyText(l.unitCost)) return calcLine(0, 0, 0);
  return calcLine(Number(l.quantity), toPaise(l.unitCost), Number(l.gstRate));
}

export function NewPurchasePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const suppliers = useSuppliers();
  const categories = useCategories();
  const create = useCreatePurchase();

  const [supplierText, setSupplierText] = useState('');
  const [supplierId, setSupplierId] = useState<string | null>(null);
  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState(todayISO());
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [adjustment, setAdjustment] = useState('');
  const [paid, setPaid] = useState('');
  const [mode, setMode] = useState<PaymentOutMode>('CASH');
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const [billPhoto, setBillPhoto] = useState<File | null>(null);
  const [scan, setScan] = useState<BillScanDTO | null>(null);

  const amounts = lines.map(lineAmounts);
  const adjPaise = isSignedMoneyText(adjustment) ? toPaise(adjustment) : 0;
  const totals = calcBill(amounts, adjPaise);
  const paidPaise = isMoneyText(paid) ? toPaise(paid) : 0;
  const due = totals.total - paidPaise;

  const touched = lines.some((l) => l.product || l.newProduct || l.quantity) || supplierText !== '';

  // Warn before closing the tab with an unsaved bill.
  useEffect(() => {
    if (!touched || create.isSuccess) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [touched, create.isSuccess]);

  const update = (key: string, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const focusQty = (key: string) =>
    setTimeout(() => document.querySelector<HTMLInputElement>(`[data-qty="${key}"]`)?.focus(), 0);

  function pickProduct(key: string, p: ProductDTO) {
    update(key, {
      product: p,
      newProduct: null,
      unitCost: p.costPrice ? String(toRupees(p.costPrice)) : '',
      gstRate: String(p.gstRate),
    });
    focusQty(key);
  }

  /** Fills the form with what was read from the bill photo. Every field stays editable. */
  function applyScan(s: BillScanDTO) {
    const typed = lines.some((l) => l.product || l.newProduct || l.quantity || l.unitCost);
    const replaceItems = s.lines.length > 0 && (!typed || window.confirm(t('scan.replaceConfirm')));
    if (s.supplier) {
      setSupplierText(s.supplier.name);
      setSupplierId(s.supplier.id);
    } else if (s.supplierName && !supplierText.trim()) {
      setSupplierText(s.supplierName);
      setSupplierId(null);
    }
    if (s.billNumber && !billNumber.trim()) setBillNumber(s.billNumber);
    if (s.billDate) setBillDate(s.billDate);
    if (replaceItems) {
      setLines(
        s.lines.map((r) => {
          const p = r.product;
          const cost = r.unitCost ?? p?.costPrice ?? null;
          return {
            ...emptyLine(),
            product: p,
            newProduct: p ? null : { name: r.name, categoryName: '', unit: 'PCS', salePrice: '' },
            quantity: r.quantity !== null ? String(r.quantity) : '',
            unitCost: cost !== null ? String(toRupees(cost)) : '',
            gstRate: String(r.gstRate ?? p?.gstRate ?? 0),
          };
        }),
      );
      setShowErrors(false);
    }
    setScan(s);
  }

  function addLine() {
    const l = emptyLine();
    setLines((ls) => [...ls, l]);
  }

  const supplierOptions = useMemo(
    () =>
      buildOptions(suppliers.data ?? [], supplierText, (s) => ({
        key: s.id,
        label: s.name,
        meta: s.balance > 0 ? t('purchase.owe', { amount: formatINR(s.balance) }) : undefined,
      })),
    [suppliers.data, supplierText, t],
  );

  const errorsByLine = lines.map(lineError);
  const hasLineErrors = errorsByLine.some(Boolean);

  async function save() {
    setServerError(undefined);
    setShowErrors(true);
    if (hasLineErrors) return setServerError(t('purchase.errRows'));
    if (adjustment && !isSignedMoneyText(adjustment)) return setServerError(t('purchase.errAdjust'));
    if (paid && !isMoneyText(paid)) return setServerError(t('purchase.errPaid'));
    if (paidPaise > totals.total) return setServerError(t('purchase.errPaidMore'));
    if (due > 0 && !supplierId && !supplierText.trim()) {
      return setServerError(t('purchase.errSupplier'));
    }

    const body: CreatePurchaseInput = {
      supplierId,
      supplierName: supplierId ? null : supplierText.trim() || null,
      billNumber: billNumber.trim() || null,
      billDate,
      adjustment: adjPaise,
      paidAmount: paidPaise,
      paymentMode: mode,
      items: lines.map((l) => ({
        ...(l.product
          ? { productId: l.product.id }
          : {
              newProduct: {
                name: l.newProduct!.name.trim(),
                categoryName: l.newProduct!.categoryName.trim() || null,
                unit: l.newProduct!.unit,
                salePrice: toPaise(l.newProduct!.salePrice),
                gstRate: Number(l.gstRate),
              },
            }),
        quantity: Number(l.quantity),
        unitCost: toPaise(l.unitCost),
        gstRate: Number(l.gstRate),
      })),
    };

    try {
      const { id } = await create.mutateAsync(body);
      // The purchase is saved first; the photo follows. If the photo fails, the
      // purchase is still safe and the next page says so.
      let photoFailed = false;
      if (billPhoto) {
        try {
          await uploadFile(`/purchases/${id}/photo`, 'photo', billPhoto);
        } catch {
          photoFailed = true;
        }
      }
      navigate(`/purchases/${id}`, { replace: true, state: { justSaved: true, photoFailed } });
    } catch (err) {
      if (err instanceof ApiError && err.fields) {
        setServerError(Object.values(err.fields).flat().filter(Boolean)[0] ?? err.message);
      } else {
        setServerError(err instanceof Error ? err.message : t('common.couldNotSave'));
      }
    }
  }

  return (
    <form
      className="mx-auto max-w-6xl"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      // Enter inside a field should not save a half-filled bill.
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault();
      }}
    >
      <Link to="/purchases" className="inline-flex items-center gap-1 text-[13px] text-stone-600 hover:text-stone-900">
        <ArrowLeft size={15} /> {t('purchase.title')}
      </Link>
      <div className="mt-2">
        <PageHeader title={t('purchase.new')} subtitle={t('purchase.newSubtitle')} />
      </div>

      {/* Bill header */}
      <section className="mt-5 grid gap-3 card p-4 sm:grid-cols-[2fr_1fr_1fr]">
        <Combobox
          label={t('purchase.supplier')}
          value={supplierText}
          onInputChange={(text) => {
            setSupplierText(text);
            setSupplierId(null); // typing = a new or different supplier
          }}
          onSelect={(o) => {
            setSupplierText(o.label);
            setSupplierId(o.create ? null : o.key);
          }}
          options={supplierOptions}
          placeholder={t('stock.categoryPick')}
          emptyText={t('purchase.noSuppliers')}
          createLabel={(name) => t('purchase.newSupplier', { name })}
        />
        <Field label={t('purchase.billNumberLabel')} placeholder={t('common.optional')} value={billNumber} onChange={(e) => setBillNumber(e.target.value)} />
        <Field label={t('purchase.billDate')} type="date" max={todayISO()} value={billDate} onChange={(e) => setBillDate(e.target.value)} />
        <div className="sm:col-span-3">
          <BillPhotoPicker file={billPhoto} onChange={setBillPhoto} />
        </div>
        <div className="sm:col-span-3">
          <ScanBillButton photo={billPhoto} onPhoto={setBillPhoto} onResult={applyScan} />
        </div>
      </section>

      {scan && <ScanSummary scan={scan} formTotal={totals.total} onClose={() => setScan(null)} />}

      {/* Items */}
      <section className="mt-4 card">
        <div className="hidden grid-cols-[minmax(0,1fr)_90px_120px_90px_120px_36px] gap-2 border-b border-stone-200 bg-stone-50 px-4 py-2 text-[12px] font-medium uppercase tracking-wide text-stone-500 md:grid">
          <span>{t('invoice.item')}</span>
          <span>{t('invoice.qty')}</span>
          <span>{t('purchase.rate')}</span>
          <span>{t('invoice.gst')}</span>
          <span className="text-right">{t('invoice.amount')}</span>
          <span />
        </div>

        <ol>
          {lines.map((l, idx) => {
            const err = showErrors ? errorsByLine[idx] : null;
            const unitCode = l.product?.unit ?? l.newProduct?.unit;
            const unit = unitCode ? t(`labels.units.${unitCode}`) : '';
            return (
              <li key={l.key} className={cn('border-b border-stone-100 px-4 py-3 last:border-0', err && 'bg-red-50/60')}>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-[minmax(0,1fr)_90px_120px_90px_120px_36px] md:items-start">
                  {/* Item */}
                  <div className="col-span-2 md:col-span-1">
                    {l.product ? (
                      <div className="flex h-9 items-center justify-between gap-2 rounded-[10px] border border-stone-200 bg-stone-50 px-3">
                        <span className="truncate font-medium">{l.product.name}</span>
                        <button
                          type="button"
                          aria-label={t('purchase.changeItem')}
                          onClick={() => update(l.key, { product: null })}
                          className="text-stone-400 hover:text-stone-700"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    ) : l.newProduct ? (
                      <div className="flex h-9 items-center gap-2">
                        <span className="shrink-0 rounded bg-brand-50 px-1.5 py-0.5 text-[11px] font-medium uppercase text-brand-800">
                          {t('purchase.newTag')}
                        </span>
                        <input
                          aria-label={t('purchase.newProductName')}
                          value={l.newProduct.name}
                          onChange={(e) => update(l.key, { newProduct: { ...l.newProduct!, name: e.target.value } })}
                          className="h-9 min-w-0 flex-1 rounded-[10px] bg-stone-100 px-3 text-sm focus:outline-none focus:bg-surface focus:ring-4 focus:ring-brand-600/25"
                        />
                        <button
                          type="button"
                          aria-label={t('purchase.cancelNewProduct')}
                          onClick={() => update(l.key, { newProduct: null })}
                          className="text-stone-400 hover:text-stone-700"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    ) : (
                      <ProductPicker
                        autoFocus={idx > 0}
                        onPick={(p) => pickProduct(l.key, p)}
                        onCreate={(name) => {
                          update(l.key, { newProduct: { name, categoryName: '', unit: 'PCS', salePrice: '' } });
                          focusQty(l.key);
                        }}
                      />
                    )}
                  </div>

                  {/* Qty */}
                  <label className="block">
                    <span className="mb-1 block text-[12px] text-stone-500 md:sr-only">{t('invoice.qty')} {unit && `(${unit})`}</span>
                    <div className="relative">
                      <input
                        data-qty={l.key}
                        inputMode="decimal"
                        value={l.quantity}
                        onChange={(e) => update(l.key, { quantity: e.target.value })}
                        className="num h-9 w-full rounded-[10px] bg-stone-100 px-2.5 pr-10 text-sm focus:outline-none focus:bg-surface focus:ring-4 focus:ring-brand-600/25"
                      />
                      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-stone-400">{unit}</span>
                    </div>
                  </label>

                  {/* Rate */}
                  <label className="block">
                    <span className="mb-1 block text-[12px] text-stone-500 md:sr-only">{t('purchase.rate')}</span>
                    <input
                      inputMode="decimal"
                      value={l.unitCost}
                      onChange={(e) => update(l.key, { unitCost: e.target.value })}
                      className="num h-9 w-full rounded-[10px] bg-stone-100 px-2.5 text-sm focus:outline-none focus:bg-surface focus:ring-4 focus:ring-brand-600/25"
                    />
                  </label>

                  {/* GST */}
                  <label className="block">
                    <span className="mb-1 block text-[12px] text-stone-500 md:sr-only">{t('invoice.gst')}</span>
                    <select
                      value={l.gstRate}
                      onChange={(e) => update(l.key, { gstRate: e.target.value })}
                      className="h-9 w-full rounded-[10px] bg-stone-100 px-2 text-sm focus:outline-none"
                    >
                      {GST_RATES.map((r) => (
                        <option key={r} value={r}>
                          {formatGstRate(r)}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* Amount */}
                  <div className="flex items-end justify-between md:block md:text-right">
                    <span className="text-[12px] text-stone-500 md:hidden">{t('invoice.amount')}</span>
                    <div className="num flex h-9 items-center justify-end font-medium">{formatINR(amounts[idx]!.total)}</div>
                  </div>

                  <div className="flex items-start justify-end md:justify-center">
                    <button
                      type="button"
                      aria-label={t('purchase.removeRow')}
                      disabled={lines.length === 1}
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                      className="mt-1.5 rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-red-700 disabled:opacity-30"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                {/* Extra fields for a product that does not exist yet */}
                {l.newProduct && (
                  <div className="mt-2 grid gap-2 rounded-[10px] bg-stone-50 p-3 sm:grid-cols-3">
                    <CategoryCombobox
                      value={l.newProduct.categoryName}
                      onChange={(categoryName) => update(l.key, { newProduct: { ...l.newProduct!, categoryName } })}
                      categories={categories.data ?? []}
                    />
                    <label className="block">
                      <span className="mb-1 block text-[13px] font-medium text-stone-700">{t('product.soldBy')}</span>
                      <select
                        value={l.newProduct.unit}
                        onChange={(e) => update(l.key, { newProduct: { ...l.newProduct!, unit: e.target.value as Unit } })}
                        className="h-9 w-full rounded-[10px] bg-stone-100 px-2 text-sm focus:outline-none"
                      >
                        {UNITS.map((u) => (
                          <option key={u} value={u}>
                            {t(`labels.units.${u}`)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Field
                      label={t('purchase.yourSalePrice')}
                      inputMode="decimal"
                      value={l.newProduct.salePrice}
                      onChange={(e) => update(l.key, { newProduct: { ...l.newProduct!, salePrice: e.target.value } })}
                    />
                  </div>
                )}

                {err && <p className="mt-1.5 text-[12px] text-red-700">{t(`purchase.lineErr.${err}`)}</p>}
              </li>
            );
          })}
        </ol>

        <div className="border-t border-stone-200 px-4 py-2.5">
          <Button type="button" variant="ghost" onClick={addLine}>
            <Plus size={16} /> {t('purchase.addItem')}
          </Button>
        </div>
      </section>

      {/* Totals + payment */}
      <section className="mt-4 grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="order-2 card p-4 lg:order-1">
          <h2 className="font-medium">{t('purchase.payment')}</h2>
          <p className="text-[13px] text-stone-500">{t('purchase.paymentHint')}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr]">
            <div>
              <Field label={t('purchase.paidNow')} inputMode="decimal" placeholder="0" value={paid} onChange={(e) => setPaid(e.target.value)} />
              <div className="mt-1.5 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setPaid(String(toRupees(totals.total)))}
                  className="rounded-[8px] bg-stone-100 px-2 py-0.5 text-[12px] hover:bg-stone-100"
                >
                  {t('purchase.paidFull')}
                </button>
                <button type="button" onClick={() => setPaid('')} className="rounded-[8px] bg-stone-100 px-2 py-0.5 text-[12px] hover:bg-stone-100">
                  {t('purchase.notPaid')}
                </button>
              </div>
            </div>
            <label className="block">
              <span className="mb-1 block text-[13px] font-medium text-stone-700">{t('purchase.paidBy')}</span>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as PaymentOutMode)}
                disabled={paidPaise === 0}
                className="h-9 w-full rounded-[10px] bg-stone-100 px-2 text-sm focus:outline-none disabled:bg-stone-50 disabled:text-stone-400"
              >
                {PAYMENT_OUT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {t(`labels.payment.${m}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="order-1 card lg:order-2">
          <dl className="space-y-1.5 p-4 text-sm">
            <TotalRow label={t('invoice.subtotal')} value={formatINR(totals.subtotal)} />
            <TotalRow label={t('invoice.gst')} value={formatINR(totals.taxTotal)} />
            <div className="flex items-center justify-between gap-3">
              <dt className="text-stone-600">
                {t('purchase.roundOffDiscount')}
                <span className="block text-[11px] text-stone-400">{t('purchase.minusHint')}</span>
              </dt>
              <dd>
                <input
                  aria-label={t('purchase.roundOffDiscount')}
                  inputMode="decimal"
                  placeholder="0"
                  value={adjustment}
                  onChange={(e) => setAdjustment(e.target.value)}
                  className="num h-8 w-28 rounded-[10px] bg-stone-100 px-2 text-right text-sm focus:outline-none focus:bg-surface focus:ring-4 focus:ring-brand-600/25"
                />
              </dd>
            </div>
          </dl>
          <div className="flex items-center justify-between border-t border-stone-200 px-4 py-3">
            <span className="font-medium">{t('purchase.billTotal')}</span>
            <span className="num text-[20px] font-semibold">{formatINR(totals.total)}</span>
          </div>
          <div className="flex items-center justify-between border-t border-stone-100 px-4 py-2.5 text-sm">
            <span className="text-stone-600">{t('purchase.youWillOwe', { name: supplierText.trim() || t('purchase.theSupplier') })}</span>
            <span className={cn('num font-medium', due > 0 ? 'text-amber-800' : 'text-stone-500')}>{formatINR(Math.max(0, due))}</span>
          </div>
        </div>
      </section>

      <div className="mt-4 space-y-3">
        <ErrorBanner message={serverError} />
        <div className="flex justify-end gap-2 pb-8">
          <Button type="button" variant="secondary" onClick={() => navigate('/purchases')}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={create.isPending}>
            {t('purchase.save')}
          </Button>
        </div>
      </div>
    </form>
  );
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-stone-600">{label}</dt>
      <dd className="num">{value}</dd>
    </div>
  );
}
