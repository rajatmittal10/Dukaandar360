import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { dateLocale } from '@/i18n';
import { motion } from 'motion/react';
import { ChevronRight, PackagePlus, ReceiptText, UserCheck, Wallet } from 'lucide-react';
import { formatINR, formatQty } from '@ims/shared';
import { useAuth } from '@/features/auth/authStore';
import { useInventorySummary, useProducts } from '@/features/inventory/api';
import { useCustomers, useSalesSummary } from '@/features/sales/api';
import { cn } from '@/components/ui';
import { AnimatedNumber, riseIn, stagger } from '@/components/motion';

function greetingKey() {
  const h = new Date().getHours();
  return h < 12 ? 'home.morning' : h < 17 ? 'home.afternoon' : 'home.evening';
}

export function DashboardPage() {
  const { t } = useTranslation();
  const user = useAuth((s) => s.user);
  const isOwner = user?.role === 'OWNER';
  const inv = useInventorySummary().data;
  const sales = useSalesSummary().data;
  const low = useProducts({ search: '', categoryId: '', lowStock: true, page: 1 }).data?.items.slice(0, 5) ?? [];
  const owing = useCustomers('', true).data?.slice(0, 4) ?? [];
  const today = new Date().toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' });

  // The everyday jobs, one tap away.
  const actions = [
    { to: '/billing', label: t('home.newBill'), hint: t('home.newBillHint'), icon: ReceiptText, primary: true },
    { to: '/purchases/new', label: t('home.addPurchase'), hint: t('home.addPurchaseHint'), icon: PackagePlus },
    ...(isOwner ? [{ to: '/staff', label: t('home.attendance'), hint: t('home.attendanceHint'), icon: UserCheck }] : []),
    { to: '/customers', label: t('home.udhaar'), hint: t('home.udhaarHint'), icon: Wallet },
  ];

  const stats: { label: string; value: number | null; money?: boolean; tone?: 'green' | 'amber'; to: string }[] = [
    { label: t('home.todaySales'), value: sales?.todaySales ?? null, money: true, to: '/sales' },
    isOwner
      ? { label: t('home.todayProfit'), value: sales?.todayProfit ?? null, money: true, tone: sales && sales.todayProfit > 0 ? 'green' : undefined, to: '/finance' }
      : { label: t('home.billsToday'), value: sales?.todayBills ?? null, to: '/sales' },
    { label: t('home.udhaarToCollect'), value: sales?.customerDues ?? null, money: true, tone: sales && sales.customerDues > 0 ? 'amber' : undefined, to: '/customers' },
    { label: t('home.itemsLow'), value: inv?.lowStockCount ?? null, tone: inv && inv.lowStockCount > 0 ? 'amber' : undefined, to: '/inventory?lowStock=true' },
  ];

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="mx-auto max-w-6xl">
      <motion.div variants={riseIn}>
        <p className="text-[14px] font-medium text-stone-500">{today}</p>
        <h1 className="mt-1 text-[30px] font-bold leading-tight tracking-[-0.028em] sm:text-[34px]">
          {t(greetingKey(), { name: user?.name.split(' ')[0] ?? '' })}
        </h1>
      </motion.div>

      {/* Big buttons */}
      <motion.div variants={stagger} className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {actions.map((a) => {
          const Icon = a.icon;
          return (
            <motion.div key={a.to} variants={riseIn}>
              <Link
                to={a.to}
                className={cn(
                  'card card-hover flex h-full flex-col gap-3 p-5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/35',
                  a.primary && 'bg-brand-800 text-white',
                )}
              >
                <span className={cn('flex h-11 w-11 items-center justify-center rounded-[13px]', a.primary ? 'bg-white/20' : 'bg-brand-50 text-brand-700')}>
                  <Icon size={22} strokeWidth={2} />
                </span>
                <span>
                  <span className="block text-[17px] font-semibold tracking-[-0.01em]">{a.label}</span>
                  <span className={cn('block text-[13px]', a.primary ? 'text-white/80' : 'text-stone-500')}>{a.hint}</span>
                </span>
              </Link>
            </motion.div>
          );
        })}
      </motion.div>

      {/* Key numbers */}
      <motion.div variants={stagger} className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <motion.div key={s.label} variants={riseIn}>
            <Link to={s.to} className="card card-hover block h-full px-5 py-4 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/35">
              <div className="text-[13px] font-medium text-stone-500">{s.label}</div>
              <div className={cn('mt-1.5 text-[21px] font-semibold tracking-[-0.02em] sm:text-[24px]', s.tone === 'green' && 'text-green-700', s.tone === 'amber' && 'text-amber-700')}>
                {s.value === null ? '–' : <AnimatedNumber value={s.value} format={s.money ? formatINR : String} />}
              </div>
            </Link>
          </motion.div>
        ))}
      </motion.div>

      {/* Needs attention */}
      {(low.length > 0 || owing.length > 0) && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {low.length > 0 && (
            <motion.section variants={riseIn} className="card p-5">
              <h2 className="text-[17px] font-semibold">{t('home.runningLow')}</h2>
              <ul className="mt-2">
                {low.map((p) => (
                  <li key={p.id}>
                    <Link to={`/inventory/${p.id}`} className="-mx-2 flex items-center justify-between gap-3 rounded-[10px] px-2 py-2.5 transition-colors hover:bg-stone-100">
                      <span className="truncate">{p.name}</span>
                      <span className={cn('num shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold', p.currentStock <= 0 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700')}>
                        {formatQty(p.currentStock)} {t(`labels.units.${p.unit}`)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link to="/purchases/new" className="mt-2 inline-flex items-center gap-1 text-[14px] font-medium text-brand-700">
                {t('home.addAPurchase')} <ChevronRight size={15} />
              </Link>
            </motion.section>
          )}
          {owing.length > 0 && (
            <motion.section variants={riseIn} className="card p-5">
              <h2 className="text-[17px] font-semibold">{t('home.udhaarToCollect')}</h2>
              <ul className="mt-2">
                {owing.map((c) => (
                  <li key={c.id}>
                    <Link to={`/customers/${c.id}`} className="-mx-2 flex items-center justify-between gap-3 rounded-[10px] px-2 py-2.5 transition-colors hover:bg-stone-100">
                      <span className="truncate">{c.name}</span>
                      <span className="num shrink-0 font-semibold text-amber-700">{formatINR(c.balance)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </motion.section>
          )}
        </div>
      )}

      {inv && inv.totalProducts === 0 && (
        <motion.div variants={riseIn} className="card mt-4 p-5">
          <h2 className="text-[17px] font-semibold">{t('home.gettingStarted')}</h2>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-stone-700">
            <li>
              <Link to="/suppliers" className="text-brand-700 hover:underline">{t('home.step1')}</Link>
            </li>
            <li>
              <Link to="/purchases/new" className="text-brand-700 hover:underline">{t('home.step2')}</Link>
            </li>
            <li>
              <Link to="/billing" className="text-brand-700 hover:underline">{t('home.step3')}</Link>
            </li>
          </ol>
        </motion.div>
      )}
    </motion.div>
  );
}
