'use client';

interface Props {
  label?: string;
  fullscreen?: boolean;
}

export default function PerdanaLoadingScreen({
  label = 'Memuat data PERDANA...',
  fullscreen = false,
}: Props) {
  return (
    <div
      className={`${
        fullscreen
          ? 'min-h-screen w-full bg-gradient-to-br from-slate-50 via-white to-rose-50/40'
          : 'h-full min-h-[380px] w-full'
      } flex flex-col items-center justify-center p-6 select-none fade-in`}
      role="status"
      aria-live="polite"
    >
      <div className="relative flex items-center justify-center w-28 h-28 mb-6">
        {/* Soft ambient glow */}
        <div
          aria-hidden="true"
          className="absolute inset-1 rounded-full bg-[#811317]/12 blur-xl animate-perdana-pulse-ring"
        />

        {/* Outer dashed orbit ring */}
        <svg
          aria-hidden="true"
          viewBox="0 0 112 112"
          className="absolute inset-0 w-full h-full animate-perdana-orbit-reverse"
        >
          <circle
            cx="56"
            cy="56"
            r="52"
            fill="none"
            stroke="#811317"
            strokeOpacity="0.16"
            strokeWidth="1.5"
            strokeDasharray="6 8"
          />
        </svg>

        {/* Inner active flight arc */}
        <svg
          aria-hidden="true"
          viewBox="0 0 112 112"
          className="absolute inset-0 w-full h-full animate-perdana-orbit"
        >
          <defs>
            <linearGradient id="perdanaArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#811317" stopOpacity="0" />
              <stop offset="65%" stopColor="#9C2226" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#D4A137" stopOpacity="1" />
            </linearGradient>
          </defs>
          <circle
            cx="56"
            cy="56"
            r="44"
            fill="none"
            stroke="url(#perdanaArcGrad)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="95 185"
          />
        </svg>

        {/* Center PERDANA emblem */}
        <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-[#9C2226] via-[#811317] to-[#4a0407] shadow-[0_10px_28px_rgba(129,19,23,0.32)] flex items-center justify-center ring-4 ring-white animate-perdana-plane-bob">
          <svg
            viewBox="0 0 256 256"
            className="w-8 h-8 text-white drop-shadow-sm"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M240,136a8,8,0,0,1-8,8H64a40,40,0,0,1-36.79-24.21L16.58,95.21A8,8,0,0,1,24,84h24a8,8,0,0,1,6.4,3.2L68,105.33V104h38.79L81.47,48.55A8,8,0,0,1,88.74,37.33l16-1.33a8,8,0,0,1,7.39,4.39L144.47,104H200a32,32,0,0,1,32,32A8,8,0,0,1,240,136ZM216,208H72a8,8,0,0,0,0,16H216a8,8,0,0,0,0-16Z" />
          </svg>
        </div>
      </div>

      {/* Brand title + sleek indeterminate progress bar */}
      <div className="flex flex-col items-center gap-2.5 w-full max-w-[210px]">
        <span className="text-xs font-extrabold tracking-[0.22em] text-[#811317]">PERDANA</span>

        <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#811317] via-[#b91c1c] to-[#d4a137] animate-perdana-progress" />
        </div>

        <p className="text-xs font-medium text-slate-500 text-center">{label}</p>
      </div>
    </div>
  );
}
