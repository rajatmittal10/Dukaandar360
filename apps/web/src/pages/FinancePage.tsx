import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatINR, type DateRange } from '@ims/shared';
import { expenseCategory, paymentLabel, tMessage } from '@/i18n/helpers';
import { Button, PageHeader, cn } from '@/components/ui';
import { motion } from 'motion/react';
import { AnimatedNumber, SPRING } from '@/components/motion';
import { formatDate } from '@/lib/format';
import { useAuth } from '@/features/auth/authStore';
import { useDeleteExpense, useExpenses, useFinanceSummary } from '@/features/finance/api';
import { ExpenseModal } from '@/features/finance/ExpenseModal';
import { PRESETS, rangeFor, type Preset } from '@/features/finance/ranges';

const MODES = ['CASH', 'UPI', 'CARD', 'BANK'] as const;

export function FinancePage() {
  const { t } = useTranslation();
  const isOwner = useAuth((s) => s.user?.role === 'OWNER');
  const [preset, setPreset] = useState<Preset>('month');
  const [range, setRange] = useState<DateRange>(rangeFor('month'));
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);

  const summary = useFinanceSummary(range);
  const expenses = useExpenses(range, page);
  const del = useDeleteExpense();
  const s = summary.data;

  if (!isOwner) return <Navigate to="/" replace />; // staff never see profit

  function choose(p: Preset) {
    setPreset(p);
    setPage(1);
    if (p !== 'custom') setRange(rangeFor(p));
  }
  function setDate(k: keyof DateRange, v: string) {
    if (!v) return;
    setPreset('custom');
    setPage(1);
    setRange((r) => ({ ...r, [k]: v }));
  }

  async function onDelete(id: string, label: string) {
    if (!confirm(t('finance.deleteConfirm', { label }))) return;
    try {
      await del.mutateAsync(id);
    } catch (err) {
      alert(err instanceof Error ? tMessage(err.message) : t('finance.couldNotDelete'));
    }
  }

  const totalPages = expenses.data ? Math.max(1, Math.ceil(expenses.data.total / expenses.data.pageSize)) : 1;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={t('finance.title')}
        subtitle={t('finance.subtitle')}
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus size={16} /> {t('finance.addExpense')}
          </Button>
        }
      />

      {/* Period */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label={t('finance.period')} className="flex flex-wrap rounded-[10px] bg-stone-100 p-[3px]">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={preset === p}
              onClick={() => choose(p)}
              className={cn(
                'relative h-8 rounded-[8px] px-3 text-[13px] font-medium focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/35',
                preset === p ? 'text-stone-900' : 'text-stone-600 hover:text-stone-900',
              )}
            >
              {/* The white pill slides to the chosen period. */}
              {preset === p && (
                <motion.span layoutId="period-pill" transition={SPRING} className="absolute inset-0 rounded-[8px] bg-pill shadow-[0_1px_3px_rgb(0_0_0/0.12)]" />
              )}
              <span className="relative">{t(`finance.presets.${p}`)}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5 text-[13px] text-stone-600">
          <input
            type="date"
            aria-label={t('finance.fromDate')}
            value={range.from}
            max={range.to}
            onChange={(e) => setDate('from', e.target.value)}
            className="h-9 rounded-[10px] bg-stone-100 px-2 text-sm"
          />
          {t('finance.to')}
          <input
            type="date"
            aria-label={t('finance.toDate')}
            value={range.to}
            min={range.from}
            onChange={(e) => setDate('to', e.target.value)}
            className="h-9 rounded-[10px] bg-stone-100 px-2 text-sm"
          />
        </div>
      </div>

      {summary.isError && <p className="mt-4 text-red-700">{t('finance.loadError')} {tMessage(summary.error.message)}</p>}

      <div className={cn('transition-opacity', summary.isPlaceholderData && 'opacity-60')}>
        {/* Headline numbers */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label={t('finance.sales')} value={s?.sales.gross ?? null} hint={s ? t('finance.billsCount', { count: s.sales.bills }) : undefined} />
          <Tile label={t('finance.grossProfit')} value={s?.grossProfit ?? null} hint={t('finance.afterCost')} />
          <Tile label={t('finance.expenses')} value={s?.expenses.total ?? null} />
          <Tile
            label={t('finance.netProfit')}
            value={s?.netProfit ?? null}
            tone={s ? (s.netProfit >= 0 ? 'good' : 'bad') : undefined}
            hint={s && s.netProfit < 0 ? t('finance.loss') : undefined}
          />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {/* Profit & loss statement */}
          <section className="card">
            <h2 className="border-b border-stone-200 px-4 py-3 font-medium">{t('finance.pl')}</h2>
            {s && (
              <dl className="divide-y divide-stone-100 text-sm">
                <Line label={t('finance.plSales')} value={s.sales.gross} />
                <Line label={`− ${t('finance.plGst')}`} value={-s.sales.gst} muted />
                <Line label={t('finance.plNetSales')} value={s.sales.net} strong />
                <Line label={`− ${t('finance.plCost')}`} value={-s.costOfGoods} muted />
                <Line label={t('finance.grossProfit')} value={s.grossProfit} strong />
                <Line label={`− ${t('finance.expenses')}`} value={-s.expenses.total} muted />
                <Line label={t('finance.netProfit')} value={s.netProfit} strong tone={s.netProfit >= 0 ? 'good' : 'bad'} />
              </dl>
            )}
            {s && s.sales.discount > 0 && (
              <p className="border-t border-stone-100 px-4 py-2 text-[12px] text-stone-500">{t('finance.discounts', { amount: formatINR(s.sales.discount) })}</p>
            )}
          </section>

          {/* Money in / out */}
          <section className="card">
            <h2 className="border-b border-stone-200 px-4 py-3 font-medium">{t('finance.inOut')}</h2>
            {s && (
              <table className="w-full text-sm">
                <thead className="text-[12px] uppercase tracking-wide text-stone-500">
                  <tr className="border-b border-stone-100">
                    <th className="px-4 py-2 text-left font-medium">{t('finance.mode')}</th>
                    <th className="px-4 py-2 text-right font-medium">{t('finance.in')}</th>
                    <th className="px-4 py-2 text-right font-medium">{t('finance.out')}</th>
                    <th className="px-4 py-2 text-right font-medium">{t('finance.net')}</th>
                  </tr>
                </thead>
                <tbody>
                  {MODES.filter((m) => s.money.in[m] || s.money.out[m]).map((m) => {
                    const net = (s.money.in[m] ?? 0) - (s.money.out[m] ?? 0);
                    return (
                      <tr key={m} className="border-b border-stone-100">
                        <td className="px-4 py-2">{paymentLabel(m)}</td>
                        <td className="num px-4 py-2 text-right">{formatINR(s.money.in[m] ?? 0)}</td>
                        <td className="num px-4 py-2 text-right">{formatINR(s.money.out[m] ?? 0)}</td>
                        <td className={cn('num px-4 py-2 text-right font-medium', net < 0 && 'text-red-700')}>{formatINR(net)}</td>
                      </tr>
                    );
                  })}
                  {s.money.totalIn === 0 && s.money.totalOut === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-stone-500">
                        {t('finance.noMoney')}
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="font-medium">
                    <td className="px-4 py-2.5">{t('invoice.total')}</td>
                    <td className="num px-4 py-2.5 text-right">{formatINR(s.money.totalIn)}</td>
                    <td className="num px-4 py-2.5 text-right">{formatINR(s.money.totalOut)}</td>
                    <td className={cn('num px-4 py-2.5 text-right', s.money.totalIn - s.money.totalOut < 0 && 'text-red-700')}>
                      {formatINR(s.money.totalIn - s.money.totalOut)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}
            <p className="border-t border-stone-100 px-4 py-2 text-[12px] text-stone-500">
              {t('finance.inOutHint')}
            </p>
          </section>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {/* GST */}
          <section className="card">
            <h2 className="border-b border-stone-200 px-4 py-3 font-medium">{t('invoice.gst')}</h2>
            {s && (
              <dl className="divide-y divide-stone-100 text-sm">
                <Line label={t('finance.gstCollected')} value={s.gst.collected} />
                <Line label={`− ${t('finance.gstPaid')}`} value={-s.gst.paidOnPurchases} muted />
                <Line
                  label={s.gst.net >= 0 ? t('finance.gstToPay') : t('finance.gstCredit')}
                  value={Math.abs(s.gst.net)}
                  strong
                />
              </dl>
            )}
            <p className="border-t border-stone-100 px-4 py-2 text-[12px] text-stone-500">
              {t('finance.gstHint')}
            </p>
          </section>

          {/* Expenses by category */}
          <section className="card">
            <h2 className="border-b border-stone-200 px-4 py-3 font-medium">{t('finance.byCategory')}</h2>
            {s && s.expenses.byCategory.length === 0 && <p className="px-4 py-6 text-center text-stone-500">{t('finance.noExpenses')}</p>}
            {s && s.expenses.byCategory.length > 0 && (
              <dl className="divide-y divide-stone-100 text-sm">
                {s.expenses.byCategory.map((c) => (
                  <div key={c.category} className="flex justify-between gap-3 px-4 py-2">
                    <dt>{expenseCategory(c.category)}</dt>
                    <dd className="num">
                      {formatINR(c.amount)}
                      <span className="ml-2 text-[12px] text-stone-400">{Math.round((c.amount / s.expenses.total) * 100)}%</span>
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        </div>
      </div>

      {/* Expense list */}
      <section className="mt-4 overflow-hidden card">
        <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
          <h2 className="font-medium">{t('finance.expenses')}</h2>
          <Button variant="ghost" onClick={() => setAdding(true)}>
            <Plus size={16} /> {t('common.add')}
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-[12px] uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-2 font-medium">{t('common.date')}</th>
                <th className="px-4 py-2 font-medium">{t('stock.category')}</th>
                <th className="hidden px-4 py-2 font-medium sm:table-cell">{t('common.note')}</th>
                <th className="hidden px-4 py-2 font-medium md:table-cell">{t('purchase.paidBy')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('invoice.amount')}</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {expenses.data?.items.map((e) => (
                <tr key={e.id} className="border-b border-stone-100 last:border-0">
                  <td className="num whitespace-nowrap px-4 py-2.5 text-stone-600">{formatDate(e.date)}</td>
                  <td className="px-4 py-2.5">{expenseCategory(e.category)}</td>
                  <td className="hidden px-4 py-2.5 text-stone-600 sm:table-cell">{e.note ?? ''}</td>
                  <td className="hidden px-4 py-2.5 text-stone-600 md:table-cell">{paymentLabel(e.paymentMode)}</td>
                  <td className="num whitespace-nowrap px-4 py-2.5 text-right">{formatINR(e.amount)}</td>
                  <td className="px-2 text-right">
                    {!e.refType && (
                      <button
                        type="button"
                        aria-label={t('finance.deleteLabel', { label: `${expenseCategory(e.category)} ${formatINR(e.amount)}` })}
                        onClick={() => onDelete(e.id, `${expenseCategory(e.category)} ${formatINR(e.amount)}`)}
                        className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-red-700"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {expenses.data && expenses.data.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-stone-500">
                    {t('finance.noExpensesHint')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {expenses.data && expenses.data.total > expenses.data.pageSize && (
          <div className="flex items-center justify-between border-t border-stone-200 px-4 py-2.5 text-[13px] text-stone-600">
            <span className="num">
              {t('common.pageOf', { page, total: totalPages })}
            </span>
            <div className="flex gap-2">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                {t('common.previous')}
              </Button>
              <Button variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                {t('common.next')}
              </Button>
            </div>
          </div>
        )}
      </section>

      <ExpenseModal open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function Tile({ label, value, hint, tone }: { label: string; value: number | null; hint?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="card px-5 py-4">
      <div className="text-[13px] text-stone-500">{label}</div>
      <div className={cn('mt-1 text-[21px] font-semibold tracking-[-0.02em] sm:text-[26px]', tone === 'good' && 'text-green-700', tone === 'bad' && 'text-red-700')}>
        {value === null ? '–' : <AnimatedNumber value={value} format={formatINR} />}
      </div>
      {hint && <div className="text-[12px] text-stone-500">{hint}</div>}
    </div>
  );
}

function Line({ label, value, strong, muted, tone }: { label: string; value: number; strong?: boolean; muted?: boolean; tone?: 'good' | 'bad' }) {
  return (
    <div className={cn('flex justify-between gap-3 px-4 py-2', strong && 'bg-stone-50 font-medium')}>
      <dt className={cn(muted && 'text-stone-600')}>{label}</dt>
      <dd className={cn('num shrink-0 whitespace-nowrap', muted && 'text-stone-600', tone === 'good' && 'text-green-700', tone === 'bad' && 'text-red-700')}>
        {value < 0 ? `− ${formatINR(-value)}` : formatINR(value)}
      </dd>
    </div>
  );
}
