import { forwardRef, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn, inputClass } from './ui';

export interface ComboOption {
  key: string;
  label: string;
  meta?: ReactNode; // small grey text on the right (count, stock, price…)
  create?: boolean; // the "+ Create …" option
}

interface ComboboxProps {
  label?: string;
  hideLabel?: boolean;
  value: string; // the text in the input
  onInputChange: (text: string) => void;
  options: ComboOption[];
  onSelect: (option: ComboOption) => void;
  placeholder?: string;
  error?: string;
  emptyText?: string;
  createLabel?: (text: string) => string;
  loading?: boolean;
  autoFocus?: boolean;
  /** Called when the user leaves the box (Tab or click away), so typed text is never silently lost. */
  onCommit?: (text: string) => void;
}

/**
 * Search-as-you-type dropdown. Pick an existing item or create a new one.
 * Follows the WAI-ARIA combobox pattern: ↑/↓ move, Enter picks, Esc closes,
 * and screen readers announce the list. Used for categories, suppliers and products.
 */
export const Combobox = forwardRef<HTMLInputElement, ComboboxProps>(function Combobox(
  {
    label,
    hideLabel,
    value,
    onInputChange,
    options,
    onSelect,
    placeholder,
    error,
    emptyText,
    createLabel,
    loading,
    autoFocus,
    onCommit,
  },
  forwardedRef,
) {
  const { t } = useTranslation();
  const id = useId();
  const listId = `${id}-list`;
  const innerRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const setRefs = (el: HTMLInputElement | null) => {
    innerRef.current = el;
    if (typeof forwardedRef === 'function') forwardedRef(el);
    else if (forwardedRef) forwardedRef.current = el;
  };

  function choose(o: ComboOption) {
    onSelect(o);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActive((a) => Math.min(a + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault(); // never submit the surrounding form from here
      const o = options[active];
      if (open && o) choose(o);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation(); // close the list only, not a surrounding dialog
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      {label && (
        <label htmlFor={id} className={cn('mb-1 block text-[13px] font-medium text-stone-700', hideLabel && 'sr-only')}>
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={setRefs}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-invalid={!!error}
          aria-activedescendant={open && options[active] ? `${id}-${options[active].key}` : undefined}
          autoComplete="off"
          autoFocus={autoFocus}
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            onInputChange(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            onCommit?.(value);
          }}
          onKeyDown={onKeyDown}
          className={cn(inputClass(!!error), 'pr-9')}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={t('common.showOptions')}
          onMouseDown={(e) => {
            e.preventDefault();
            setOpen((o) => !o);
            innerRef.current?.focus();
          }}
          className="absolute inset-y-0 right-0 flex w-8 items-center justify-center text-stone-400 hover:text-stone-700"
        >
          <ChevronDown size={16} />
        </button>
      </div>

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1.5 max-h-64 w-full min-w-56 origin-top animate-[sheet-in_0.2s_cubic-bezier(0.22,1,0.36,1)] overflow-y-auto rounded-[14px] bg-surface p-1 shadow-[var(--shadow-pop)]"
        >
          {loading && <li className="px-3 py-2 text-[13px] text-stone-500">Searching…</li>}
          {!loading && options.length === 0 && <li className="px-3 py-2 text-[13px] text-stone-500">{emptyText ?? t('common.nothingFound')}</li>}
          {options.map((o, i) => (
            <li
              key={o.key}
              id={`${id}-${o.key}`}
              role="option"
              aria-selected={i === active}
              // mousedown runs before the input's blur closes the list
              onMouseDown={(e) => {
                e.preventDefault();
                choose(o);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                'flex cursor-pointer items-center justify-between gap-3 rounded-[10px] px-3 py-2 text-[15px]',
                i === active && 'bg-stone-100',
                o.create && 'border-t border-stone-100 text-brand-800',
              )}
            >
              {o.create ? (
                <span className="flex items-center gap-1.5">
                  <Plus size={14} /> {createLabel ? createLabel(o.label) : t('common.create', { text: o.label })}
                </span>
              ) : (
                <>
                  <span className="truncate">{o.label}</span>
                  {o.meta && <span className="num shrink-0 text-[12px] text-stone-400">{o.meta}</span>}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-1 text-[12px] text-red-600">{error}</p>}
    </div>
  );
});

/** Builds the option list: items matching the text, plus "Create" when the text is new. */
export function buildOptions<T>(
  items: T[],
  text: string,
  toOption: (item: T) => ComboOption,
  { allowCreate = true, filter = true }: { allowCreate?: boolean; filter?: boolean } = {},
): ComboOption[] {
  const q = text.trim().toLowerCase();
  const all = items.map(toOption);
  const matches = filter && q ? all.filter((o) => o.label.toLowerCase().includes(q)) : all;
  const exact = all.some((o) => o.label.toLowerCase() === q);
  return allowCreate && q && !exact ? [...matches, { key: '__create', label: text.trim(), create: true }] : matches;
}
