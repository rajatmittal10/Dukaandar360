import { forwardRef, useId, useState } from 'react';
import { Camera, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatINR, formatQty, type Paginated, type ProductDTO } from '@ims/shared';
import { api } from '@/lib/api';
import { cn } from '@/components/ui';
import { useDebounce } from '@/lib/useDebounce';
import { useProducts } from '@/features/inventory/api';

/**
 * The counter's search box. Three ways to add an item:
 *  1. type a name, pick from the list (↑ ↓ Enter)
 *  2. USB barcode scanner: it types the code and presses Enter very fast, faster than
 *     the debounced search. So on Enter we look the code up directly and add the exact
 *     barcode/code match without waiting for the list.
 *  3. camera button (opens the scanner)
 */
export const BillingSearch = forwardRef<HTMLInputElement, { onAdd: (p: ProductDTO) => void; onCamera: () => void }>(
  function BillingSearch({ onAdd, onCamera }, ref) {
    const id = useId();
    const { t } = useTranslation();
    const [text, setText] = useState('');
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const [notFound, setNotFound] = useState<string>();
    const search = useDebounce(text.trim(), 150);
    const { data } = useProducts({ search, categoryId: '', lowStock: false, page: 1 });
    const items = search ? (data?.items.slice(0, 8) ?? []) : [];
    const listFresh = search === text.trim();

    function add(p: ProductDTO) {
      onAdd(p);
      setText('');
      setOpen(false);
      setActive(0);
      setNotFound(undefined);
    }

    async function onEnter() {
      const q = text.trim();
      if (!q) return;
      if (listFresh && items[active]) return add(items[active]!);
      // Scanner (or very fast typing): ask the server now.
      const res = await api<Paginated<ProductDTO>>(`/products?search=${encodeURIComponent(q)}&pageSize=10`);
      const exact = res.items.find((p) => p.barcode === q || p.sku?.toLowerCase() === q.toLowerCase());
      const pick = exact ?? (res.items.length === 1 ? res.items[0] : undefined);
      if (pick) add(pick);
      else if (res.items.length > 1) setOpen(true);
      else setNotFound(q);
    }

    return (
      <div className="relative">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              ref={ref}
              role="combobox"
              aria-label={t('billing.searchLabel')}
              aria-expanded={open && items.length > 0}
              aria-controls={`${id}-list`}
              aria-activedescendant={open && items[active] ? `${id}-${items[active]!.id}` : undefined}
              autoComplete="off"
              autoFocus
              value={text}
              placeholder={t('billing.searchPlaceholder')}
              onChange={(e) => {
                setText(e.target.value);
                setOpen(true);
                setActive(0);
                setNotFound(undefined);
              }}
              onBlur={() => setOpen(false)}
              onFocus={() => text && setOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setOpen(true);
                  setActive((a) => Math.min(a + 1, items.length - 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActive((a) => Math.max(a - 1, 0));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  void onEnter();
                } else if (e.key === 'Escape') {
                  setText('');
                  setOpen(false);
                }
              }}
              className="h-11 w-full rounded-[10px] bg-stone-100 pl-10 pr-3 text-[15px] focus:outline-none focus:bg-surface focus:ring-4 focus:ring-brand-600/25"
            />
          </div>
          <button
            type="button"
            onClick={onCamera}
            aria-label={t('billing.scanCamera')}
            title={t('billing.scanCamera')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-stone-100 text-stone-700 hover:bg-stone-100"
          >
            <Camera size={19} />
          </button>
        </div>

        {notFound && (
          <p className="mt-1.5 text-[13px] text-amber-800">
            {t('billing.noMatch', { q: notFound })}
          </p>
        )}

        {open && items.length > 0 && (
          <ul
            id={`${id}-list`}
            role="listbox"
            className="absolute z-20 mt-1.5 w-full origin-top animate-[sheet-in_0.2s_cubic-bezier(0.22,1,0.36,1)] overflow-hidden rounded-[14px] bg-surface p-1 shadow-[var(--shadow-pop)]"
          >
            {items.map((p, i) => (
              <li
                key={p.id}
                id={`${id}-${p.id}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  add(p);
                }}
                onMouseEnter={() => setActive(i)}
                className={cn('flex cursor-pointer items-center justify-between gap-3 rounded-[10px] px-3 py-2', i === active && 'bg-stone-100')}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className={cn('num text-[12px]', p.currentStock <= 0 ? 'text-red-700' : 'text-stone-500')}>
                    {t('billing.inStock', { qty: formatQty(p.currentStock), unit: t(`labels.units.${p.unit}`) })}
                  </span>
                </span>
                <span className="num shrink-0">{formatINR(p.salePrice)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  },
);
