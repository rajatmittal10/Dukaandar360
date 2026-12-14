import { dateLocale } from '@/i18n';

// Dates follow the chosen language (month names), always with 0-9 digits.
/** "3 Dec 2026" */
export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
/** "3 Dec, 2:15 pm" */
export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Today as "2026-12-03" in the user's own timezone (for <input type="date">). */
export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const isMoneyText = (v: string) => /^\d{1,7}(\.\d{1,2})?$/.test(v.trim());
export const isSignedMoneyText = (v: string) => /^-?\d{1,7}(\.\d{1,2})?$/.test(v.trim());
export const isQtyText = (v: string) => /^\d{1,8}(\.\d{1,3})?$/.test(v.trim()) && Number(v) > 0;

/**
 * "+91 98765 43210", "098765-43210", "9876543210" -> "9876543210".
 * Returns "" when it is not a valid 10-digit Indian mobile number.
 */
export function normalizeMobile(text: string): string {
  let d = text.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : '';
}

/** Opens WhatsApp with a ready message (free: no WhatsApp Business API needed). */
export function whatsappLink(message: string, mobile?: string | null): string {
  const to = mobile ? `91${mobile}` : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(message)}`;
}

/** Standard UPI payment link. Any UPI app (GPay, PhonePe, Paytm, BHIM) understands it. */
export function upiLink(upiId: string, payeeName: string, amountPaise: number, note: string): string {
  const params = new URLSearchParams({
    pa: upiId,
    pn: payeeName,
    am: (amountPaise / 100).toFixed(2),
    cu: 'INR',
    tn: note,
  });
  return `upi://pay?${params.toString()}`;
}
