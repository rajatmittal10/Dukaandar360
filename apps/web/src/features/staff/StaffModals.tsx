import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';
import {
  PAYMENT_OUT_MODES,
  WEEKDAYS,
  formatINR,
  toPaise,
  toRupees,
  type EmployeeDTO,
  type PaymentOutMode,
  type SalarySummary,
} from '@ims/shared';
import { Modal } from '@/components/Modal';
import { Button, ErrorBanner, Field, SelectField } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { isMoneyText, normalizeMobile, todayISO } from '@/lib/format';
import { monthLabel, useGiveAdvance, usePaySalary, useSaveEmployee, weekdayName } from './api';

const messageOf = (err: unknown) =>
  err instanceof ApiError && err.fields
    ? (Object.values(err.fields).flat().filter(Boolean)[0] ?? err.message)
    : err instanceof Error
      ? err.message
      : i18n.t('common.couldNotSave');

// ── Add / edit a staff member ──
export function EmployeeModal({ open, onClose, employee }: { open: boolean; onClose: () => void; employee?: EmployeeDTO }) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={employee ? t('staff.editTitle') : t('staff.addTitle')}>
      <EmployeeForm employee={employee} onDone={onClose} />
    </Modal>
  );
}

function EmployeeForm({ employee, onDone }: { employee?: EmployeeDTO; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useSaveEmployee(employee?.id);
  const [f, setF] = useState({
    name: employee?.name ?? '',
    phone: employee?.phone ?? '',
    jobTitle: employee?.jobTitle ?? '',
    salary: employee ? String(toRupees(employee.monthlySalary)) : '',
    hours: String(employee?.dailyHours ?? 9),
    weeklyOff: employee?.weeklyOff === null ? 'none' : String(employee?.weeklyOff ?? 0),
    joinedOn: employee?.joinedOn ?? todayISO(),
  });
  const [error, setError] = useState<string>();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (!f.name.trim()) return setError(t('staff.errName'));
    if (!isMoneyText(f.salary) || toPaise(f.salary) <= 0) return setError(t('staff.errSalary'));
    const phone = normalizeMobile(f.phone);
    if (f.phone.trim() && !phone) return setError(t('billing.errMobile'));
    const hours = Number(f.hours);
    if (!(hours >= 1 && hours <= 24)) return setError(t('staff.errHours'));
    try {
      await save.mutateAsync({
        name: f.name.trim(),
        phone: phone || null,
        jobTitle: f.jobTitle.trim() || null,
        monthlySalary: toPaise(f.salary),
        dailyHours: hours,
        weeklyOff: f.weeklyOff === 'none' ? null : Number(f.weeklyOff),
        joinedOn: f.joinedOn,
      });
      onDone();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ErrorBanner message={error} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('billing.name')} autoFocus value={f.name} onChange={set('name')} />
        <Field label={t('staff.job')} placeholder={t('staff.jobPlaceholder')} value={f.jobTitle} onChange={set('jobTitle')} />
        <Field label={t('staff.monthlySalary')} inputMode="decimal" value={f.salary} onChange={set('salary')} />
        <Field label={t('staff.mobileOptional')} inputMode="tel" value={f.phone} onChange={set('phone')} />
        <Field label={t('staff.hoursPerDay')} inputMode="decimal" value={f.hours} onChange={set('hours')} />
        <SelectField label={t('staff.weeklyOffPaid')} value={f.weeklyOff} onChange={set('weeklyOff')}>
          {WEEKDAYS.map((d, i) => (
            <option key={d} value={i}>
              {weekdayName(i)}
            </option>
          ))}
          <option value="none">{t('staff.noDayOff')}</option>
        </SelectField>
        <Field label={t('staff.joinedOn')} type="date" max={todayISO()} value={f.joinedOn} onChange={set('joinedOn')} />
      </div>
      <p className="text-[13px] text-stone-500">{t('staff.salaryRule')}</p>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" loading={save.isPending}>
          {employee ? t('common.saveChanges') : t('attendance.addStaff')}
        </Button>
      </div>
    </form>
  );
}

// ── Advance ──
export function AdvanceModal({ open, onClose, employee }: { open: boolean; onClose: () => void; employee: EmployeeDTO }) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={t('staff.advanceTitle', { name: employee.name })}>
      <AdvanceForm employee={employee} onDone={onClose} />
    </Modal>
  );
}

