'use client';

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertCircle,
  BarChart3,
  Bell,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  FileText,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Settings,
  User,
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_ROLE_MAP, isBendaharaUser, isPpkUser } from '@/lib/perdana';
import type { AppDataPayload, MenuId, SessionUser } from '@/lib/types';
import { PerdanaLogo } from './PerdanaLogo';
import AuthOverlay from './AuthOverlay';
import DashboardPage from './DashboardPage';
import PegawaiPage from './PegawaiPage';
import PengajuanPage from './PengajuanPage';
import PembayaranPage from './PembayaranPage';
import LaporanPage from './LaporanPage';
import AnalitikPage from './AnalitikPage';
import LacakPage from './LacakPage';
import ChatPage from './ChatPage';
import PengaturanPage from './PengaturanPage';
import ProfilPage from './ProfilPage';
import type { PrintRequest } from './PrintDocumentsModal';
import type { BpkRow, SpipPrintRequestData } from '@/lib/excel';
import type { LaporanItem, PembayaranItem, PengajuanItem } from '@/lib/types';

const PrintDocumentsModal = dynamic(() => import('./PrintDocumentsModal'), { ssr: false });

const MemoDashboardPage = memo(DashboardPage);
const MemoPegawaiPage = memo(PegawaiPage);
const MemoPengajuanPage = memo(PengajuanPage);
const MemoPembayaranPage = memo(PembayaranPage);
const MemoLaporanPage = memo(LaporanPage);
const MemoAnalitikPage = memo(AnalitikPage);
const MemoLacakPage = memo(LacakPage);
const MemoChatPage = memo(ChatPage);
const MemoPengaturanPage = memo(PengaturanPage);
const MemoProfilPage = memo(ProfilPage);

interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error';
}

interface NotifEventItem {
  id: number;
  title: string;
  body: string;
  category: 'pengajuan' | 'laporan' | 'pembayaran';
  timestamp: string;
  isReminder?: boolean;
}

declare global {
  interface Window {
    PerdanaAndroid?: {
      printPage?: (paperType?: string) => void;
      saveBase64File?: (fileName: string, mimeType: string, base64Data: string) => void;
      showNotification?: (title: string, message: string, notifId: number) => void;
    };
  }
}

const NAV_ITEMS: { id: MenuId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dasbor', label: 'Dasbor', icon: Home },
  { id: 'pegawai', label: 'Data Pegawai', icon: Users },
  { id: 'pengajuan', label: 'Pengajuan', icon: FileText },
  { id: 'pembayaran', label: 'Pembayaran', icon: DollarSign },
  { id: 'laporan', label: 'Laporan Perjalanan', icon: ClipboardList },
  { id: 'analitik', label: 'Analitik', icon: BarChart3 },
  { id: 'lacak', label: 'Lacak Pengajuan', icon: Search },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
  { id: 'profil', label: 'Profil', icon: User },
];

const IDLE_TIMEOUT_MS = 3 * 60 * 1000; // 3 menit sesi diam (silent background)
const LAST_ACTIVE_KEY = 'perdana_last_active_ts';

