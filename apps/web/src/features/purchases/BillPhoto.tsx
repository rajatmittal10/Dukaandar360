import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, FileText, ImagePlus, Maximize2, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';
import { Button, ErrorBanner } from '@/components/ui';
import { SPRING } from '@/components/motion';
import { api, fetchFileUrl, uploadFile } from '@/lib/api';

const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';
const MAX_BYTES = 10 * 1024 * 1024;

/** Checks size before uploading, so the user gets an instant, clear message. */
export function checkPhoto(file: File): string | null {
  if (!ACCEPT.split(',').includes(file.type)) return i18n.t('photo.wrongType');
  if (file.size > MAX_BYTES) return i18n.t('photo.tooBig');
  return null;
}

/**
 * "Attach bill photo" for a NEW purchase: the file is kept here and uploaded
 * right after the purchase is saved. On a phone, the camera opens directly.
 */
export function BillPhotoPicker({ file, onChange }: { file: File | null; onChange: (f: File | null) => void }) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!file || file.type === 'application/pdf') return setPreview(undefined);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url); // free the memory when the photo changes
  }, [file]);

  function pick(f: File | undefined) {
    if (!f) return;
    const problem = checkPhoto(f);
    setError(problem ?? undefined);
    if (!problem) onChange(f);
  }

  return (
    <div>
      <input ref={input} type="file" accept={ACCEPT} capture="environment" className="hidden" onChange={(e) => pick(e.target.files?.[0] ?? undefined)} />
      {!file ? (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex w-full items-center gap-3 rounded-[16px] border-2 border-dashed border-stone-300 px-4 py-3.5 text-left transition-colors hover:border-brand-600 hover:bg-brand-50"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-brand-50 text-brand-700">
            <Camera size={20} />
          </span>
          <span>
            <span className="block font-medium">{t('photo.attachTitle')}</span>
            <span className="block text-[13px] text-stone-500">{t('photo.attachHint')}</span>
          </span>
        </button>
      ) : (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 rounded-[16px] bg-stone-100 p-2.5">
          {preview ? (
            <img src={preview} alt={t('photo.toAttach')} className="h-14 w-14 rounded-[10px] object-cover" />
          ) : (
            <span className="flex h-14 w-14 items-center justify-center rounded-[10px] bg-surface text-stone-500">
              <FileText size={22} />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{file.name}</span>
            <span className="block text-[13px] text-stone-500">{file.size < 1024 * 1024 ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${(file.size / 1024 / 1024).toFixed(1)} MB`} · {t('photo.willSave')}</span>
          </span>
          <Button type="button" variant="ghost" className="h-8" onClick={() => input.current?.click()}>
            {t('photo.change')}
          </Button>
          <button type="button" aria-label={t('photo.removeLabel')} onClick={() => onChange(null)} className="rounded-full p-1.5 text-stone-500 hover:bg-stone-200 hover:text-red-700">
            <X size={16} />
          </button>
        </motion.div>
      )}
      {error && (
        <div className="mt-2">
          <ErrorBanner message={error} />
        </div>
      )}
    </div>
  );
}

/** The bill photo of a SAVED purchase: view (full screen), replace, remove, or attach one later. */
export function BillPhotoCard({ purchaseId, hasPhoto }: { purchaseId: string; hasPhoto: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ url: string; type: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    if (!hasPhoto) return setFile(null);
    let url: string | undefined;
    let alive = true;
    fetchFileUrl(`/purchases/${purchaseId}/photo`)
      .then((f) => {
        url = f.url;
        if (alive) setFile(f);
        else URL.revokeObjectURL(f.url);
      })
      .catch(() => alive && setError(i18n.t('photo.loadError')));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [purchaseId, hasPhoto]);

  const refresh = () => qc.invalidateQueries({ queryKey: ['purchases'] });

  async function upload(f: File | undefined) {
    if (!f) return;
    const problem = checkPhoto(f);
    if (problem) return setError(problem);
    setBusy(true);
    setError(undefined);
    try {
      await uploadFile(`/purchases/${purchaseId}/photo`, 'photo', f);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('photo.uploadFailed'));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  async function remove() {
    if (!confirm(t('photo.removeConfirm'))) return;
    await api(`/purchases/${purchaseId}/photo`, { method: 'DELETE' });
    await refresh();
  }

  const isPdf = file?.type === 'application/pdf';

  return (
    <section className="card p-5">
      <input ref={input} type="file" accept={ACCEPT} capture="environment" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[17px] font-semibold">{t('photo.title')}</h2>
        <div className="flex gap-1">
          {hasPhoto && (
            <Button variant="danger" className="h-8" onClick={remove}>
              <Trash2 size={15} /> {t('photo.remove')}
            </Button>
          )}
          <Button variant="ghost" className="h-8" loading={busy} onClick={() => input.current?.click()}>
            <ImagePlus size={15} /> {hasPhoto ? t('photo.replace') : t('photo.attach')}
          </Button>
        </div>
      </div>
      {error && (
        <div className="mt-3">
          <ErrorBanner message={error} />
        </div>
      )}
      {!hasPhoto && !error && <p className="mt-2 text-stone-500">{t('photo.none')}</p>}
      {hasPhoto && file && (
        <div className="mt-3">
          {isPdf ? (
            <a href={file.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-[12px] bg-stone-100 px-4 py-3 font-medium text-brand-700">
              <FileText size={18} /> {t('photo.openPdf')}
            </a>
          ) : (
            <button type="button" onClick={() => setZoom(true)} className="group relative block overflow-hidden rounded-[14px]">
              <img src={file.url} alt={t('photo.alt')} className="max-h-72 w-auto rounded-[14px] object-contain transition-transform duration-300 group-hover:scale-[1.02]" />
              <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[12px] font-medium text-white">
                <Maximize2 size={12} /> {t('photo.viewFull')}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Full-screen view */}
      <AnimatePresence>
        {zoom && file && !isPdf && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: 'rgb(0 0 0 / 0.85)' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoom(false)}
          >
            <motion.img src={file.url} alt={t('photo.altFull')} className="max-h-full max-w-full rounded-[12px]" initial={{ scale: 0.92 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} transition={SPRING} />
            <button type="button" aria-label={t('common.close')} className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white" onClick={() => setZoom(false)}>
              <X size={20} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
