import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

// Disajikan dari server aplikasi sendiri, jadi tampilan tidak bergantung pada koneksi ke Google.
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });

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
    <html lang="id" className={inter.variable}>
      <head>
        <meta name="theme-color" content="#811317" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="PERDANA" />
      </head>
      <body className="font-sans text-slate-900 antialiased min-h-screen bg-slate-50 selection:bg-red-200">
        {children}
      </body>
    </html>
  );
}
