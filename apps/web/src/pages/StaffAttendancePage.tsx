import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Clock, LogIn, LogOut, Plus } from 'lucide-react';
import { ATTENDANCE_STATUSES, type AttendanceStatus, type DayAttendanceRow } from '@ims/shared';
import { Button, ErrorBanner, PageHeader, cn } from '@/components/ui';
import { SPRING, riseIn, stagger } from '@/components/motion';
import { todayISO } from '@/lib/format';
import { dayLabel, nowHHMM, shiftDay, useDayAttendance, useMarkAttendance } from '@/features/staff/api';
import { EmployeeModal } from '@/features/staff/StaffModals';

const STATUS_TONE: Record<AttendanceStatus, string> = {
  PRESENT: 'text-green-700',
  HALF_DAY: 'text-amber-700',
  ABSENT: 'text-red-700',
};

export function StaffAttendancePage() {
  const { t } = useTranslation();
  const [date, setDate] = useState(todayISO());
  const [adding, setAdding] = useState(false);
  const { data, isLoading, isError, error } = useDayAttendance(date);
  const isToday = date === todayISO();

  const rows = data ?? [];
  const count = (s: AttendanceStatus) => rows.filter((r) => r.attendance?.status === s).length;
  const notMarked = rows.filter((r) => !r.attendance && !r.isWeeklyOff).length;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title={t('attendance.title')}
        subtitle={t('attendance.subtitle')}
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus size={16} /> {t('attendance.addStaff')}
          </Button>
        }
      />

      {/* Day picker */}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-full bg-stone-100 p-1">
          <button type="button" aria-label={t('attendance.prevDay')} onClick={() => setDate(shiftDay(date, -1))} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-stone-200">
            <ChevronLeft size={17} />
          </button>
          <span className="min-w-44 px-2 text-center text-[15px] font-semibold">{isToday ? t('attendance.today', { date: dayLabel(date, { day: 'numeric', month: 'long' }) }) : dayLabel(date)}</span>
          <button
            type="button"
            aria-label={t('attendance.nextDay')}
            disabled={isToday}
            onClick={() => setDate(shiftDay(date, 1))}
            className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-stone-200 disabled:opacity-30"
          >
            <ChevronRight size={17} />
          </button>
        </div>
        {!isToday && (
          <button type="button" onClick={() => setDate(todayISO())} className="text-[14px] font-medium text-brand-700">
            {t('attendance.backToToday')}
          </button>
        )}
      </div>

      {/* Summary */}
      {rows.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2 text-[14px] font-medium">
          <Chip className="bg-green-50 text-green-700">{t('attendance.present', { count: count('PRESENT') })}</Chip>
          <Chip className="bg-amber-50 text-amber-700">{t('attendance.half', { count: count('HALF_DAY') })}</Chip>
          <Chip className="bg-red-50 text-red-700">{t('attendance.absent', { count: count('ABSENT') })}</Chip>
          {notMarked > 0 && <Chip className="bg-stone-100 text-stone-600">{t('attendance.notMarked', { count: notMarked })}</Chip>}
        </div>
      )}

      {isError && <p className="mt-6 text-red-700">{t('attendance.loadError')} {error.message}</p>}
      {isLoading && <p className="mt-6 text-stone-500">{t('common.loading')}</p>}

      {data && rows.length === 0 && (
        <div className="card mt-6 px-6 py-12 text-center">
          <p className="text-[17px] font-semibold">{t('attendance.noStaff')}</p>
          <p className="mt-1 text-stone-500">{t('attendance.noStaffHint')}</p>
          <Button className="mt-4" onClick={() => setAdding(true)}>
            <Plus size={16} /> {t('attendance.addStaff')}
          </Button>
        </div>
      )}

      <motion.ul key={date} variants={stagger} initial="hidden" animate="show" className="mt-4 space-y-3">
        {rows.map((r) => (
          <motion.li key={r.employee.id} variants={riseIn}>
            <WorkerRow row={r} date={date} isToday={isToday} />
          </motion.li>
        ))}
      </motion.ul>

      <EmployeeModal open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function Chip({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={cn('num rounded-full px-3 py-1', className)}>{children}</span>;
}

function WorkerRow({ row, date, isToday }: { row: DayAttendanceRow; date: string; isToday: boolean }) {
  const mark = useMarkAttendance();
  const { t } = useTranslation();
  const [error, setError] = useState<string>();
  const { employee: e, attendance: a } = row;
  const status = a?.status ?? null;

  async function save(patch: { status?: AttendanceStatus; checkIn?: string | null; checkOut?: string | null }) {
    setError(undefined);
    try {
      await mark.mutateAsync({ employeeId: e.id, date, status: patch.status ?? status ?? 'PRESENT', ...patch });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.couldNotSave'));
    }
  }

  const full = a?.hours != null && a.hours >= e.dailyHours;

  return (
    <div className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to={`/staff/${e.id}`} className="min-w-0 hover:underline">
          <div className="truncate text-[17px] font-semibold">{e.name}</div>
          <div className="text-[13px] text-stone-500">
            {e.jobTitle ?? t('common.staff')}
            {row.isWeeklyOff && <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-[12px] font-medium text-brand-700">{t('attendance.weeklyOff')}</span>}
          </div>
        </Link>

        {/* Present / Half day / Absent: the pill slides to the choice */}
        <div role="radiogroup" aria-label={t('attendance.of', { name: e.name })} className="flex w-full rounded-[18px] bg-stone-100 p-[3px] sm:w-auto sm:rounded-full">
          {ATTENDANCE_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={status === s}
              disabled={mark.isPending}
              onClick={() => save({ status: s, ...(s === 'ABSENT' ? {} : {}) })}
              className={cn(
                'relative min-h-9 flex-1 rounded-[15px] px-2 py-1.5 text-[14px] font-medium leading-tight focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/35 sm:flex-none sm:rounded-full sm:px-4',
                status === s ? STATUS_TONE[s] : 'text-stone-600 hover:text-stone-900',
              )}
            >
              {status === s && <motion.span layoutId={`att-${e.id}`} transition={SPRING} className="absolute inset-0 rounded-[15px] bg-pill sm:rounded-full shadow-[0_1px_3px_rgb(0_0_0/0.12)]" />}
              <span className="relative">{t(`labels.attendance.${s}`)}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Times and hours (not for absent) */}
      <AnimatePresence initial={false}>
        {status && status !== 'ABSENT' && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3 text-[14px]">
              <TimeBox label={t('attendance.in')} value={a?.checkIn ?? null} onChange={(v) => save({ checkIn: v })} />
              <TimeBox label={t('attendance.out')} value={a?.checkOut ?? null} onChange={(v) => save({ checkOut: v })} />
              {isToday && !a?.checkIn && (
                <Button variant="secondary" className="h-8" onClick={() => save({ checkIn: nowHHMM() })}>
                  <LogIn size={15} /> {t('attendance.checkInNow')}
                </Button>
              )}
              {isToday && a?.checkIn && !a.checkOut && (
                <Button variant="secondary" className="h-8" onClick={() => save({ checkOut: nowHHMM() })}>
                  <LogOut size={15} /> {t('attendance.checkOutNow')}
                </Button>
              )}
              {a?.hours != null && (
                <span className={cn('num ml-auto flex items-center gap-1.5 rounded-full px-3 py-1 font-medium', full ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700')}>
                  <Clock size={14} /> {full ? t('attendance.full', { hours: a.hours }) : t('attendance.shortOf', { hours: a.hours, need: e.dailyHours })}
                </span>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {error && (
        <div className="mt-3">
          <ErrorBanner message={error} />
        </div>
      )}
    </div>
  );
}

function TimeBox({ label, value, onChange }: { label: string; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <label className="flex items-center gap-1.5 text-stone-600">
      {label}
      <input
        type="time"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        className="num h-8 rounded-[8px] border-0 bg-stone-100 px-2 text-[14px] text-stone-900 focus:bg-surface focus:outline-none focus:ring-4 focus:ring-brand-600/25"
      />
    </label>
  );
}
