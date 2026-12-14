import i18n from './index';

/**
 * Translates a message that arrives as English text: form checks (from the shared
 * Zod rules) and server errors. Known messages are listed under "messages" in each
 * language file; anything else (e.g. a product name inside a message) shows as is.
 */
export function tMessage(msg: string | undefined): string | undefined {
  if (!msg) return msg;
  const map = i18n.t('messages', { returnObjects: true }) as unknown as Record<string, string>;
  return (map && typeof map === 'object' && map[msg]) || msg;
}

/** "Cash", "UPI", "Udhaar"… in the chosen language; unknown modes show as they are. */
export function paymentLabel(mode: string): string {
  return i18n.t(`labels.payment.${mode as 'CASH'}`, { defaultValue: mode });
}

/**
 * Standard expense categories ("Rent", "Salary"…) are saved in English so reports
 * group them the same way in every language; they are only SHOWN translated.
 * A shop's own categories are shown exactly as typed.
 */
export function expenseCategory(name: string): string {
  const map = i18n.t('finance.cats', { returnObjects: true }) as unknown as Record<string, string>;
  return (map && typeof map === 'object' && map[name]) || name;
}

/** The saved (English) name for a category the user picked or typed in their language. */
export function expenseCategoryKey(typed: string): string {
  const map = i18n.t('finance.cats', { returnObjects: true }) as unknown as Record<string, string>;
  const hit = map && typeof map === 'object' ? Object.entries(map).find(([, shown]) => shown === typed) : undefined;
  return hit ? hit[0] : typed;
}
