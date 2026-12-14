import { useTranslation } from 'react-i18next';
import type { CategoryDTO } from '@ims/shared';
import { Combobox, buildOptions } from '@/components/Combobox';

/** Pick an existing category or type a new name (the server creates it on save). */
export function CategoryCombobox({
  value,
  onChange,
  categories,
  error,
  hideLabel,
}: {
  value: string;
  onChange: (name: string) => void;
  categories: CategoryDTO[];
  error?: string;
  hideLabel?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Combobox
      label={t('stock.category')}
      hideLabel={hideLabel}
      value={value}
      onInputChange={onChange}
      onSelect={(o) => onChange(o.label)}
      options={buildOptions(categories, value, (c) => ({ key: c.id, label: c.name, meta: c.productCount }))}
      placeholder={categories.length ? t('stock.categoryPick') : t('stock.categoryNew')}
      emptyText={t('stock.categoryEmpty')}
      error={error}
    />
  );
}
