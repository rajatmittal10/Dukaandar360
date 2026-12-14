import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, ChevronDown, Loader2, ScanText, TriangleAlert, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatINR, type BillScanDTO } from '@ims/shared';
import { ErrorBanner, cn } from '@/components/ui';
import { uploadFile } from '@/lib/api';
import { checkPhoto } from './BillPhoto';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * "Read bill from photo": sends the bill photo to our own server, which reads it with
 * Tesseract (free, on this computer) and suggests the supplier, bill number, date and items.
 * Nothing is saved; the page fills the form and the user checks it.
 *
 * Uses the photo already attached; if there is none, asks for one (and attaches it too,
 * so it is saved with the purchase).
 */
export function ScanBillButton({
  photo,
  onPhoto,
  onResult,
}: {
  photo: File | null;
  onPhoto: (f: File) => void;
  onResult: (scan: BillScanDTO) => void;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function scan(file: File) {
    setError(undefined);
    if (file.type === 'application/pdf') return setError(t('scan.pdf'));
    if (!IMAGE_TYPES.includes(file.type)) return setError(t('scan.wrongType'));
    setBusy(true);
    try {
      onResult(await uploadFile<BillScanDTO>('/purchases/scan', 'photo', file));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('scan.failed'));
    } finally {
      setBusy(false);
    }
  }

  function picked(f: File | undefined) {
    if (!f) return;
    const problem = checkPhoto(f);
    if (problem) return setError(problem);
    onPhoto(f);
    void scan(f);
  }

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept={IMAGE_TYPES.join(',')}
        capture="environment"
        className="hidden"
        onChange={(e) => {
          picked(e.target.files?.[0] ?? undefined);
          e.target.value = ''; // the same photo can be picked again
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => (photo && photo.type !== 'application/pdf' ? void scan(photo) : input.current?.click())}
        className="flex w-full items-center gap-3 rounded-[16px] bg-brand-50 px-4 py-3 text-left transition-colors hover:bg-brand-100 disabled:cursor-wait disabled:opacity-80"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-surface text-brand-700">
          {busy ? <Loader2 size={20} className="animate-spin" /> : <ScanText size={20} />}
        </span>
        <span>
          <span className="block font-medium text-brand-900">{busy ? t('scan.reading') : t('scan.button')}</span>
          <span className="block text-[13px] text-stone-600">
            {busy ? t('scan.readingHint') : photo && photo.type !== 'application/pdf' ? t('scan.hintAttached') : t('scan.hint')}
          </span>
        </span>
      </button>
      {error && (
        <div className="mt-2">
          <ErrorBanner message={error} />
        </div>
      )}
    </div>
  );
}

/** What was read, shown above the items until closed: how many items, totals check, tips, raw text. */
export function ScanSummary({ scan, formTotal, onClose }: { scan: BillScanDTO; formTotal: number; onClose: () => void }) {
  const { t } = useTranslation();
  const [showText, setShowText] = useState(false);
  const count = scan.lines.length;
  const newCount = scan.lines.filter((l) => !l.product).length;
  const matches = scan.total !== null && Math.abs(scan.total - formTotal) <= 100;

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn('mt-4 rounded-[16px] border p-4', count ? 'border-brand-100 bg-brand-50' : 'border-amber-200 bg-amber-50')}
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        {count ? <ScanText size={20} className="mt-0.5 shrink-0 text-brand-700" /> : <TriangleAlert size={20} className="mt-0.5 shrink-0 text-amber-700" />}
        <div className="min-w-0 flex-1 space-y-1.5 text-sm">
          {count ? (
            <>
              <p className="font-medium">{t('scan.found', { count })}</p>
              <p className="text-stone-700">{t('scan.check')}</p>
              {newCount > 0 && <p className="text-stone-700">{t('scan.newItems', { count: newCount })}</p>}
            </>
          ) : (
            <p className="font-medium">{t('scan.none')}</p>
          )}

          {scan.total !== null && count > 0 && (
            <p className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', matches ? 'text-brand-800' : 'text-amber-800')}>
              <span>{t('scan.billTotal', { amount: formatINR(scan.total) })}</span>
              <span>{t('scan.formTotal', { amount: formatINR(formTotal) })}</span>
              <span className="inline-flex items-center gap-1 font-medium">
                {matches ? <CheckCircle2 size={15} /> : <TriangleAlert size={15} />}
                {matches ? t('scan.match') : t('scan.mismatch')}
              </span>
            </p>
          )}

          {(!count || scan.confidence < 70) && <p className="text-[13px] text-stone-600">{t('scan.tips')}</p>}

          {scan.text.trim() && (
            <div>
              <button type="button" onClick={() => setShowText((s) => !s)} className="inline-flex items-center gap-1 text-[13px] font-medium text-stone-700 hover:text-stone-900">
                <ChevronDown size={15} className={cn('transition-transform', showText && 'rotate-180')} />
                {showText ? t('scan.hideText') : t('scan.showText')}
              </button>
              {showText && (
                <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-[10px] bg-surface p-3 font-mono text-[12px] leading-relaxed text-stone-700">
                  {scan.text}
                </pre>
              )}
            </div>
          )}
        </div>
        <button type="button" aria-label={t('common.close')} onClick={onClose} className="rounded-full p-1 text-stone-500 hover:bg-stone-200 hover:text-stone-800">
          <X size={16} />
        </button>
      </div>
    </motion.section>
  );
}
