import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

// Uses the browser's native <dialog>: it traps keyboard focus, closes on Esc
// and is announced to screen readers, with no extra library. index.css makes it
// spring up like an iOS sheet over a blurred backdrop.
export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useTranslation();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()} // tap on the blurred backdrop
      className="m-auto w-[calc(100%-1.5rem)] max-w-xl overflow-visible rounded-[22px] bg-surface p-0 text-stone-900 shadow-[var(--shadow-pop)]"
    >
      {open && (
        <div>
          <div className="flex items-center justify-between px-6 pb-1 pt-5">
            <h2 className="text-[19px] font-semibold tracking-[-0.02em]">{title}</h2>
            <button
              aria-label={t('common.close')}
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-600 transition-colors hover:bg-stone-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/35"
            >
              <X size={16} strokeWidth={2.4} />
            </button>
          </div>
          <div className="max-h-[78vh] overflow-y-auto px-6 pb-6 pt-3">{children}</div>
        </div>
      )}
    </dialog>
  );
}
