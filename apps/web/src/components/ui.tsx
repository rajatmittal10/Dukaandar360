import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { useTranslation } from 'react-i18next';
import { tMessage } from '@/i18n/helpers';

// Hand-made UI primitives in an Apple-inspired style: pill buttons that press in
// when tapped, filled inputs that light up blue when focused.

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
};

export function Button({ variant = 'primary', loading, className, children, disabled, ...rest }: ButtonProps) {
  const { t } = useTranslation();
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cn(
        'inline-flex h-9 select-none items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-medium',
        'transition-[background-color,transform,opacity] duration-200 active:scale-[0.97]',
        'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/35',
        'disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100',
        variant === 'primary' && 'bg-brand-800 text-white hover:bg-brand-900',
        variant === 'secondary' && 'bg-stone-100 text-stone-900 hover:bg-stone-200',
        variant === 'ghost' && 'text-brand-700 hover:bg-brand-50',
        variant === 'danger' && 'text-red-700 hover:bg-red-50',
        className,
      )}
    >
      {loading ? t('common.pleaseWait') : children}
    </button>
  );
}

/** Shared look for text inputs and selects: filled grey, white + blue glow on focus. */
export const inputClass = (error?: boolean) =>
  cn(
    'h-10 w-full rounded-[11px] border-0 bg-stone-100 px-3.5 text-[15px] text-stone-900 placeholder:text-stone-500',
    'transition-[background-color,box-shadow] duration-200',
    'focus:bg-surface focus:outline-none focus:ring-4',
    error ? 'ring-2 ring-red-500 focus:ring-red-500/30' : 'focus:ring-brand-600/25',
  );

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
};

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, error, id, className, ...rest },
  ref,
) {
  const inputId = id ?? rest.name;
  return (
    <div className={className}>
      <label htmlFor={inputId} className="mb-1.5 block text-[13px] font-medium text-stone-600">
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={!!error}
        aria-describedby={error ? `${inputId}-error` : undefined}
        {...rest}
        className={inputClass(!!error)}
      />
      {error && (
        <p id={`${inputId}-error`} className="mt-1.5 text-[13px] text-red-700">
          {tMessage(error)}
        </p>
      )}
    </div>
  );
});

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  error?: string;
  children: ReactNode;
};

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, error, id, className, children, ...rest },
  ref,
) {
  const selectId = id ?? rest.name;
  return (
    <div className={className}>
      <label htmlFor={selectId} className="mb-1.5 block text-[13px] font-medium text-stone-600">
        {label}
      </label>
      <select ref={ref} id={selectId} aria-invalid={!!error} {...rest} className={cn(inputClass(!!error), 'px-3')}>
        {children}
      </select>
      {error && <p className="mt-1.5 text-[13px] text-red-700">{tMessage(error)}</p>}
    </div>
  );
});

export function ErrorBanner({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="animate-[fade-in_0.25s_ease-out] rounded-[12px] bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700">
      {tMessage(message)}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.025em] sm:text-[32px]">{title}</h1>
        {subtitle && <div className="mt-1 text-[15px] text-stone-600">{subtitle}</div>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
