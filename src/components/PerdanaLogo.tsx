'use client';

export function PerdanaLogo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dim = size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-14 h-14' : 'w-11 h-11';
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo/perdana-logo-maroon.svg"
      alt="Logo PERDANA KPU Kabupaten Sukabumi"
      className={`${dim} rounded-xl shadow-md shadow-red-950/25 shrink-0 object-contain`}
    />
  );
}
