import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';
import {
  PAYMENT_OUT_MODES,
  formatINR,
  toPaise,
  toRupees,
  type CustomerDTO,
  type PaymentOutMode,
} from '@ims/shared';
import { Modal } from '@/components/Modal';
import { Button, ErrorBanner, Field, SelectField } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { isMoneyText, normalizeMobile, todayISO } from '@/lib/format';
import { useRecordCustomerPayment, useSaveCustomer } from './api';

function messageOf(err: unknown) {
  if (err instanceof ApiError && err.fields) return Object.values(err.fields).flat().filter(Boolean)[0] ?? err.message;
  return err instanceof Error ? err.message : i18n.t('common.couldNotSave');
}

export function CustomerFormModal({ open, onClose, customer }: { open: boolean; onClose: () => void; customer?: CustomerDTO }) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={customer ? t('customer.editTitle') : t('customer.add')}>
      <CustomerForm customer={customer} onDone={onClose} />
    </Modal>
  );
}

function CustomerForm({ customer, onDone }: { customer?: CustomerDTO; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useSaveCustomer(customer?.id);
  const [name, setName] = useState(customer?.name ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [error, setError] = useState<string>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError(t('customer.errName'));
    const mobile = normalizeMobile(phone);
    if (phone.trim() && !mobile) return setError(t('billing.errMobile'));
    try {
      await save.mutateAsync({ name: name.trim(), phone: mobile || null });
      onDone();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ErrorBanner message={error} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('billing.name')} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        <Field label={t('customer.mobile')} inputMode="tel" placeholder={t('customer.tenDigits')} value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" loading={save.isPending}>
          {customer ? t('common.saveChanges') : t('customer.add')}
        </Button>
      </div>
    </form>
  );
}

export function CustomerPaymentModal({ open, onClose, customer }: { open: boolean; onClose: () => void; customer: CustomerDTO }) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={t('customer.payTitle', { name: customer.name })}>
      <PaymentForm customer={customer} onDone={onClose} />
    </Modal>
  );
}

function PaymentForm({ customer, onDone }: { customer: CustomerDTO; onDone: () => void }) {
  const { t } = useTranslation();
  const pay = useRecordCustomerPayment(customer.id);
  const [amount, setAmount] = useState(String(toRupees(Math.max(0, customer.balance))));
  const [mode, setMode] = useState<PaymentOutMode>('CASH');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const amountPaise = isMoneyText(amount) ? toPaise(amount) : 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (amountPaise <= 0) return setError(t('customer.errAmount'));
    if (amountPaise > customer.balance) return setError(t('customer.errOwesOnly', { name: customer.name, amount: formatINR(customer.balance) }));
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
        {t('customer.owes')} <span className="num font-medium text-stone-900">{formatINR(customer.balance)}</span>
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('customer.amountReceived')} inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
        <SelectField label={t('purchase.paidBy')} value={mode} onChange={(e) => setMode(e.target.value as PaymentOutMode)}>
          {PAYMENT_OUT_MODES.map((m) => (
            <option key={m} value={m}>
              {t(`labels.payment.${m}`)}
            </option>
          ))}
        </SelectField>
        <Field label={t('common.date')} type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
        <Field label={t('common.note')} placeholder={t('common.optional')} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {amountPaise > 0 && amountPaise <= customer.balance && (
        <p className="text-[13px] text-stone-600">
          {t('supplier.stillOwed')} <span className="num">{formatINR(customer.balance - amountPaise)}</span>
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

/** "Owes ₹150" / "Advance ₹100" / "Settled" — a negative balance means WE owe the customer. */
export function balanceLabel(balance: number): { text: string; cls: string } {
  if (balance > 0) return { text: formatINR(balance), cls: 'text-amber-800' };
  if (balance < 0) return { text: i18n.t('customer.advance', { amount: formatINR(-balance) }), cls: 'text-green-700' };
  return { text: formatINR(0), cls: 'text-stone-400' };
}
