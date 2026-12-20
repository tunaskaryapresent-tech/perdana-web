'use client';

export function PerdanaLogo({
  size = 'md',
  variant = 'maroon',
}: {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'maroon' | 'glass';
}) {
  const box =
    size === 'sm'
      ? 'w-10 h-10 rounded-xl'
      : size === 'lg'
        ? 'w-12 h-12 rounded-xl'
        : 'w-10 h-10 rounded-xl';
  const icon = size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';
  const surface =
    variant === 'glass'
      ? 'bg-white/15 border border-white/25 shadow-[0_4px_14px_rgba(0,0,0,0.2)] backdrop-blur-sm'
      : 'bg-gradient-to-br from-[#C81E24] via-[#9C1A1F] to-[#690D11] shadow-[0_4px_14px_rgba(129,19,23,0.3)]';

  return (
    <div className={`${box} ${surface} flex items-center justify-center shrink-0`}>
      <svg
        viewBox="0 0 256 256"
        className={`${icon} text-white drop-shadow-sm`}
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M240,136a8,8,0,0,1-8,8H64a40,40,0,0,1-36.79-24.21L16.58,95.21A8,8,0,0,1,24,84h24a8,8,0,0,1,6.4,3.2L68,105.33V104h38.79L81.47,48.55A8,8,0,0,1,88.74,37.33l16-1.33a8,8,0,0,1,7.39,4.39L144.47,104H200a32,32,0,0,1,32,32A8,8,0,0,1,240,136ZM216,208H72a8,8,0,0,0,0,16H216a8,8,0,0,0,0-16Z" />
      </svg>
    </div>
  );
}
