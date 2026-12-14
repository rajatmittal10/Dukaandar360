import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatINR, type EmployeeDTO, type SalarySummary } from '@ims/shared';
import { paymentLabel, tMessage } from '@/i18n/helpers';
import { Button, PageHeader, cn } from '@/components/ui';
import { AnimatedNumber, riseIn, stagger } from '@/components/motion';
import { formatDate } from '@/lib/format';
import { isoMonth, monthLabel, shiftMonth, useSalaryList } from '@/features/staff/api';
import { PaySalaryModal } from '@/features/staff/StaffModals';

export function StaffSalaryPage() {
  const { t } = useTranslation();
  const current = isoMonth(new Date());
  const [month, setMonth] = useState(current);
  const { data, isLoading, isError, error } = useSalaryList(month);
  const [paying, setPaying] = useState<{ employee: EmployeeDTO; salary: SalarySummary } | null>(null);

  const rows = data ?? [];
  const pending = rows.filter((r) => !r.salary.paid);
  const totalPending = pending.reduce((sum, r) => sum + r.salary.net, 0);
  const totalPaid = rows.filter((r) => r.salary.paid).reduce((sum, r) => sum + (r.salary.paid?.netPaid ?? 0), 0);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t('nav.salary')} subtitle={t('staff.salarySubtitle')} />

      <div className="mt-5 flex items-center gap-1 self-start rounded-full bg-stone-100 p-1" style={{ width: 'fit-content' }}>
        <button type="button" aria-label={t('staff.prevMonth')} onClick={() => setMonth(shiftMonth(month, -1))} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-stone-200">
          <ChevronLeft size={17} />
        </button>
        <span className="min-w-40 px-2 text-center text-[15px] font-semibold">{monthLabel(month)}</span>
        <button
          type="button"
          aria-label={t('staff.nextMonth')}
          disabled={month >= current}
          onClick={() => setMonth(shiftMonth(month, 1))}
          className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-stone-200 disabled:opacity-30"
        >
          <ChevronRight size={17} />
        </button>
      </div>

      {rows.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-md">
          <div className="card px-5 py-4">
            <div className="text-[13px] font-medium text-stone-500">{t('staff.stillToPay')}</div>
            <div className={cn('mt-1 text-[22px] font-semibold', totalPending > 0 && 'text-amber-700')}>
              <AnimatedNumber value={totalPending} format={formatINR} />
            </div>
          </div>
          <div className="card px-5 py-4">
            <div className="text-[13px] font-medium text-stone-500">{t('common.paid')}</div>
            <div className="mt-1 text-[22px] font-semibold text-green-700">
              <AnimatedNumber value={totalPaid} format={formatINR} />
            </div>
          </div>
        </div>
      )}

      {isError && <p className="mt-6 text-red-700">{t('staff.salaryLoadError')} {tMessage(error.message)}</p>}
      {isLoading && <p className="mt-6 text-stone-500">{t('common.loading')}</p>}
      {data && rows.length === 0 && (
        <div className="card mt-6 px-6 py-12 text-center text-stone-500">
          {t('staff.nobody', { month: monthLabel(month) })}{' '}
          <Link to="/staff" className="text-brand-700 hover:underline">
            {t('staff.addFromAttendance')}
          </Link>
        </div>
      )}

      <motion.ul key={month} variants={stagger} initial="hidden" animate="show" className="mt-4 space-y-3">
        {rows.map(({ employee: e, salary: s }) => (
          <motion.li key={e.id} variants={riseIn} className="card flex flex-wrap items-center gap-4 p-4 sm:p-5">
            <Link to={`/staff/${e.id}?month=${month}`} className="min-w-0 flex-1 hover:underline">
              <div className="truncate text-[17px] font-semibold">{e.name}</div>
              <div className="text-[13px] text-stone-500">
                {t('staff.perMonth', { amount: formatINR(e.monthlySalary) })}
                {s.absentDays > 0 && <> · {t('staff.daysAbsent', { count: s.absentDays })}</>}
                {s.advances > 0 && <> · {t('billing.advance', { amount: formatINR(s.advances) })}</>}
              </div>
            </Link>
            <div className="text-right">
              <div className="num text-[19px] font-semibold">{formatINR(s.net)}</div>
              {s.paid ? (
                <div className="flex items-center justify-end gap-1 text-[13px] font-medium text-green-700">
                  <CheckCircle2 size={14} /> {t('staff.paidOn', { date: formatDate(s.paid.paidAt) })} · {paymentLabel(s.paid.mode)}
                </div>
              ) : (
                <div className="text-[13px] font-medium text-amber-700">{t('staff.pending')}</div>
              )}
            </div>
            {!s.paid && <Button onClick={() => setPaying({ employee: e, salary: s })}>{t('staff.pay')}</Button>}
          </motion.li>
        ))}
      </motion.ul>

      {paying && <PaySalaryModal open onClose={() => setPaying(null)} employee={paying.employee} salary={paying.salary} />}
    </div>
  );
}