export default function PerdanaApp({ initialSession }: { initialSession: SessionUser | null }) {
  const [session, setSession] = useState<SessionUser | null>(initialSession);
  const [appData, setAppData] = useState<AppDataPayload | null>(null);
  const [loadingData, setLoadingData] = useState<boolean>(Boolean(initialSession));
  const [activePage, setActivePage] = useState<MenuId>('dasbor');
  const [visitedPages, setVisitedPages] = useState<MenuId[]>(['dasbor']);
  const [pengajuanInitialMode, setPengajuanInitialMode] = useState<'list' | 'create'>('list');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [printRequest, setPrintRequest] = useState<PrintRequest | null>(null);
  const [notifItems, setNotifItems] = useState<NotifEventItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const seenNotifIdsRef = useRef<Set<number>>(new Set());
  const initializedNotifRef = useRef<boolean>(false);
  const lastActiveRef = useRef<number>(Date.now());
  const mainScrollRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const fetchAppData = useCallback(async () => {
    setLoadingData(true);
    try {
      const res = await fetch('/api/app-data', { cache: 'no-store' });
      if (res.status === 401) {
        setSession(null);
        setAppData(null);
        setVisitedPages(['dasbor']);
        return;
      }
      const json = await res.json();
      if (res.ok && json.ok && json.data) {
        setAppData(json.data);
      } else {
        showToast(json.message || 'Gagal memuat data PERDANA.', 'error');
      }
    } catch {
      showToast('Gagal terhubung ke server PERDANA.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (session) {
      fetchAppData();
    }
  }, [session, fetchAppData]);

  // Reset posisi scroll tepat setelah React menukar DOM halaman aktif (sebelum browser melukis frame)
  useLayoutEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [activePage]);

  // Polling notifikasi real-time (Web Notification + Android Native Notification Bridge)
  useEffect(() => {
    if (!session) return;
    let active = true;

    const triggerDeviceNotification = (item: NotifEventItem) => {
      try {
        if (typeof window !== 'undefined' && window.PerdanaAndroid?.showNotification) {
          window.PerdanaAndroid.showNotification(item.title, item.body, item.id);
          return;
        }
        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          new Notification(item.title, {
            body: item.body,
            icon: '/icon-192.png?v=3',
          });
        }
      } catch {
        // ignore
      }
    };

    const pollNotifications = async (isInitial: boolean) => {
      try {
        const res = await fetch('/api/notifications', { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        if (!active || !json.ok || !Array.isArray(json.items)) return;
        const list = json.items as NotifEventItem[];
        setNotifItems(list);

        if (list.length === 0) return;

        if (isInitial || !initializedNotifRef.current) {
          initializedNotifRef.current = true;
          const seen = new Set<number>(list.map((x) => x.id));
          seenNotifIdsRef.current = seen;

          // Pengingat batas waktu laporan H+3 / H+5 langsung memicu notifikasi HP 1x per sesi
          const reminders = list.filter((x) => x.isReminder);
          if (reminders.length > 0) {
            try {
              const key = 'perdana_notified_deadlines';
              const alreadyStr = sessionStorage.getItem(key) || '[]';
              const already = new Set<number>(JSON.parse(alreadyStr));
              const freshReminders = reminders.filter((r) => !already.has(r.id));
              if (freshReminders.length > 0) {
                setUnreadCount((c) => c + freshReminders.length);
                freshReminders.slice(0, 2).forEach(triggerDeviceNotification);
                freshReminders.forEach((r) => already.add(r.id));
                sessionStorage.setItem(key, JSON.stringify([...already]));
              }
            } catch {
              // ignore
            }
          }
          return;
        }

        const fresh = list.filter((x) => !seenNotifIdsRef.current.has(x.id));
        if (fresh.length > 0) {
          fresh.forEach((x) => seenNotifIdsRef.current.add(x.id));
          setUnreadCount((c) => c + fresh.length);
          fresh.slice(0, 3).forEach(triggerDeviceNotification);
          if (fresh.some((x) => !x.isReminder)) {
            fetchAppData();
          }
        }
      } catch {
        // ignore
      }
    };

    pollNotifications(true);
    const id = window.setInterval(() => pollNotifications(false), 30000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [session, fetchAppData]);

  // Sesi login otomatis 3 menit diam di latar belakang (silent — tanpa notifikasi apapun)
  useEffect(() => {
    if (!session) return;

    const nowInit = Date.now();
    try {
      const savedTs = Number(sessionStorage.getItem(LAST_ACTIVE_KEY) || '0');
      if (savedTs > 0 && nowInit - savedTs >= IDLE_TIMEOUT_MS) {
        sessionStorage.removeItem(LAST_ACTIVE_KEY);
        fetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'logout' }),
        }).catch(() => {});
        setSession(null);
        setAppData(null);
        setPrintRequest(null);
        setActivePage('dasbor');
        setVisitedPages(['dasbor']);
        return;
      }
      lastActiveRef.current = nowInit;
      sessionStorage.setItem(LAST_ACTIVE_KEY, String(nowInit));
    } catch {
      lastActiveRef.current = nowInit;
    }

    let lastRecorded = nowInit;
    const markActivity = () => {
      const now = Date.now();
      if (now - lastRecorded < 4000) return;
      lastRecorded = now;
      lastActiveRef.current = now;
      try {
        sessionStorage.setItem(LAST_ACTIVE_KEY, String(now));
      } catch {
        // ignore
      }
    };

    const performSilentLogout = () => {
      try {
        sessionStorage.removeItem(LAST_ACTIVE_KEY);
      } catch {
        // ignore
      }
      fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      }).catch(() => {});
      setSession(null);
      setAppData(null);
      setPrintRequest(null);
      setSidebarOpen(false);
      setActivePage('dasbor');
      setVisitedPages(['dasbor']);
    };

    const checkIdle = () => {
      let latest = lastActiveRef.current;
      try {
        const stored = Number(sessionStorage.getItem(LAST_ACTIVE_KEY) || '0');
        if (stored > latest) latest = stored;
      } catch {
        // ignore
      }
      if (Date.now() - latest >= IDLE_TIMEOUT_MS) {
        performSilentLogout();
      }
    };

    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'keydown',
      'mousemove',
      'scroll',
      'touchstart',
    ];
    events.forEach((evt) => window.addEventListener(evt, markActivity, { passive: true }));
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkIdle();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const intervalId = window.setInterval(checkIdle, 10000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, markActivity));
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
    };
  }, [session]);

  async function handleLogout() {
    try {
      sessionStorage.removeItem(LAST_ACTIVE_KEY);
    } catch {
      // ignore
    }
    try {
      await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      });
    } catch {
      // ignore
    }
    setSession(null);
    setAppData(null);
    setActivePage('dasbor');
    setVisitedPages(['dasbor']);
    showToast('Anda telah keluar dari sistem.');
  }

  const allowedMenus = useMemo<MenuId[]>(() => {
    if (!session) return ['dasbor', 'profil'];
    const base = [
      ...(appData?.roleMap[session.role] || DEFAULT_ROLE_MAP[session.role] || (['dasbor', 'profil'] as MenuId[])),
    ];
    if (
      (isPpkUser(appData?.currentUser) || isBendaharaUser(appData?.currentUser)) &&
      !base.includes('pembayaran')
    ) {
      base.push('pembayaran');
    }
    if (!base.includes('chat')) {
      base.push('chat');
    }
    return base;
  }, [session, appData?.roleMap, appData?.currentUser]);

  const sessionRef = useRef(session);
  sessionRef.current = session;
  const allowedMenusRef = useRef(allowedMenus);
  allowedMenusRef.current = allowedMenus;

  const handleNavigate = useCallback(
    (page: MenuId) => {
      const currentSession = sessionRef.current;
      if (!currentSession) return;
      if (currentSession.role !== 'Admin' && !allowedMenusRef.current.includes(page)) {
        showToast('Akses ditolak: Anda tidak memiliki izin untuk membuka menu ini.', 'error');
        return;
      }
      setVisitedPages((prev) => (prev.includes(page) ? prev : [...prev, page]));
      setActivePage((prev) => (prev === page ? prev : page));
      setSidebarOpen(false);
    },
    [showToast]
  );

  const handleQuickCreatePengajuan = useCallback(() => {
    setPengajuanInitialMode('create');
    handleNavigate('pengajuan');
  }, [handleNavigate]);

  const handlePengajuanModeConsumed = useCallback(() => {
    setPengajuanInitialMode('list');
  }, []);

  const handlePrintPengajuan = useCallback((type: 'st' | 'sppd', item: PengajuanItem) => {
    setPrintRequest({ type, pengajuan: item });
  }, []);

  const handlePrintPembayaran = useCallback((type: 'rpd' | 'kuitansi' | 'bundel', item: PembayaranItem) => {
    setPrintRequest({ type, pembayaran: item });
  }, []);

  const handlePrintLaporan = useCallback((item: LaporanItem) => {
    setPrintRequest({ type: 'laporan', laporan: item });
  }, []);

  const handlePrintSpip = useCallback((data: SpipPrintRequestData) => {
    setPrintRequest({ type: 'spip', data });
  }, []);

  const handlePrintBpk = useCallback((rows: BpkRow[], periodeLabel: string) => {
    setPrintRequest({ type: 'bpk', rows, periodeLabel });
  }, []);

  const handleClosePrint = useCallback(() => {
    setPrintRequest(null);
  }, []);

  // Toast overlay (always rendered)
  const toastContainer = (
    <div className="no-print fixed top-4 right-4 z-[200] flex flex-col gap-2.5 max-w-sm w-[calc(100%-2rem)] sm:w-auto pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl text-white shadow-lg text-xs sm:text-sm font-medium ${
            t.type === 'success' ? 'bg-emerald-600' : 'bg-red-600'
          }`}
        >
          {t.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );

  if (!session) {
    return (
      <>
        {toastContainer}
        <AuthOverlay
          onLoginSuccess={(user, msg) => {
            const now = Date.now();
            lastActiveRef.current = now;
            try {
              sessionStorage.setItem(LAST_ACTIVE_KEY, String(now));
            } catch {
              // ignore
            }
            setSession(user);
            showToast(msg);
          }}
          onToast={showToast}
        />
      </>
    );
  }

  const activeNavTitle = NAV_ITEMS.find((n) => n.id === activePage)?.label || 'Dasbor';

  return (
    <div className="app-shell-root h-screen w-full flex overflow-hidden bg-slate-50 text-slate-900">
      {toastContainer}

      {/* Mobile Sidebar Backdrop */}
      <div
        aria-hidden="true"
        className={`no-print fixed inset-0 bg-slate-900/40 z-40 md:hidden transition-opacity duration-200 ${
          sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* Sidebar */}
      <aside
        className={`no-print fixed md:static inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200/80 flex flex-col h-full shrink-0 transition-transform duration-200 ease-out will-change-transform ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <PerdanaLogo size="sm" />
            <div>
              <h2 className="font-bold text-slate-900 text-base tracking-tight leading-tight">PERDANA</h2>
              <p className="text-xs text-slate-500 leading-tight mt-0.5">KPU Kab. Sukabumi</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="md:hidden w-8 h-8 flex items-center justify-center text-slate-400 hover:bg-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto flex flex-col">
          <nav className="py-4 px-3 flex flex-col gap-1 flex-1">
            {NAV_ITEMS.filter((item) => session.role === 'Admin' || allowedMenus.includes(item.id)).map(
              (item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm text-left w-full ${
                      active
                        ? 'bg-[#811317] text-white font-semibold shadow-sm'
                        : 'text-slate-600 font-medium hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              }
            )}
          </nav>

          <div className="p-3.5 border-t border-slate-100 bg-white mt-auto space-y-2">
            <button
              type="button"
              onClick={() => handleNavigate('profil')}
              className="w-full flex items-center gap-3 bg-slate-50 hover:bg-slate-100 p-2.5 rounded-xl border border-slate-200/70 text-left transition-colors"
            >
              <div className="w-9 h-9 bg-[#811317] rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0 overflow-hidden">
                {appData?.currentUser?.avatarDocId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/documents/${appData.currentUser.avatarDocId}`}
                    alt={session.nama}
                    decoding="sync"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (session.nama || 'U').charAt(0).toUpperCase()
                )}
              </div>
              <div className="overflow-hidden">
                <p className="text-sm font-semibold text-slate-800 truncate leading-tight">{session.nama}</p>
                <p className="text-xs text-slate-500 truncate mt-0.5">{session.role}</p>
              </div>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center justify-center gap-2 text-red-600 text-sm font-semibold px-4 py-2.5 hover:bg-red-50 w-full rounded-xl transition-colors"
            >
              <LogOut className="w-4 h-4" /> Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="no-print flex-1 flex flex-col h-full overflow-hidden min-w-0">
        <header className="no-print relative z-40 h-14 md:h-16 bg-white border-b border-slate-200/80 flex items-center justify-between px-3.5 md:px-8 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="md:hidden w-9 h-9 flex items-center justify-center rounded-xl hover:bg-slate-100 text-slate-700 shrink-0"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-[15px] font-bold text-slate-900 md:text-sm md:font-semibold md:text-slate-500 truncate">
              {activeNavTitle}
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0 relative">
            {/* Quick Chat Button */}
            <button
              type="button"
              onClick={() => handleNavigate('chat')}
              className={`w-9 h-9 border rounded-full flex items-center justify-center ${
                activePage === 'chat'
                  ? 'bg-[#811317] text-white border-[#811317]'
                  : 'bg-slate-100 hover:bg-red-50 hover:text-[#811317] border-slate-200 text-slate-600'
              }`}
              aria-label="Chat Internal"
              title="Chat Grup & Pribadi"
            >
              <MessageSquare className="w-4 h-4" />
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setUnreadCount(0);
                  if (
                    typeof window !== 'undefined' &&
                    'Notification' in window &&
                    Notification.permission === 'default' &&
                    !window.PerdanaAndroid
                  ) {
                    Notification.requestPermission().catch(() => {});
                  }
                }}
                className="relative w-9 h-9 bg-slate-100 hover:bg-red-50 hover:text-[#811317] border border-slate-200 rounded-full flex items-center justify-center text-slate-600 transition-colors"
                aria-label="Notifikasi"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#811317] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-[110]"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="fixed top-[60px] md:top-[68px] right-3 md:right-8 w-[calc(100vw-1.5rem)] max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl z-[120] overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">Notifikasi Terbaru</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifItems.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-400">
                          Belum ada notifikasi aktivitas.
                        </div>
                      ) : (
                        notifItems.slice(0, 12).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              handleNavigate(n.category);
                            }}
                            className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {n.title}
                              </span>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {new Date(n.timestamp).toLocaleDateString('id-ID', {
                                  day: '2-digit',
                                  month: 'short',
                                })}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 line-clamp-2">{n.body}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleNavigate('profil')}
              className="flex items-center gap-3 text-right group shrink-0"
              title="Buka Profil"
            >
              <div className="hidden sm:block">
                <p className="text-sm font-semibold text-slate-800 leading-tight group-hover:text-[#811317] transition-colors">
                  {session.nama}
                </p>
                <p className="text-xs text-slate-500 leading-tight mt-0.5">{session.role}</p>
              </div>
              <div className="w-9 h-9 bg-slate-100 group-hover:bg-red-50 group-hover:text-[#811317] border border-slate-200 rounded-full flex items-center justify-center text-slate-600 transition-colors overflow-hidden">
                {appData?.currentUser?.avatarDocId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/documents/${appData.currentUser.avatarDocId}`}
                    alt={session.nama}
                    decoding="sync"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4" />
                )}
              </div>
            </button>
          </div>
        </header>

        <div
          ref={mainScrollRef}
          className="no-print app-main-scroll flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5 md:p-8 pb-24 md:pb-8 relative"
        >
          {loadingData && !appData ? (
            <div className="w-full max-w-6xl mx-auto space-y-4">
              <div className="h-8 w-48 rounded-xl bg-slate-200/70" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((k) => (
                  <div key={k} className="h-28 rounded-2xl bg-white border border-slate-200/80" />
                ))}
              </div>
              <div className="h-64 rounded-2xl bg-white border border-slate-200/80" />
            </div>
          ) : appData ? (
            <>
              {visitedPages.includes('dasbor') && (
                <div className={activePage === 'dasbor' ? 'block' : 'hidden'}>
                  <MemoDashboardPage
                    userName={session.nama}
                    currentUser={appData.currentUser}
                    stats={appData.stats}
                    pengajuan={appData.pengajuan}
                    laporan={appData.laporan}
                    pegawai={appData.pegawai}
                    onNavigate={handleNavigate}
                    onCreatePengajuan={handleQuickCreatePengajuan}
                  />
                </div>
              )}

              {visitedPages.includes('pegawai') && (
                <div className={activePage === 'pegawai' ? 'block' : 'hidden'}>
                  <MemoPegawaiPage
                    pegawai={appData.pegawai}
                    isAdmin={session.role === 'Admin'}
                    onRefresh={fetchAppData}
                    onToast={showToast}
                  />
                </div>
              )}

              {visitedPages.includes('pengajuan') && (
                <div className={activePage === 'pengajuan' ? 'block' : 'hidden'}>
                  <MemoPengajuanPage
                    pengajuan={appData.pengajuan}
                    pegawai={appData.pegawai}
                    userRole={session.role}
                    currentUser={appData.currentUser}
                    currentUserName={session.namaLengkap}
                    initialMode={pengajuanInitialMode}
                    onModeConsumed={handlePengajuanModeConsumed}
                    onRefresh={fetchAppData}
                    onToast={showToast}
                    onPrintDocument={handlePrintPengajuan}
                  />
                </div>
              )}

              {visitedPages.includes('pembayaran') && (
                <div className={activePage === 'pembayaran' ? 'block' : 'hidden'}>
                  <MemoPembayaranPage
                    pembayaran={appData.pembayaran}
                    pengajuan={appData.pengajuan}
                    laporan={appData.laporan}
                    pegawai={appData.pegawai}
                    satker={appData.satker}
                    userRole={session.role}
                    currentUser={appData.currentUser}
                    onRefresh={fetchAppData}
                    onToast={showToast}
                    onPrintDocument={handlePrintPembayaran}
                  />
                </div>
              )}

              {visitedPages.includes('laporan') && (
                <div className={activePage === 'laporan' ? 'block' : 'hidden'}>
                  <MemoLaporanPage
                    laporan={appData.laporan}
                    pengajuan={appData.pengajuan}
                    pembayaran={appData.pembayaran}
                    onRefresh={fetchAppData}
                    onToast={showToast}
                    onPrintLaporan={handlePrintLaporan}
                  />
                </div>
              )}

              {visitedPages.includes('analitik') && (
                <div className={activePage === 'analitik' ? 'block' : 'hidden'}>
                  <MemoAnalitikPage
                    stats={appData.stats}
                    pengajuan={appData.pengajuan}
                    pembayaran={appData.pembayaran}
                    pegawai={appData.pegawai}
                    satker={appData.satker}
                    onToast={showToast}
                    onPrintSpip={handlePrintSpip}
                    onPrintBpk={handlePrintBpk}
                  />
                </div>
              )}

              {visitedPages.includes('lacak') && (
                <div className={activePage === 'lacak' ? 'block' : 'hidden'}>
                  <MemoLacakPage
                    pengajuan={appData.pengajuan}
                    laporan={appData.laporan}
                    pembayaran={appData.pembayaran}
                  />
                </div>
              )}

              {visitedPages.includes('chat') && (
                <div className={activePage === 'chat' ? 'block' : 'hidden'}>
                  <MemoChatPage
                    currentUserId={appData.currentUser?.id || session.id}
                    pegawai={appData.pegawai}
                    isActive={activePage === 'chat'}
                    onToast={showToast}
                  />
                </div>
              )}

              {visitedPages.includes('pengaturan') && (
                <div className={activePage === 'pengaturan' ? 'block' : 'hidden'}>
                  <MemoPengaturanPage
                    roleMap={appData.roleMap}
                    isAdmin={session.role === 'Admin'}
                    onRefresh={fetchAppData}
                    onToast={showToast}
                  />
                </div>
              )}

              {visitedPages.includes('profil') && (
                <div className={activePage === 'profil' ? 'block' : 'hidden'}>
                  <MemoProfilPage
                    user={appData.currentUser}
                    pengajuan={appData.pengajuan}
                    logs={appData.logs}
                    onRefresh={fetchAppData}
                    onToast={showToast}
                  />
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Mobile Bottom Navigation Bar — navigasi 1 jempol yang nyaman di HP */}
        <nav
          aria-label="Navigasi cepat mobile"
          className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200/90 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid grid-cols-5 gap-1">
            {(
              [
                { id: 'dasbor', label: 'Dasbor', icon: Home },
                { id: 'pengajuan', label: 'Pengajuan', icon: FileText },
                { id: 'laporan', label: 'Laporan', icon: ClipboardList },
                { id: 'pembayaran', label: 'Bayar', icon: DollarSign },
              ] as { id: MenuId; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              const allowed = session.role === 'Admin' || allowedMenus.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!allowed}
                  onClick={() => handleNavigate(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl ${
                    active
                      ? 'text-[#811317] bg-red-50/80 font-bold'
                      : allowed
                        ? 'text-slate-500 hover:text-slate-800 font-medium'
                        : 'text-slate-300 opacity-50'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] leading-tight truncate max-w-full">{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl ${
                !['dasbor', 'pengajuan', 'laporan', 'pembayaran'].includes(activePage)
                  ? 'text-[#811317] bg-red-50/80 font-bold'
                  : 'text-slate-500 hover:text-slate-800 font-medium'
              }`}
            >
              <Menu className="w-5 h-5" />
              <span className="text-[10px] leading-tight">Menu</span>
            </button>
          </div>
        </nav>
      </main>

      {appData && printRequest && (
        <PrintDocumentsModal
          request={printRequest}
          satker={appData.satker}
          pegawai={appData.pegawai}
          allPengajuan={appData.pengajuan}
          allLaporan={appData.laporan}
          allPembayaran={appData.pembayaran}
          onClose={handleClosePrint}
        />
      )}
    </div>
  );
}