function AdvanceForm({ employee, onDone }: { employee: EmployeeDTO; onDone: () => void }) {
  const { t } = useTranslation();
  const give = useGiveAdvance(employee.id);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [mode, setMode] = useState<PaymentOutMode>('CASH');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!isMoneyText(amount) || toPaise(amount) <= 0) return setError(t('finance.errAmount'));
    try {
      await give.mutateAsync({ amount: toPaise(amount), date, mode, note: note.trim() || undefined });
      onDone();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ErrorBanner message={error} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('finance.amount')} inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
        <SelectField label={t('staff.givenBy')} value={mode} onChange={(e) => setMode(e.target.value as PaymentOutMode)}>
          {PAYMENT_OUT_MODES.map((m) => (
            <option key={m} value={m}>
              {t(`labels.payment.${m}`)}
            </option>
          ))}
        </SelectField>
        <Field label={t('common.date')} type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
        <Field label={t('common.note')} placeholder={t('common.optional')} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <p className="text-[13px] text-stone-500">{t('staff.advanceHint', { name: employee.name })}</p>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" loading={give.isPending}>
          {t('staff.saveAdvance')}
        </Button>
      </div>
    </form>
  );
}

// ── Pay salary (shows the breakdown first) ──
export function PaySalaryModal({
  open,
  onClose,
  employee,
  salary,
}: {
  open: boolean;
  onClose: () => void;
  employee: EmployeeDTO;
  salary: SalarySummary;
}) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={t('supplier.payTitle', { name: employee.name })}>
      <PayForm employee={employee} salary={salary} onDone={onClose} />
    </Modal>
  );
}

export function SalaryBreakdown({ s }: { s: SalarySummary }) {
  const { t } = useTranslation();
  const perDay = s.monthlySalary / s.daysInMonth;
  return (
    <dl className="space-y-1.5 text-[15px]">
      <Row label={t('staff.monthlySalaryLabel')} value={formatINR(s.monthlySalary)} />
      {s.eligibleDays < s.daysInMonth && <Row label={t('staff.partMonth', { worked: s.eligibleDays, days: s.daysInMonth })} value="" muted />}
      {s.absentDays > 0 && <Row label={`− ${t('staff.absentDays', { count: s.absentDays, perDay: formatINR(Math.round(perDay)) })}`} value={`− ${formatINR(Math.round(perDay * s.absentDays))}`} muted />}
      <Row label={t('staff.monthSalary')} value={formatINR(s.gross)} strong />
      {s.advances > 0 && <Row label={`− ${t('staff.advancesGiven')}`} value={`− ${formatINR(s.advances)}`} muted />}
      <div className="flex justify-between border-t border-stone-200 pt-2 text-[18px] font-semibold">
        <dt>{t('staff.toPayNow')}</dt>
        <dd className="num">{formatINR(s.net)}</dd>
      </div>
      {s.notMarkedDays > 0 && (
        <p className="pt-1 text-[13px] text-amber-700">
          {t('staff.notMarkedDays', { count: s.notMarkedDays })}
        </p>
      )}
    </dl>
  );
}

function Row({ label, value, strong, muted }: { label: string; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? 'font-medium' : ''} ${muted ? 'text-stone-600' : ''}`}>
      <dt>{label}</dt>
      <dd className="num shrink-0">{value}</dd>
    </div>
  );
}

function PayForm({ employee, salary, onDone }: { employee: EmployeeDTO; salary: SalarySummary; onDone: () => void }) {
  const { t } = useTranslation();
  const pay = usePaySalary();
  const [mode, setMode] = useState<PaymentOutMode>('CASH');
  const [error, setError] = useState<string>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await pay.mutateAsync({ employeeId: employee.id, month: salary.month, mode });
      onDone();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ErrorBanner message={error} />
      <p className="text-stone-600">{monthLabel(salary.month)}</p>
      <div className="rounded-[16px] bg-stone-100 p-4">
        <SalaryBreakdown s={salary} />
      </div>
      <SelectField label={t('purchase.paidBy')} value={mode} onChange={(e) => setMode(e.target.value as PaymentOutMode)}>
        {PAYMENT_OUT_MODES.map((m) => (
          <option key={m} value={m}>
            {t(`labels.payment.${m}`)}
          </option>
        ))}
      </SelectField>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" loading={pay.isPending}>
          {t('staff.payAmount', { amount: formatINR(salary.net) })}
        </Button>
      </div>
    </form>
  );
}
