import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { AnimatedNumber, EASE_OUT, SPRING } from '@/components/motion';
import {
  SALE_PAYMENT_MODES,
  calcInvoice,
  formatINR,
  formatQty,
  toPaise,
  toRupees,
  type Paginated,
  type ProductDTO,
  type SalePaymentMode,
} from '@ims/shared';
import { Button, ErrorBanner, cn, inputClass } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { isMoneyText, isQtyText, normalizeMobile } from '@/lib/format';
import { useDebounce } from '@/lib/useDebounce';
import { BillingSearch } from '@/features/billing/BillingSearch';
import { BarcodeScannerModal } from '@/features/billing/BarcodeScannerModal';
import { UpiQr } from '@/features/billing/UpiQr';
import { useCreateInvoice, useCustomers, useShop } from '@/features/sales/api';

interface CartLine {
  key: string;
  product: ProductDTO;
  quantity: string;
  price: string; // ₹, GST included (editable for bargaining)
}

let seq = 0;

export function BillingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const shop = useShop();
  const create = useCreateInvoice();
  const searchRef = useRef<HTMLInputElement>(null);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState('');
  const [mode, setMode] = useState<SalePaymentMode>('CASH');
  const [received, setReceived] = useState(''); // cash handed over, for change
  const [paidNow, setPaidNow] = useState(''); // credit: part paid now
  const [phoneText, setPhoneText] = useState('');
  const [name, setName] = useState('');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string>();

  // ── Customer lookup by mobile number ──
  const phone = normalizeMobile(phoneText);
  const lookupPhone = useDebounce(phone, 250);
  const match = useCustomers(lookupPhone, false, lookupPhone.length === 10);
  const existing = lookupPhone && match.data?.find((c) => c.phone === lookupPhone);

  // ── Cart ──
  const addProduct = useCallback((p: ProductDTO) => {
    setError(undefined);
    setCart((c) => {
      const found = c.find((l) => l.product.id === p.id);
      if (found) {
        return c.map((l) => (l === found ? { ...l, quantity: String(Number(l.quantity || 0) + 1) } : l));
      }
      return [...c, { key: `c${++seq}`, product: p, quantity: '1', price: String(toRupees(p.salePrice)) }];
    });
    searchRef.current?.focus();
  }, []);

  const onScanned = useCallback(
    async (code: string) => {
      setScanning(false);
      const res = await api<Paginated<ProductDTO>>(`/products?search=${encodeURIComponent(code)}&pageSize=5`);
      const p = res.items.find((x) => x.barcode === code) ?? (res.items.length === 1 ? res.items[0] : undefined);
      if (p) addProduct(p);
      else setError(t('billing.noBarcode', { code }));
    },
    [addProduct, t],
  );

  const update = (key: string, patch: Partial<CartLine>) => setCart((c) => c.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const step = (l: CartLine, by: number) => {
    const next = Math.max(0, Number(l.quantity || 0) + by);
    if (next === 0) setCart((c) => c.filter((x) => x.key !== l.key));
    else update(l.key, { quantity: String(next) });
  };

  // ── Totals (same function the server uses) ──
  const validLines = cart.filter((l) => isQtyText(l.quantity) && isMoneyText(l.price));
  const discountPaise = isMoneyText(discount) ? toPaise(discount) : 0;
  const totals = useMemo(
    () =>
      calcInvoice(
        validLines.map((l) => ({ quantity: Number(l.quantity), unitPrice: toPaise(l.price), gstRate: l.product.gstRate })),
        discountPaise,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(validLines.map((l) => [l.quantity, l.price, l.product.gstRate])), discountPaise],
  );
  const receivedPaise = isMoneyText(received) ? toPaise(received) : 0;
  const change = receivedPaise - totals.total;
  const paidNowPaise = mode === 'CREDIT' && isMoneyText(paidNow) ? toPaise(paidNow) : 0;

  function reset() {
    setCart([]);
    setDiscount('');
    setMode('CASH');
    setReceived('');
    setPaidNow('');
    setPhoneText('');
    setName('');
    setError(undefined);
    searchRef.current?.focus();
  }

  async function save() {
    setError(undefined);
    if (cart.length === 0) return setError(t('billing.errNoItems'));
    if (validLines.length !== cart.length) return setError(t('billing.errCheckLines'));
    if (discount && !isMoneyText(discount)) return setError(t('billing.errDiscount'));
    if (phoneText && !phone) return setError(t('billing.errMobile'));
    if (mode === 'CREDIT' && !phone) return setError(t('billing.errCreditMobile'));
    if (mode === 'CREDIT' && paidNowPaise > totals.total) return setError(t('billing.errPaidMore'));

    try {
      const { id } = await create.mutateAsync({
        customerId: existing ? existing.id : null,
        customerName: name.trim() || null,
        customerPhone: phone || null,
        items: cart.map((l) => ({ productId: l.product.id, quantity: Number(l.quantity), unitPrice: toPaise(l.price) })),
        discount: discountPaise,
        paymentMode: mode,
        paidAmount: paidNowPaise,
      });
      navigate(`/sales/${id}`, { state: { justSaved: true } });
    } catch (err) {
      if (err instanceof ApiError && err.fields) setError(Object.values(err.fields).flat().filter(Boolean)[0] ?? err.message);
      else setError(err instanceof Error ? err.message : t('billing.errSave'));
    }
  }

  // Keyboard shortcuts used at a busy counter: F2 = search, F4 = save bill.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const shopData = shop.data;

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.025em]">{t('billing.title')}</h1>
          <p className="text-[13px] text-stone-500">{t('billing.hint')}</p>
        </div>
        <Link to="/sales" className="text-[13px] text-brand-700 hover:underline">
          {t('billing.pastBills')}
        </Link>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* ── Left: search + cart ── */}
        <div className="min-w-0">
          <BillingSearch ref={searchRef} onAdd={addProduct} onCamera={() => setScanning(true)} />

          <div className="mt-3 overflow-hidden card">
            {cart.length === 0 ? (
              <div className="px-4 py-16 text-center text-stone-500">
                {t('billing.empty')}
              </div>
            ) : (
              <ul>
                {/* New items slide in from the right; removed items fold away. */}
                <AnimatePresence initial={false}>
                {cart.map((l, i) => {
                  const qty = Number(l.quantity);
                  const short = isQtyText(l.quantity) && qty > l.product.currentStock;
                  const lineTotal = isQtyText(l.quantity) && isMoneyText(l.price) ? Math.round(qty * toPaise(l.price)) : 0;
                  return (
                    // Phone: row 1 = name + delete, row 2 = qty · price · amount.
                    // Wider screens: one row with five columns.
                    <motion.li
                      key={l.key}
                      layout
                      initial={{ opacity: 0, height: 0, x: 24 }}
                      animate={{ opacity: 1, height: 'auto', x: 0 }}
                      exit={{ opacity: 0, height: 0, x: -24 }}
                      transition={{ duration: 0.3, ease: EASE_OUT }}
                      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 overflow-hidden border-b border-stone-100 px-4 py-3 last:border-0 sm:grid-cols-[minmax(0,1fr)_150px_110px_100px_32px]"
                    >
                      <div className="col-span-2 min-w-0 sm:col-span-1">
                        <div className="line-clamp-2 break-words font-medium leading-snug">
                          <span className="num mr-1.5 text-stone-400">{i + 1}.</span>
                          {l.product.name}
                        </div>
                        <div className={cn('num text-[12px]', short ? 'text-amber-800' : 'text-stone-500')}>
                          {l.product.currentStock <= 0
                            ? t('billing.outOfStock', { qty: formatQty(l.product.currentStock), unit: t(`labels.units.${l.product.unit}`) })
                            : short
                              ? t('billing.onlyLeft', { qty: formatQty(l.product.currentStock), unit: t(`labels.units.${l.product.unit}`) })
                              : t('billing.inStock', { qty: formatQty(l.product.currentStock), unit: t(`labels.units.${l.product.unit}`) })}
                        </div>
                      </div>

                      {/* qty with − / + */}
                      <div className="flex items-center gap-1">
                        <button type="button" aria-label={t('billing.oneLess')} onClick={() => step(l, -1)} className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 transition-[background-color,transform] hover:bg-stone-200 active:scale-90">
                          <Minus size={14} />
                        </button>
                        <input
                          aria-label={t('billing.qtyOf', { name: l.product.name })}
                          inputMode="decimal"
                          value={l.quantity}
                          onChange={(e) => update(l.key, { quantity: e.target.value })}
                          className={cn(
                            'num h-8 w-14 rounded-[8px] border-0 bg-stone-100 px-1 text-center text-[15px] font-semibold focus:bg-surface focus:outline-none focus:ring-4 focus:ring-brand-600/25',
                            !isQtyText(l.quantity) && 'ring-2 ring-red-500',
                          )}
                        />
                        <button type="button" aria-label={t('billing.oneMore')} onClick={() => step(l, 1)} className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 transition-[background-color,transform] hover:bg-stone-200 active:scale-90">
                          <Plus size={14} />
                        </button>
                      </div>

                      <label className="flex items-center gap-1 text-[12px] text-stone-500">
                        <span className="sr-only">{t('billing.price')}</span>₹
                        <input
                          aria-label={t('billing.priceOf', { name: l.product.name })}
                          inputMode="decimal"
                          value={l.price}
                          onChange={(e) => update(l.key, { price: e.target.value })}
                          className={cn(
                            'num h-8 w-full rounded-[8px] border-0 bg-stone-100 px-2 text-right text-[15px] text-stone-900 focus:bg-surface focus:outline-none focus:ring-4 focus:ring-brand-600/25',
                            !isMoneyText(l.price) && 'ring-2 ring-red-500',
                          )}
                        />
                      </label>

                      <div className="num text-right font-medium">{formatINR(lineTotal)}</div>

                      <button
                        type="button"
                        aria-label={t('billing.removeItem', { name: l.product.name })}
                        onClick={() => setCart((c) => c.filter((x) => x.key !== l.key))}
                        className="col-start-3 row-start-1 justify-self-end rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-red-700 sm:col-start-auto sm:row-start-auto"
                      >
                        <Trash2 size={16} />
                      </button>
                    </motion.li>
                  );
                })}
                </AnimatePresence>
              </ul>
            )}
          </div>
          {cart.length > 0 && (
            <button type="button" onClick={reset} className="mt-2 text-[13px] text-stone-500 hover:text-red-700">
              {t('billing.clear')}
            </button>
          )}
        </div>

        {/* ── Right: customer, totals, payment ── */}
        <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">
          <section className="card p-4">
            <h2 className="text-[13px] font-medium text-stone-700">{t('billing.customer')}</h2>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <input
                aria-label={t('billing.mobile')}
                inputMode="tel"
                placeholder={t('billing.mobile')}
                value={phoneText}
                onChange={(e) => setPhoneText(e.target.value)}
                className={cn("num", inputClass())}
              />
              <input
                aria-label={t('billing.name')}
                placeholder={existing ? existing.name : t('billing.name')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass()}
              />
            </div>
            {phone && lookupPhone === phone && !match.isFetching && (
              <p className="mt-1.5 text-[12px] text-stone-600">
                {existing ? (
                  <>
                    {existing.name}
                    {existing.balance > 0 && <span className="text-amber-800"> · {t('billing.owes', { amount: formatINR(existing.balance) })}</span>}
                    {existing.balance < 0 && <span className="text-green-700"> · {t('billing.advance', { amount: formatINR(-existing.balance) })}</span>}
                  </>
                ) : (
                  t('billing.newCustomer')
                )}
              </p>
            )}
          </section>

          <section className="card">
            <dl className="space-y-1.5 p-4 text-sm">
              <Row label={t('billing.items', { count: cart.length })} value={formatINR(totals.subtotal)} />
              <div className="flex items-center justify-between">
                <dt className="text-stone-600">{t('billing.discount')}</dt>
                <dd>
                  <input
                    aria-label={t('billing.discountLabel')}
                    inputMode="decimal"
                    placeholder="0"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="num h-8 w-24 rounded-[8px] bg-stone-100 px-2 text-right text-sm focus:outline-none focus:bg-surface focus:ring-4 focus:ring-brand-600/25"
                  />
                </dd>
              </div>
              {totals.roundOff !== 0 && <Row label={t('billing.roundOff')} value={formatINR(totals.roundOff)} />}
            </dl>
            <div className="flex items-baseline justify-between border-t border-stone-200 px-4 py-3">
              <span className="font-medium">{t('billing.total')}</span>
              <span className="text-[30px] font-bold tracking-[-0.03em]">
                <AnimatedNumber value={totals.total} format={formatINR} duration={0.45} />
              </span>
            </div>
            <p className="-mt-2 px-4 pb-3 text-right text-[12px] text-stone-500">{t('billing.includesGst', { amount: formatINR(totals.taxTotal) })}</p>
          </section>

          <section className="card p-4">
            <div role="radiogroup" aria-label={t('billing.paymentMode')} className="grid grid-cols-4 rounded-[10px] bg-stone-100 p-[3px]">
              {SALE_PAYMENT_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => setMode(m)}
                  className={cn(
                    'relative h-8 rounded-[8px] text-[13px] font-medium focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/35',
                    mode === m ? 'text-stone-900' : 'text-stone-600 hover:text-stone-900',
                  )}
                >
                  {/* The white pill slides to the chosen payment mode. */}
                  {mode === m && (
                    <motion.span layoutId="pay-pill" transition={SPRING} className="absolute inset-0 rounded-[8px] bg-pill shadow-[0_1px_3px_rgb(0_0_0/0.12)]" />
                  )}
                  <span className="relative">{t(`labels.payment.${m}`)}</span>
                </button>
              ))}
            </div>

            {mode === 'CASH' && (
              <div className="mt-3 flex items-center justify-between gap-3 text-sm">
                <label className="flex items-center gap-2 text-stone-600">
                  {t('billing.received')}
                  <input
                    inputMode="decimal"
                    placeholder={String(toRupees(totals.total))}
                    value={received}
                    onChange={(e) => setReceived(e.target.value)}
                    className="num h-8 w-24 rounded-[8px] bg-stone-100 px-2 text-right text-sm focus:outline-none focus:bg-surface focus:ring-4 focus:ring-brand-600/25"
                  />
                </label>
                {receivedPaise > 0 && (
                  <span className={cn('num font-medium', change < 0 ? 'text-red-700' : 'text-green-700')}>
                    {change < 0 ? t('billing.short', { amount: formatINR(-change) }) : t('billing.giveBack', { amount: formatINR(change) })}
                  </span>
                )}
              </div>
            )}

            {mode === 'UPI' && totals.total > 0 && (
              <div className="mt-3">
                {shopData?.upiId ? (
                  <UpiQr upiId={shopData.upiId} payeeName={shopData.name} amount={totals.total} note={t('billing.upiNote')} size={150} />
                ) : (
                  <p className="text-[13px] text-stone-500">
                    <Link to="/settings" className="text-brand-700 hover:underline">
                      {t('billing.upiHint')}
                    </Link>
                  </p>
                )}
              </div>
            )}

            {mode === 'CREDIT' && (
              <div className="mt-3 space-y-2 text-sm">
                <label className="flex items-center justify-between gap-2 text-stone-600">
                  {t('billing.paidNowCash')}
                  <input
                    inputMode="decimal"
                    placeholder="0"
                    value={paidNow}
                    onChange={(e) => setPaidNow(e.target.value)}
                    className="num h-8 w-24 rounded-[8px] bg-stone-100 px-2 text-right text-sm focus:outline-none focus:bg-surface focus:ring-4 focus:ring-brand-600/25"
                  />
                </label>
                <p className="flex justify-between text-amber-800">
                  <span>{t('billing.addedToKhata')}</span>
                  <span className="num font-medium">{formatINR(Math.max(0, totals.total - paidNowPaise))}</span>
                </p>
                {!phone && <p className="text-[12px] text-stone-500">{t('billing.enterMobileAbove')}</p>}
              </div>
            )}
          </section>

          <ErrorBanner message={error} />
          <Button className="h-11 w-full text-[15px]" onClick={() => void save()} loading={create.isPending} disabled={cart.length === 0}>
            {t('billing.save', { amount: formatINR(totals.total) })}
            <span className="ml-1 text-[12px] font-normal opacity-70">F4</span>
          </Button>
        </aside>
      </div>

      <BarcodeScannerModal open={scanning} onClose={() => setScanning(false)} onDetected={onScanned} />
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
