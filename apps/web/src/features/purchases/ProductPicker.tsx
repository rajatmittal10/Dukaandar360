import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatQty, type Paginated, type ProductDTO } from '@ims/shared';
import { api } from '@/lib/api';
import { Combobox, buildOptions } from '@/components/Combobox';
import { useDebounce } from '@/lib/useDebounce';
import { useProducts } from '@/features/inventory/api';

/**
 * Search your products by name, code or barcode (a USB scanner works here too:
 * it types the barcode and presses Enter, which picks the match).
 * If nothing matches, the last option adds it as a new product.
 */
export function ProductPicker({
  onPick,
  onCreate,
  error,
  autoFocus,
}: {
  onPick: (p: ProductDTO) => void;
  onCreate: (name: string) => void;
  error?: string;
  autoFocus?: boolean;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const search = useDebounce(text.trim(), 200);
  const { data, isFetching } = useProducts({ search, categoryId: '', lowStock: false, page: 1 });
  const items = data?.items ?? [];

  const options = buildOptions(
    items,
    text,
    (p) => ({ key: p.id, label: p.name, meta: `${formatQty(p.currentStock)} ${t(`labels.units.${p.unit}`)}` }),
    { filter: false }, // the server already filtered by the search text
  );

  return (
    <Combobox
      label={t('invoice.item')}
      hideLabel
      value={text}
      onInputChange={setText}
      options={options}
      loading={isFetching && items.length === 0}
      onSelect={(o) => {
        if (o.create) return onCreate(o.label);
        const p = items.find((i) => i.id === o.key);
        if (p) onPick(p);
      }}
      placeholder={t('billing.searchLabel')}
      emptyText={t('purchase.typeName')}
      createLabel={(name) => t('purchase.addNewProduct', { name })}
      error={error}
      autoFocus={autoFocus}
      // Leaving the box with typed text accepts it: an existing product with that
      // name (or barcode/code) is picked, otherwise it becomes a new product.
      onCommit={async (typed) => {
        const q = typed.trim();
        if (!q) return;
        const res = await api<Paginated<ProductDTO>>(`/products?search=${encodeURIComponent(q)}&pageSize=10`);
        const lower = q.toLowerCase();
        const match = res.items.find(
          (p) => p.name.toLowerCase() === lower || p.barcode === q || p.sku?.toLowerCase() === lower,
        );
        if (match) onPick(match);
        else onCreate(q);
      }}
    />
  );
}
