import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LayoutGroup, motion } from 'motion/react';
import { LogOut, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LanguageSwitch } from './LanguageSwitch';
import { useAuth } from '@/features/auth/authStore';
import { api } from '@/lib/api';
import { EASE_OUT, SPRING } from './motion';
import { ThemeToggle } from './ThemeToggle';
import { SECTIONS, activeTab, sectionFor } from './nav';
import { cn } from './ui';

export function AppLayout() {
  const { user, shop, clear } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isOwner = user?.role === 'OWNER';
  const { t } = useTranslation();

  const sections = SECTIONS.filter((s) => !s.ownerOnly || isOwner);
  const current = sectionFor(pathname);
  const tabs = (current?.tabs ?? []).filter((t) => !t.ownerOnly || isOwner);
  const tab = current ? activeTab(current, pathname) : undefined;

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    clear();
    navigate('/login', { replace: true });
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_1fr] print:block">
      {/* ── Desktop: frosted-glass sidebar with 6 big sections ── */}
      <aside className="glass sticky top-0 hidden h-screen flex-col border-r border-stone-200/70 lg:flex print:hidden">
        <div className="px-5 pb-6 pt-6">
          <div className="text-[13px] font-semibold text-brand-800">{t('app.name')}</div>
          <div className="mt-0.5 truncate text-[17px] font-semibold tracking-[-0.02em]" title={shop?.name}>
            {shop?.name}
          </div>
        </div>
        <LayoutGroup id="sidebar">
          <nav aria-label={t('common.mainMenu')} className="flex-1 space-y-1 px-3">
            {sections.map((s) => {
              const active = current?.id === s.id;
              const Icon = s.icon;
              return (
                <Link
                  key={s.id}
                  to={s.to}
                  aria-current={active ? 'page' : undefined}
                  className="relative flex h-11 items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/35"
                >
                  {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-[12px] bg-brand-50" transition={SPRING} />}
                  <Icon size={19} strokeWidth={1.9} className={cn('relative', active ? 'text-brand-700' : 'text-stone-500')} />
                  <span className={cn('relative', active ? 'text-brand-700' : 'text-stone-800')}>{t(s.label)}</span>
                </Link>
              );
            })}
          </nav>
        </LayoutGroup>
        <div className="mx-3 mb-3 rounded-[14px] bg-stone-100/70 p-3">
          <div className="truncate text-[14px] font-medium">{user?.name}</div>
          <div className="truncate text-[12px] text-stone-500">{isOwner ? t('common.owner') : t('common.staff')}</div>
          <button
            onClick={logout}
            className="mt-2 flex h-8 w-full items-center gap-2 rounded-[8px] px-1 text-[13px] font-medium text-stone-600 transition-colors hover:text-red-700"
          >
            <LogOut size={15} /> {t('common.logout')}
          </button>
        </div>
      </aside>

      {/* ── Phone: glass top bar (shop name, theme, settings) ── */}
      <header className="glass sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-stone-200/70 px-4 py-2.5 lg:hidden print:hidden">
        <span className="min-w-0 truncate text-[16px] font-semibold">{shop?.name}</span>
        <div className="flex shrink-0 items-center gap-2">
          <LanguageSwitch />
          <ThemeToggle id="theme-mobile" />
          <Link to="/settings" aria-label={t('nav.settings')} className="flex h-9 w-9 items-center justify-center rounded-full bg-stone-100">
            <Settings size={17} />
          </Link>
        </div>
      </header>

      <main className="min-w-0 px-4 pb-28 pt-4 sm:px-8 lg:pb-16 lg:pt-5 print:p-0">
        {/* Desktop corner: theme switch */}
        <div className="mb-3 hidden items-center justify-end gap-2 lg:flex print:hidden">
          <LanguageSwitch />
          <ThemeToggle id="theme-desktop" />
        </div>

        {/* Tabs of the current section (e.g. Stock: Items · Purchases · Suppliers) */}
        {tabs.length > 1 && (
          <LayoutGroup id="tabs">
            <nav aria-label={t('common.sectionPages', { section: current ? t(current.label) : '' })} className="mx-auto mb-5 max-w-6xl print:hidden">
              <div className="inline-flex max-w-full overflow-x-auto rounded-full bg-stone-100 p-[3px]">
                {tabs.map((tb) => {
                  const on = tab?.to === tb.to;
                  return (
                    <NavLink
                      key={tb.to}
                      to={tb.to}
                      end
                      className={cn(
                        'relative whitespace-nowrap rounded-full px-4 py-1.5 text-[14px] font-medium focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/35',
                        on ? 'text-stone-900' : 'text-stone-600 hover:text-stone-900',
                      )}
                    >
                      {on && <motion.span layoutId="tab-pill" transition={SPRING} className="absolute inset-0 rounded-full bg-pill shadow-[0_1px_3px_rgb(0_0_0/0.12)]" />}
                      <span className="relative">{t(tb.label)}</span>
                    </NavLink>
                  );
                })}
              </div>
            </nav>
          </LayoutGroup>
        )}

        {/* Each page rises gently into place when you open it. */}
        <motion.div key={pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, ease: EASE_OUT }}>
          <Outlet />
        </motion.div>
      </main>

      {/* ── Phone: bottom tab bar, like iPhone apps ── */}
      <LayoutGroup id="bottombar">
        <nav
          aria-label={t('common.mainMenu')}
          className="glass fixed inset-x-0 bottom-0 z-30 flex border-t border-stone-200/70 px-2 pb-[max(env(safe-area-inset-bottom),6px)] pt-1.5 lg:hidden print:hidden"
        >
          {sections
            .filter((s) => s.id !== 'settings')
            .map((s) => {
              const active = current?.id === s.id;
              const Icon = s.icon;
              return (
                <Link
                  key={s.id}
                  to={s.to}
                  aria-current={active ? 'page' : undefined}
                  className="relative flex flex-1 flex-col items-center gap-0.5 rounded-[12px] py-1.5 text-[11px] font-medium"
                >
                  {active && <motion.span layoutId="bottom-pill" className="absolute inset-x-2 inset-y-0 rounded-[12px] bg-brand-50" transition={SPRING} />}
                  <Icon size={21} strokeWidth={1.9} className={cn('relative', active ? 'text-brand-700' : 'text-stone-500')} />
                  <span className={cn('relative', active ? 'text-brand-700' : 'text-stone-600')}>{t(s.label)}</span>
                </Link>
              );
            })}
        </nav>
      </LayoutGroup>
    </div>
  );
}
