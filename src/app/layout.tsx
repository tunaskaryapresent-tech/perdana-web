import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'PERDANA — KPU Kabupaten Sukabumi',
  description:
    'Sistem Pengajuan & Manajemen Perjalanan Dinas (ST, SPPD, Laporan, Pembayaran PMK SBM, & Rekap BPK) — KPU Kabupaten Sukabumi',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.svg?v=3', type: 'image/svg+xml' },
      { url: '/favicon.ico?v=3', sizes: '32x32 48x48' },
      { url: '/icon-192.png?v=3', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: '/favicon.ico?v=3',
    apple: [{ url: '/apple-touch-icon.png?v=3', sizes: '180x180', type: 'image/png' }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head>
        <meta name="theme-color" content="#811317" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="PERDANA" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans text-slate-900 antialiased min-h-screen bg-slate-50 selection:bg-red-200">
        {children}
      </body>
    </html>
  );
}
