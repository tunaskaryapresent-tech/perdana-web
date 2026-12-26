/** Logo resmi SIMKAS, sama dengan yang dipakai di aplikasi SIMKAS. */
export function SimkasLogo() {
  return (
    <div className="w-12 h-12 rounded-xl bg-white p-2 flex items-center justify-center shrink-0">
      <svg viewBox="0 0 40 40" className="w-full h-full" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="simkas-top" x1="6" y1="4" x2="32" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B97F3" />
            <stop offset="100%" stopColor="#0D54A6" />
          </linearGradient>
          <linearGradient id="simkas-mid" x1="8" y1="20" x2="34" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1664C0" />
            <stop offset="100%" stopColor="#093672" />
          </linearGradient>
        </defs>
        <path d="M11 6L33 6L27 14.5H5L11 6Z" fill="url(#simkas-top)" />
        <path d="M14.5 14.5H27L25.5 25.5H13L14.5 14.5Z" fill="#0B3F84" />
        <path d="M15.8 14.5H21.2L19.7 25.5H14.3L15.8 14.5Z" fill="#E5A11C" />
        <path d="M13 25.5H35L29 34H7L13 25.5Z" fill="url(#simkas-mid)" />
        <path d="M27 14.5L33 6V12.5L27 19V14.5Z" fill="#093672" />
        <path d="M7 34L13 25.5V30L7 34Z" fill="#3B97F3" />
      </svg>
    </div>
  );
}
