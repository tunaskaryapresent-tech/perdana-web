'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { getVerificationUrl } from '@/lib/notifications';

interface Props {
  kodePengajuan: string;
  size?: number;
}

export default function QrCodeBox({ kodePengajuan, size = 64 }: Props) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let active = true;
    const origin =
      typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? window.location.origin
        : undefined;
    const url = getVerificationUrl(kodePengajuan, origin);

    QRCode.toString(url, {
      type: 'svg',
      margin: 1,
      width: size,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [kodePengajuan, size]);

  return (
    <div className="inline-flex flex-col items-center text-center select-none print-avoid-break">
      <div
        className="border border-slate-400 p-1 bg-white flex items-center justify-center"
        style={{ width: size + 8, height: size + 8 }}
        dangerouslySetInnerHTML={svgMarkup ? { __html: svgMarkup } : undefined}
      />
      <div className="font-spd text-[6.8pt] leading-tight text-slate-800 mt-1">
        <div className="font-bold">Verifikasi PERDANA</div>
        <div className="font-mono">{kodePengajuan}</div>
      </div>
    </div>
  );
}
