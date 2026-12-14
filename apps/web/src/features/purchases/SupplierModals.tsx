import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';
import {
  PAYMENT_OUT_MODES,
  formatINR,
  toPaise,
  toRupees,
  type PaymentOutMode,
  type SupplierDTO,
} from '@ims/shared';
import { Modal } from '@/components/Modal';
import { Button, ErrorBanner, Field, SelectField } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { isMoneyText, todayISO } from '@/lib/format';
import { useRecordSupplierPayment, useSaveSupplier } from './api';

function messageOf(err: unknown) {
  if (err instanceof ApiError && err.fields) return Object.values(err.fields).flat().filter(Boolean)[0] ?? err.message;
  return err instanceof Error ? err.message : i18n.t('common.couldNotSave');
}

export function SupplierFormModal({ open, onClose, supplier }: { open: boolean; onClose: () => void; supplier?: SupplierDTO }) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={supplier ? t('supplier.editTitle') : t('supplier.add')}>
      <SupplierForm supplier={supplier} onDone={onClose} />
    </Modal>
  );
}

function SupplierForm({ supplier, onDone }: { supplier?: SupplierDTO; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useSaveSupplier(supplier?.id);
  const [name, setName] = useState(supplier?.name ?? '');
  const [phone, setPhone] = useState(supplier?.phone ?? '');
  const [gstin, setGstin] = useState(supplier?.gstin ?? '');
  const [error, setError] = useState<string>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError(t('supplier.errName'));
    try {
      await save.mutateAsync({ name: name.trim(), phone: phone.trim() || null, gstin: gstin.trim().toUpperCase() || null });
      onDone();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ErrorBanner message={error} />
      <Field label={t('supplier.name')} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('common.phone')} inputMode="tel" placeholder={t('common.optional')} value={phone} onChange={(e) => setPhone(e.target.value)} />
        <Field label="GSTIN" placeholder={t('common.optional')} maxLength={15} value={gstin} onChange={(e) => setGstin(e.target.value)} />
      </div>
      <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" loading={save.isPending}>
          {supplier ? t('common.saveChanges') : t('supplier.add')}
        </Button>
      </div>
    </form>
  );
}

export function SupplierPaymentModal({ open, onClose, supplier }: { open: boolean; onClose: () => void; supplier: SupplierDTO }) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={t('supplier.payTitle', { name: supplier.name })}>
      <PaymentForm supplier={supplier} onDone={onClose} />
    </Modal>
  );
}

function PaymentForm({ supplier, onDone }: { supplier: SupplierDTO; onDone: () => void }) {
  const { t } = useTranslation();
  const pay = useRecordSupplierPayment(supplier.id);
  const [amount, setAmount] = useState(String(toRupees(supplier.balance)));
  const [mode, setMode] = useState<PaymentOutMode>('CASH');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  const amountPaise = isMoneyText(amount) ? toPaise(amount) : 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (amountPaise <= 0) return setError(t('supplier.errAmount'));
    if (amountPaise > supplier.balance) return setError(t('supplier.errOweOnly', { amount: formatINR(supplier.balance) }));
    try {
      await pay.mutateAsync({ amount: amountPaise, mode, date, note: note.trim() || undefined });
      onDone();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ErrorBanner message={error} />
      <p className="text-stone-600">
        {t('supplier.youOwe')} <span className="num font-medium text-stone-900">{formatINR(supplier.balance)}</span>
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('supplier.amountPaid')} inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
        <SelectField label={t('purchase.paidBy')} value={mode} onChange={(e) => setMode(e.target.value as PaymentOutMode)}>
          {PAYMENT_OUT_MODES.map((m) => (
            <option key={m} value={m}>
              {t(`labels.payment.${m}`)}
            </option>
          ))}
        </SelectField>
        <Field label={t('common.date')} type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
        <Field label={t('common.note')} placeholder={t('supplier.notePlaceholder')} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {amountPaise > 0 && amountPaise <= supplier.balance && (
        <p className="text-[13px] text-stone-600">
          {t('supplier.stillOwed')} <span className="num">{formatINR(supplier.balance - amountPaise)}</span>
        </p>
      )}
      <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" loading={pay.isPending}>
          {t('common.savePayment')}
        </Button>
      </div>
    </form>
  );
}
