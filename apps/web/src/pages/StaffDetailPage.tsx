import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatINR } from '@ims/shared';
import { paymentLabel } from '@/i18n/helpers';
import { Button, cn } from '@/components/ui';
import { riseIn, stagger } from '@/components/motion';
import { formatDate } from '@/lib/format';
import { isoDay, isoMonth, monthLabel, shiftMonth, useDeleteAdvance, useEmployee, useSaveEmployee, useUndoSalary, weekdayName } from '@/features/staff/api';
import { AdvanceModal, EmployeeModal, PaySalaryModal, SalaryBreakdown } from '@/features/staff/StaffModals';
import { StaffLoginCard } from '@/features/staff/StaffLogin';

const DAY_STYLE = {
  PRESENT: 'bg-green-50 text-green-700',
  HALF_DAY: 'bg-amber-50 text-amber-700',
  ABSENT: 'bg-red-50 text-red-700',
} as const;

export function StaffDetailPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const current = isoMonth(new Date());
  const month = params.get('month') ?? current;
  const { data, isLoading, error } = useEmployee(id, month);
  const undo = useUndoSalary();
  const delAdvance = useDeleteAdvance();
  const save = useSaveEmployee(id);
  const [editing, setEditing] = useState(false);
  const [advance, setAdvance] = useState(false);
  const [paying, setPaying] = useState(false);

  if (isLoading) return <div className="text-stone-500">{t('common.loading')}</div>;
  if (error || !data) {
    return (
      <div className="mx-auto max-w-4xl">
        <p className="text-stone-600">{t('staff.notFound')}</p>
        <Link to="/staff" className="mt-2 inline-block text-brand-700 hover:underline">
          {t('staff.back')}
        </Link>
      </div>
    );
  }

  const { employee: e, salary: s, days } = data;
  const byDate = new Map(days.map((d) => [d.date, d]));
  const [y, m] = month.split('-').map(Number) as [number, number];
  const daysInMonth = new Date(y, m, 0).getDate();
  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const todayIso = isoDay(new Date()); // local (India) date, not UTC

  async function onUndo() {
    if (!s.paid || !confirm(t('staff.undoConfirm', { name: e.name, month: monthLabel(month) }))) return;
    await undo.mutateAsync(s.paid.id);
  }

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="mx-auto max-w-4xl">
      <Link to="/staff" className="inline-flex items-center gap-1 text-[14px] text-stone-600 hover:text-stone-900">
        <ArrowLeft size={15} /> {t('nav.attendance')}
      </Link>

      <motion.div variants={riseIn} className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.025em] sm:text-[32px]">{e.name}</h1>
          <p className="text-[15px] text-stone-600">
            {e.jobTitle ?? t('common.staff')} · {t('staff.perMonth', { amount: formatINR(e.monthlySalary) })} · {t('staff.hoursDay', { hours: e.dailyHours })} ·{' '}
            {e.weeklyOff === null ? t('staff.noDayOff') : t('staff.offOn', { day: weekdayName(e.weeklyOff) })}
            {!e.isActive && <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-[12px]">{t('staff.left')}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setEditing(true)}>
            {t('common.edit')}
          </Button>
          <Button variant="secondary" onClick={() => setAdvance(true)}>
            {t('staff.giveAdvance')}
          </Button>
        </div>
      </motion.div>

      {/* Month picker */}
      <motion.div variants={riseIn} className="mt-5 flex w-fit items-center gap-1 rounded-full bg-stone-100 p-1">
        <button type="button" aria-label={t('staff.prevMonth')} onClick={() => setParams({ month: shiftMonth(month, -1) })} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-stone-200">
          <ChevronLeft size={17} />
        </button>
        <span className="min-w-40 px-2 text-center text-[15px] font-semibold">{monthLabel(month)}</span>
        <button
          type="button"
          aria-label={t('staff.nextMonth')}
          disabled={month >= current}
          onClick={() => setParams({ month: shiftMonth(month, 1) })}
          className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-stone-200 disabled:opacity-30"
        >
          <ChevronRight size={17} />
        </button>
      </motion.div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        {/* Calendar */}
        <motion.section variants={riseIn} className="card p-5">
          <h2 className="text-[17px] font-semibold">{t('nav.attendance')}</h2>
          <div className="mt-2 flex flex-wrap gap-2 text-[13px] font-medium">
            <span className="rounded-full bg-green-50 px-2.5 py-0.5 text-green-700">{t('attendance.present', { count: s.presentDays })}</span>
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700">{t('attendance.half', { count: s.halfDays })}</span>
            <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-red-700">{t('attendance.absent', { count: s.absentDays - s.halfDays / 2 })}</span>
            <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-stone-600">
              {t('staff.hoursWorked', { hours: s.totalHours, full: s.fullHourDays })}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-[12px]">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="font-medium text-stone-500">
                {weekdayName(i, 'narrow')}
              </div>
            ))}
            {Array.from({ length: firstWeekday }, (_, i) => (
              <div key={`b${i}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const iso = `${month}-${String(i + 1).padStart(2, '0')}`;
              const d = byDate.get(iso);
              const off = e.weeklyOff === new Date(y, m - 1, i + 1).getDay();
              const before = iso < e.joinedOn;
              const future = iso > todayIso;
              return (
                <div
                  key={iso}
                  title={
                    d
                      ? `${t(`labels.attendance.${d.status}`)}${d.hours != null ? `, ${t('staff.hours', { hours: d.hours })}` : ''}`
                      : off
                        ? t('attendance.weeklyOff')
                        : before
                          ? t('staff.notJoined')
                          : future
                            ? ''
                            : t('staff.notMarked')
                  }
                  className={cn(
                    'num flex aspect-square flex-col items-center justify-center rounded-[10px] text-[13px] font-medium',
                    d ? DAY_STYLE[d.status] : off ? 'bg-brand-50 text-brand-700' : before || future ? 'text-stone-300' : 'bg-stone-100 text-stone-500',
                  )}
                >
                  {i + 1}
                  {d?.hours != null && <span className="text-[10px] opacity-80">{d.hours}h</span>}
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-[12px] text-stone-500">{t('staff.calendarKey')}</p>
        </motion.section>

        {/* Salary */}
        <motion.section variants={riseIn} className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold">{t('nav.salary')}</h2>
            {s.paid ? (
              <span className="flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-0.5 text-[13px] font-medium text-green-700">
                <CheckCircle2 size={14} /> {t('common.paid')}
              </span>
            ) : (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[13px] font-medium text-amber-700">{t('staff.pending')}</span>
            )}
          </div>
          <div className="mt-3">
            <SalaryBreakdown s={s} />
          </div>
          {s.paid ? (
            <div className="mt-4 flex items-center justify-between gap-2 text-[13px] text-stone-600">
              <span>
                {t('staff.paidOn', { date: formatDate(s.paid.paidAt) })} · {paymentLabel(s.paid.mode)}
              </span>
              <Button variant="danger" className="h-8" onClick={onUndo} loading={undo.isPending}>
                {t('staff.undo')}
              </Button>
            </div>
          ) : (
            <Button className="mt-4 w-full" onClick={() => setPaying(true)} disabled={s.eligibleDays === 0}>
              {t('staff.payAmount', { amount: formatINR(s.net) })}
            </Button>
          )}
        </motion.section>
      </div>

      {/* App login: lets this person make bills on their own login */}
      <motion.div variants={riseIn}>
        <StaffLoginCard employee={e} login={data.login} />
      </motion.div>

      {/* Advances */}
      <motion.section variants={riseIn} className="card mt-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold">{t('staff.advances')}</h2>
          <Button variant="ghost" className="h-8" onClick={() => setAdvance(true)}>
            {t('staff.giveAdvance')}
          </Button>
        </div>
        {data.advances.length === 0 ? (
          <p className="mt-2 text-stone-500">{t('staff.noAdvances')}</p>
        ) : (
          <ul className="mt-2 divide-y divide-stone-100">
            {data.advances.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                <span>
                  <span className="num">{formatDate(a.date)}</span>
                  <span className="text-stone-500"> · {paymentLabel(a.mode)}{a.note ? ` · ${a.note}` : ''}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="num font-medium">{formatINR(a.amount)}</span>
                  {a.deducted ? (
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[12px] text-stone-600">{t('staff.cutFromSalary')}</span>
                  ) : (
                    <button
                      type="button"
                      aria-label={t('staff.deleteAdvance')}
                      onClick={() => confirm(t('staff.deleteAdvanceConfirm')) && delAdvance.mutate(a.id)}
                      className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-red-700"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </motion.section>

      {/* Past payments */}
      {data.payments.length > 0 && (
        <motion.section variants={riseIn} className="card mt-4 p-5">
          <h2 className="text-[17px] font-semibold">{t('staff.salaryHistory')}</h2>
          <ul className="mt-2 divide-y divide-stone-100">
            {data.payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2.5">
                <button type="button" onClick={() => setParams({ month: p.month })} className="text-left hover:underline">
                  {monthLabel(p.month)}
                </button>
                <span className="num text-stone-600">
                  {formatINR(p.netPaid)} · {formatDate(p.paidAt)}
                </span>
              </li>
            ))}
          </ul>
        </motion.section>
      )}

      {e.isActive && (
        <button
          type="button"
          onClick={() => confirm(t('staff.leftConfirm', { name: e.name })) && save.mutate({ isActive: false })}
          className="mt-6 text-[14px] text-stone-500 hover:text-red-700"
        >
          {t('staff.hasLeft', { name: e.name })}
        </button>
      )}

      <EmployeeModal open={editing} onClose={() => setEditing(false)} employee={e} />
      <AdvanceModal open={advance} onClose={() => setAdvance(false)} employee={e} />
      {paying && <PaySalaryModal open onClose={() => setPaying(false)} employee={e} salary={s} />}
    </motion.div>
  );
}
