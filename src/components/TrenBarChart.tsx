'use client';

import { useLayoutEffect, useRef, useState } from 'react';

export interface TrenBulan {
  label: string;
  usulan: number;
  disetujui: number;
}

export type TrenMode = 'usulan' | 'disetujui' | 'perbandingan';

interface Props {
  items: TrenBulan[];
  mode?: TrenMode;
  ariaLabel: string;
  /** Tinggi minimum; grafik mengisi sisa tinggi kartu bila tersedia. */
  className?: string;
  /** Bulan yang sedang disorot, atau null saat kursor meninggalkan grafik. */
  onActiveChange?: (index: number | null) => void;
}

const WARNA = {
  usulan: { aktif: '#811317', redup: '#E3B4B8' },
  disetujui: { aktif: '#059669', redup: '#A7DCC7' },
} as const;

const PAD = { top: 28, right: 4, bottom: 28, left: 28 };

/**
 * Grafik batang 6 bulan. Digambar sesuai ukuran kartu yang sebenarnya (bukan diperkecil lewat viewBox)
 * supaya teks tetap terbaca di layar HP dan tidak ada ruang kosong di layar lebar.
 */
export default function TrenBarChart({
  items,
  mode = 'perbandingan',
  ariaLabel,
  className = '',
  onActiveChange,
}: Props) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hovered, setHovered] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      // Halaman yang sedang disembunyikan berukuran 0; pertahankan ukuran terakhir.
      if (width > 0 && height > 0) setSize({ w: Math.round(width), h: Math.round(height) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function setActive(index: number | null) {
    setHovered(index);
    onActiveChange?.(index);
  }

  const series = mode === 'perbandingan' ? (['usulan', 'disetujui'] as const) : ([mode] as const);
  const rawMax = Math.max(1, ...items.flatMap((i) => [i.usulan, i.disetujui]));
  const step = rawMax <= 4 ? 1 : Math.ceil(rawMax / 4);
  const maxVal = step * 4;

  const baseY = size.h - PAD.bottom;
  const plotH = Math.max(0, baseY - PAD.top);
  const slotW = Math.max(0, size.w - PAD.left - PAD.right) / Math.max(1, items.length);
  const barW = Math.min(series.length === 2 ? 22 : 40, slotW * (series.length === 2 ? 0.3 : 0.5));
  const activeIdx = hovered ?? items.length - 1;

  return (
    <div ref={boxRef} className={`relative w-full ${className}`}>
      {size.w > 0 && (
        <svg
          width={size.w}
          height={size.h}
          className="absolute inset-0 select-none"
          role="img"
          aria-label={`${ariaLabel}. ${items
            .map((i) => `${i.label}: ${i.usulan} usulan, ${i.disetujui} disetujui`)
            .join('; ')}`}
          onMouseLeave={() => setActive(null)}
        >
          {[0, 1, 2, 3, 4].map((n) => {
            const y = baseY - (n / 4) * plotH;
            return (
              <g key={n}>
                <line
                  x1={PAD.left}
                  x2={size.w - PAD.right}
                  y1={y}
                  y2={y}
                  stroke={n === 0 ? '#cbd5e1' : '#eef2f6'}
                  strokeWidth="1"
                />
                <text
                  x={PAD.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 text-[11px] tabular-nums"
                >
                  {n * step}
                </text>
              </g>
            );
          })}

          {items.map((item, idx) => {
            const slotX = PAD.left + idx * slotW;
            const centerX = slotX + slotW / 2;
            const isActive = idx === activeIdx;
            const groupW = barW * series.length + 2 * (series.length - 1);
            return (
              <g key={item.label} onMouseEnter={() => setActive(idx)} onClick={() => setActive(idx)}>
                <rect x={slotX} y={0} width={slotW} height={size.h} fill="transparent" />
                {series.map((key, sIdx) => {
                  const val = item[key];
                  const h = val > 0 ? Math.max(4, (val / maxVal) * plotH) : 0;
                  const x = centerX - groupW / 2 + sIdx * (barW + 2);
                  const y = baseY - h;
                  const r = Math.min(4, h, barW / 2);
                  return (
                    <g key={key}>
                      {h > 0 && (
                        <path
                          d={`M${x} ${baseY}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + barW - r}Q${x + barW} ${y} ${x + barW} ${y + r}V${baseY}Z`}
                          fill={
                            isActive || mode === 'perbandingan' ? WARNA[key].aktif : WARNA[key].redup
                          }
                        />
                      )}
                      {(val > 0 || isActive) && (
                        <text
                          x={x + barW / 2}
                          y={y - 7}
                          textAnchor="middle"
                          className={`text-xs tabular-nums ${
                            isActive ? 'fill-slate-900 font-bold' : 'fill-slate-500 font-medium'
                          }`}
                        >
                          {val}
                        </text>
                      )}
                    </g>
                  );
                })}
                <text
                  x={centerX}
                  y={size.h - 8}
                  textAnchor="middle"
                  className={`text-xs ${isActive ? 'fill-slate-900 font-bold' : 'fill-slate-500 font-medium'}`}
                >
                  {item.label.split(' ')[0]}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
