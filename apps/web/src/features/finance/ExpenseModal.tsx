import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EXPENSE_CATEGORIES, PAYMENT_OUT_MODES, toPaise, type PaymentOutMode } from '@ims/shared';
import { expenseCategory, expenseCategoryKey } from '@/i18n/helpers';
import { Modal } from '@/components/Modal';
import { Combobox, buildOptions } from '@/components/Combobox';
import { Button, ErrorBanner, Field, SelectField } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { isMoneyText, todayISO } from '@/lib/format';
import { useCreateExpense, useExpenseCategories } from './api';

export function ExpenseModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={t('finance.addExpense')}>
      <ExpenseForm onDone={onClose} />
    </Modal>
  );
}

function ExpenseForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const create = useCreateExpense();
  const used = useExpenseCategories();
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [mode, setMode] = useState<PaymentOutMode>('CASH');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  // Categories this shop used before come first, then the standard suggestions.
  // Shown in the chosen language; saved under the standard name (see expenseCategoryKey).
  const all = [...new Set([...(used.data ?? []), ...EXPENSE_CATEGORIES].map(expenseCategory))];
  const options = buildOptions(all, category, (c) => ({ key: c, label: c }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (!category.trim()) return setError(t('finance.errCategory'));
    if (!isMoneyText(amount) || toPaise(amount) <= 0) return setError(t('finance.errAmount'));
    try {
      await create.mutateAsync({ category: expenseCategoryKey(category.trim()), amount: toPaise(amount), date, paymentMode: mode, note: note.trim() || undefined });
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setError(Object.values(err.fields).flat().filter(Boolean)[0] ?? err.message);
      else setError(err instanceof Error ? err.message : t('common.couldNotSave'));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ErrorBanner message={error} />
      <div className="grid grid-cols-2 gap-3">
        <Combobox
          label={t('stock.category')}
          autoFocus
          value={category}
          onInputChange={setCategory}
          onSelect={(o) => setCategory(o.label)}
          options={options}
          placeholder={t('finance.categoryPlaceholder')}
          createLabel={(text) => t('finance.useCategory', { text })}
        />
        <Field label={t('finance.amount')} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Field label={t('common.date')} type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
        <SelectField label={t('purchase.paidBy')} value={mode} onChange={(e) => setMode(e.target.value as PaymentOutMode)}>
          {PAYMENT_OUT_MODES.map((m) => (
            <option key={m} value={m}>
              {t(`labels.payment.${m}`)}
            </option>
          ))}
        </SelectField>
      </div>
      <Field label={t('common.note')} placeholder={t('finance.notePlaceholder')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" loading={create.isPending}>
          {t('finance.save')}
        </Button>
      </div>
    </form>
  );
}
