import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** A QR code for a URL, drawn black on white (scanners need the contrast in both themes). */
export function QrCode({ url, size = 132, label }: { url: string; size?: number; label: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(url, { margin: 1, width: size * 2, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#FFFFFF' } })
      .then((d) => live && setSrc(d))
      .catch(() => live && setSrc(null));
    return () => {
      live = false;
    };
  }, [url, size]);
  return (
    <span className="mc-qr__img" style={{ width: size + 18, height: size + 18 }}>
      {src ? <img src={src} width={size} height={size} alt={label} /> : <span style={{ display: 'inline-block', width: size, height: size }} />}
    </span>
  );
}
