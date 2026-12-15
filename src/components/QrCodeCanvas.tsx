import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeCanvasProps {
  value: string;
  size?: number;
}

export function QrCodeCanvas({ value, size = 180 }: QrCodeCanvasProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size,
      margin: 2,
      color: {
        dark: '#090B10',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="bg-white/10 rounded-xl flex items-center justify-center text-xs text-slate-400"
      >
        Generating QR...
      </div>
    );
  }

  return (
    <div className="bg-white p-2.5 rounded-2xl inline-flex items-center justify-center">
      <img
        src={dataUrl}
        alt="UPI Payment QR Code"
        width={size}
        height={size}
        className="block rounded-lg"
      />
    </div>
  );
}
