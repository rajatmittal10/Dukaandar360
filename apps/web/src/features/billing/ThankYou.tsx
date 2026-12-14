import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { formatINR } from '@ims/shared';
import { EASE_OUT, SPRING, SuccessCheck } from '@/components/motion';

/**
 * Shown right after a bill is saved: the tick draws itself, then the thank-you
 * message rises in. Closes on its own after a few seconds, or on any tap/key.
 */
export function ThankYou({
  open,
  onClose,
  customerName,
  invoiceNumber,
  total,
}: {
  open: boolean;
  onClose: () => void;
  customerName: string | null;
  invoiceNumber: string;
  total: number;
}) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(onClose, 3200);
    const onKey = () => onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const firstName = customerName?.trim().split(/\s+/)[0];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center p-6 print:hidden"
          style={{ background: 'var(--scrim)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
          onClick={onClose}
        >
          <motion.div
            className="relative w-full max-w-sm overflow-hidden rounded-[28px] bg-surface px-8 pb-8 pt-10 text-center shadow-[var(--shadow-pop)]"
            initial={{ scale: 0.86, opacity: 0, y: 24 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={SPRING}
          >
            {/* A soft green ring that ripples out once behind the tick. */}
            <motion.span
              aria-hidden
              className="absolute left-1/2 top-10 h-[88px] w-[88px] -translate-x-1/2 rounded-full bg-green-700/20"
              initial={{ scale: 0.6, opacity: 0.8 }}
              animate={{ scale: 2.4, opacity: 0 }}
              transition={{ duration: 1.1, delay: 0.55, ease: 'easeOut' }}
            />
            <div className="relative flex justify-center">
              <SuccessCheck size={88} />
            </div>

            <motion.h2
              className="mt-5 text-[34px] font-bold tracking-[-0.03em]"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.65, duration: 0.45, ease: EASE_OUT }}
            >
              {firstName ? t('thanks.titleName', { name: firstName }) : t('thanks.title')}
            </motion.h2>
            <motion.p
              className="mt-1 text-[16px] text-stone-600"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8, duration: 0.45, ease: EASE_OUT }}
            >
              {t('thanks.visitAgain')}
            </motion.p>
            <motion.p
              className="num mt-5 rounded-[14px] bg-stone-100 px-4 py-2.5 text-[15px] font-medium"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.95, duration: 0.4 }}
            >
              {invoiceNumber} · {formatINR(total)}
            </motion.p>
            <p className="mt-4 text-[12px] text-stone-500">{t('thanks.tap')}</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
