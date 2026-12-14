import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatGstRate, formatINR } from '@ims/shared';
import { Button, PageHeader, cn } from '@/components/ui';
import { AnimatedNumber } from '@/components/motion';
import { useDebounce } from '@/lib/useDebounce';
import { tMessage } from '@/i18n/helpers';
import { useCategories, useInventorySummary, useProducts } from '@/features/inventory/api';
import { ProductFormModal } from '@/features/inventory/ProductFormModal';
import { StockBadge } from '@/features/inventory/StockBadge';

export function InventoryPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Filters live in the URL (?lowStock=true&category=...), so a filtered view
  // survives a page refresh and can be linked to from the dashboard.
  const [params, setParams] = useSearchParams();
  const categoryId = params.get('category') ?? '';
  const lowStock = params.get('lowStock') === 'true';
  const page = Number(params.get('page') ?? 1);

  const [search, setSearch] = useState(params.get('q') ?? '');
  const debouncedSearch = useDebounce(search.trim());
  const [adding, setAdding] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page'); // any filter change goes back to page 1
    setParams(next, { replace: true });
  }

  useEffect(() => {
    if (debouncedSearch !== (params.get('q') ?? '')) setFilter('q', debouncedSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  // Press "/" anywhere to jump to search, like many desktop tools.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (e.key === '/' && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const products = useProducts({ search: debouncedSearch, categoryId, lowStock, page });
  const summary = useInventorySummary();
  const categories = useCategories();

  const data = products.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const hasFilters = !!(debouncedSearch || categoryId || lowStock);
  const s = summary.data;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={t('stock.title')}
        subtitle={t('stock.subtitle')}
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus size={16} /> {t('stock.addProduct')}
          </Button>
        }
      />

      {/* Summary strip */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('stock.products')} value={s?.totalProducts ?? null} />
        <Stat
          label={t('stock.lowStock')}
          value={s?.lowStockCount ?? null}
          tone={s && s.lowStockCount > 0 ? 'amber' : undefined}
          onClick={() => setFilter('lowStock', lowStock ? '' : 'true')}
          active={lowStock}
        />
        <Stat label={t('stock.outOfStock')} value={s?.outOfStockCount ?? null} tone={s && s.outOfStockCount > 0 ? 'red' : undefined} />
        <Stat label={t('stock.stockValue')} value={s?.stockValue ?? null}
          money />
      </div>

      {/* Filters */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-60">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            ref={searchRef}
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('stock.searchPlaceholder')}
            aria-label={t('stock.searchLabel')}
            className="h-9 w-full rounded-[10px] bg-stone-100 pl-9 pr-3 text-sm focus:outline-none focus:bg-surface focus:ring-4 focus:ring-brand-600/25"
          />
        </div>
        <select
          aria-label={t('stock.filterCategory')}
          value={categoryId}
          onChange={(e) => setFilter('category', e.target.value)}
          className="h-9 rounded-[10px] bg-stone-100 px-2.5 text-sm focus:outline-none"
        >
          <option value="">{t('stock.allCategories')}</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.productCount})
            </option>
          ))}
        </select>
        <label className="flex h-9 cursor-pointer items-center gap-2 rounded-[10px] bg-stone-100 px-3 text-sm">
          <input
            type="checkbox"
            checked={lowStock}
            onChange={(e) => setFilter('lowStock', e.target.checked ? 'true' : '')}
            className="accent-brand-700"
          />
          {t('stock.lowOnly')}
        </label>
      </div>

      {/* Table */}
      <div className="mt-3 overflow-hidden card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-[12px] font-medium uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t('stock.colProduct')}</th>
                <th className="hidden px-4 py-2.5 font-medium md:table-cell">{t('stock.category')}</th>
                <th className="px-4 py-2.5 font-medium">{t('stock.colStock')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('stock.salePrice')}</th>
                <th className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">{t('stock.colCost')}</th>
                <th className="hidden px-4 py-2.5 text-right font-medium lg:table-cell">{t('invoice.gst')}</th>
              </tr>
            </thead>
            <tbody className={cn(products.isPlaceholderData && 'opacity-60')}>
              {products.isLoading && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-stone-500">
                    {t('common.loading')}
                  </td>
                </tr>
              )}
              {products.isError && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-red-700">
                    {t('stock.loadError')} {tMessage(products.error.message)}
                  </td>
                </tr>
              )}
              {data?.items.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => navigate(`/inventory/${p.id}`)}
                  className="cursor-pointer border-b border-stone-100 last:border-0 hover:bg-stone-50"
                >
                  <td className="px-4 py-2.5">
                    <a
                      href={`/inventory/${p.id}`}
                      onClick={(e) => e.preventDefault()}
                      className="font-medium text-stone-900 focus:underline focus:outline-none"
                    >
                      {p.name}
                    </a>
                    {(p.sku || p.barcode) && <div className="num text-[12px] text-stone-500">{p.sku ?? p.barcode}</div>}
                  </td>
                  <td className="hidden px-4 py-2.5 text-stone-600 md:table-cell">{p.category?.name ?? '—'}</td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <StockBadge product={p} />
                  </td>
                  <td className="num whitespace-nowrap px-4 py-2.5 text-right">{formatINR(p.salePrice)}</td>
                  <td className="num hidden whitespace-nowrap px-4 py-2.5 text-right text-stone-600 sm:table-cell">
                    {formatINR(p.costPrice)}
                  </td>
                  <td className="num hidden px-4 py-2.5 text-right text-stone-600 lg:table-cell">{formatGstRate(p.gstRate)}</td>
                </tr>
              ))}
              {data && data.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    {hasFilters ? (
                      <span className="text-stone-500">{t('stock.noMatch')}</span>
                    ) : (
                      <div>
                        <div className="font-medium">{t('stock.empty')}</div>
                        <p className="mt-1 text-stone-500">{t('stock.emptyHint')}</p>
                        <Button className="mt-4" onClick={() => setAdding(true)}>
                          <Plus size={16} /> {t('stock.addFirst')}
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {data && data.total > data.pageSize && (
          <div className="flex items-center justify-between border-t border-stone-200 px-4 py-2.5 text-[13px] text-stone-600">
            <span className="num">
              {t('common.range', { from: (page - 1) * data.pageSize + 1, to: Math.min(page * data.pageSize, data.total), total: data.total })}
            </span>
            <div className="flex gap-2">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setFilter('page', String(page - 1))}>
                {t('common.previous')}
              </Button>
              <Button variant="secondary" disabled={page >= totalPages} onClick={() => setFilter('page', String(page + 1))}>
                {t('common.next')}
              </Button>
            </div>
          </div>
        )}
      </div>

      <ProductFormModal open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function Stat({
  label,
  value,
  money,
  tone,
  onClick,
  active,
}: {
  label: string;
  value: number | null;
  money?: boolean;
  tone?: "amber" | "red";
  onClick?: () => void;
  active?: boolean;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      aria-pressed={onClick ? active : undefined}
      className={cn(
        "card px-5 py-4 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/35",
        onClick && "card-hover",
        active && "bg-amber-50 ring-2 ring-amber-500",
      )}
    >
      <div className="text-[13px] font-medium text-stone-500">{label}</div>
      <div
        className={cn(
          "mt-1 text-[21px] font-semibold tracking-[-0.02em] sm:text-[24px]",
          tone === "amber" && "text-amber-700",
          tone === "red" && "text-red-700",
        )}
      >
        {value === null ? "–" : <AnimatedNumber value={value} format={money ? formatINR : String} />}
      </div>
    </Tag>
  );
}
