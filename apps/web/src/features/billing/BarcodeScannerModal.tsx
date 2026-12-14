import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/Modal';

/**
 * Reads barcodes with the phone or laptop camera, using the free, open-source
 * ZXing library (MIT licence). Works in any modern browser, on Windows too.
 * The browser asks for camera permission the first time; nothing leaves the device.
 */
export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={t('billing.scanTitle')}>
      <Scanner onDetected={onDetected} />
    </Modal>
  );
}

function Scanner({ onDetected }: { onDetected: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { t } = useTranslation();
  const [error, setError] = useState<string>();
  const doneRef = useRef(false);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser'); // loaded only when scanning
        if (cancelled || !videoRef.current) return;
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromVideoDevice(
          undefined, // default camera (back camera on phones)
          videoRef.current,
          (result) => {
            if (result && !doneRef.current) {
              doneRef.current = true; // one scan per open, no double-adds
              navigator.vibrate?.(60);
              onDetected(result.getText());
            }
          },
        );
        stop = () => controls.stop();
        if (cancelled) stop();
      } catch (e) {
        const name = e instanceof Error ? e.name : '';
        setError(
          name === 'NotAllowedError'
            ? t('billing.camDenied')
            : name === 'NotFoundError'
              ? t('billing.camNone')
              : t('billing.camFail'),
        );
      }
    })();

    return () => {
      cancelled = true;
      stop?.(); // always switch the camera off when the dialog closes
    };
  }, [onDetected, t]);

  return (
    <div>
      {error ? (
        <p className="rounded-[10px] bg-red-50 px-3 py-6 text-center text-[13px] text-red-700">{error}</p>
      ) : (
        <>
          <div className="relative overflow-hidden rounded-[10px] bg-stone-900">
            <video ref={videoRef} className="aspect-[4/3] w-full object-cover" muted playsInline />
            <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-red-500/80" />
          </div>
          <p className="mt-2 text-center text-[13px] text-stone-500">{t('billing.holdSteady')}</p>
        </>
      )}
    </div>
  );
}
