import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { upiLink } from '@/lib/format';

/**
 * QR code the customer scans with any UPI app. The amount is filled in for them.
 * Generated in the browser with the free "qrcode" library: no payment gateway,
 * no fees, money goes straight to the shop's own UPI ID.
 */
export function UpiQr({
  upiId,
  payeeName,
  amount,
  note,
  size = 168,
}: {
  upiId: string;
  payeeName: string;
  amount: number; // paise
  note: string;
  size?: number;
}) {
  const { t } = useTranslation();
  const [src, setSrc] = useState<string>();
  const link = upiLink(upiId, payeeName, amount, note);

  useEffect(() => {
    let alive = true;
    // Loaded only when a QR is actually shown, keeping the main bundle small.
    void import('qrcode').then((QR) =>
      QR.toDataURL(link, { margin: 1, width: size * 2, errorCorrectionLevel: 'M' }).then((url) => {
        if (alive) setSrc(url);
      }),
    );
    return () => {
      alive = false;
    };
  }, [link, size]);

  return (
    <div className="flex flex-col items-center">
      {src ? (
        <img src={src} width={size} height={size} alt={t('settings.upiQrAlt', { name: payeeName })} className="rounded" />
      ) : (
        <div style={{ width: size, height: size }} className="animate-pulse rounded bg-stone-100" />
      )}
      <div className="mt-1 text-[11px] text-stone-500">{upiId}</div>
    </div>
  );
}
