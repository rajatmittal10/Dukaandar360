import { Home, Package, ReceiptText, Settings, Users, Wallet, type LucideIcon } from 'lucide-react';
import type en from '@/i18n/locales/en';

/** A key in the "nav" part of the language files, e.g. "nav.home". */
export type NavKey = `nav.${keyof typeof en.nav}`;

// The whole app in 6 sections. Each section's related pages are tabs at its top,
// so the menu stays short and simple.

export interface SectionTab {
  to: string;
  label: NavKey;
  ownerOnly?: boolean;
}

export interface Section {
  id: string;
  label: NavKey;
  icon: LucideIcon;
  to: string; // where clicking the section goes
  match: string[]; // URL prefixes that belong to this section
  tabs?: SectionTab[];
  ownerOnly?: boolean;
}

export const SECTIONS: Section[] = [
  { id: 'home', label: 'nav.home', icon: Home, to: '/', match: [] },
  {
    id: 'billing',
    label: 'nav.billing',
    icon: ReceiptText,
    to: '/billing',
    match: ['/billing', '/sales'],
    tabs: [
      { to: '/billing', label: 'nav.newBill' },
      { to: '/sales', label: 'nav.allBills' },
    ],
  },
  {
    id: 'stock',
    label: 'nav.stock',
    icon: Package,
    to: '/inventory',
    match: ['/inventory', '/purchases', '/suppliers'],
    tabs: [
      { to: '/inventory', label: 'nav.items' },
      { to: '/purchases', label: 'nav.purchases' },
      { to: '/suppliers', label: 'nav.suppliers' },
    ],
  },
  {
    id: 'staff',
    label: 'nav.staff',
    icon: Users,
    to: '/staff',
    match: ['/staff'],
    ownerOnly: true,
    tabs: [
      { to: '/staff', label: 'nav.attendance' },
      { to: '/staff/salary', label: 'nav.salary' },
    ],
  },
  {
    id: 'money',
    label: 'nav.money',
    icon: Wallet,
    to: '/customers',
    match: ['/customers', '/finance'],
    tabs: [
      { to: '/customers', label: 'nav.udhaar' },
      { to: '/finance', label: 'nav.expensesProfit', ownerOnly: true },
    ],
  },
  { id: 'settings', label: 'nav.settings', icon: Settings, to: '/settings', match: ['/settings'] },
];

export function sectionFor(pathname: string): Section | undefined {
  if (pathname === '/') return SECTIONS[0];
  return SECTIONS.find((s) => s.match.some((m) => pathname === m || pathname.startsWith(`${m}/`)));
}

/** The tab that owns this URL: the longest matching prefix ("/staff/salary" beats "/staff"). */
export function activeTab(section: Section, pathname: string): SectionTab | undefined {
  return [...(section.tabs ?? [])]
    .sort((a, b) => b.to.length - a.to.length)
    .find((t) => pathname === t.to || pathname.startsWith(`${t.to}/`));
}
