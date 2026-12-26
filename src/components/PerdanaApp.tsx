'use client';

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertCircle,
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  FileText,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Settings,
  TrendingUp,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { DEFAULT_ROLE_MAP, isBendaharaUser, isPpkUser } from '@/lib/perdana';
import type { AppDataPayload, ChatSummary, MenuId, SessionUser } from '@/lib/types';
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
  { id: 'pembayaran', label: 'Pembayaran', icon: Wallet },
  { id: 'laporan', label: 'Laporan Perjalanan', icon: TrendingUp },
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [printRequest, setPrintRequest] = useState<PrintRequest | null>(null);
  const [notifItems, setNotifItems] = useState<NotifEventItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [chatUnread, setChatUnread] = useState(0);
  const lastChatMessageIdRef = useRef<number | null>(null);
  const seenNotifIdsRef = useRef<Set<number>>(new Set());
  const initializedNotifRef = useRef<boolean>(false);
  const lastActiveRef = useRef<number>(Date.now());
  const activePageRef = useRef(activePage);
  activePageRef.current = activePage;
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
    lastChatMessageIdRef.current = null;
    setChatUnread(0);

    const triggerDeviceNotification = (item: Pick<NotifEventItem, 'id' | 'title' | 'body'>) => {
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

    // Isi pesan sengaja tidak ditampilkan karena notifikasi bisa muncul di layar terkunci.
    const notifyNewChat = (chat: ChatSummary) => {
      const chatOpen = activePageRef.current === 'chat' && document.visibilityState === 'visible';
      if (!chatOpen) setChatUnread(chat.unread);
      const previous = lastChatMessageIdRef.current;
      lastChatMessageIdRef.current = Math.max(previous ?? 0, chat.latest?.messageId ?? 0);
      if (previous === null || chatOpen || !chat.latest || chat.latest.messageId <= previous) return;
      triggerDeviceNotification({
        id: 800_000_000 + chat.latest.roomId,
        title: `Pesan baru dari ${chat.latest.senderName}`,
        body: chat.latest.roomName ? `Di grup ${chat.latest.roomName}` : 'Chat pribadi',
      });
    };

    const pollNotifications = async (isInitial: boolean) => {
      try {
        const res = await fetch('/api/notifications', { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        if (!active || !json.ok || !Array.isArray(json.items)) return;
        if (json.chat) notifyNewChat(json.chat as ChatSummary);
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
  const isDasbor = activePage === 'dasbor';

  return (
    <div className="app-shell-root h-[100dvh] w-full flex overflow-hidden bg-[#F4F6F9] text-slate-900">
      {toastContainer}

      {/* Mobile Sidebar Backdrop */}
      <div
        aria-hidden="true"
        className={`no-print fixed inset-0 bg-slate-950/45 backdrop-blur-[2px] z-40 md:hidden transition-opacity duration-200 ${
          sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* Sidebar — Deep Maroon Institutional Theme (Adapted from Reference Image 2) */}
      <aside
        className={`no-print fixed md:relative inset-y-0 left-0 z-50 ${
          sidebarCollapsed ? 'md:w-[80px]' : 'md:w-64'
        } w-[272px] max-w-[82vw] md:max-w-none flex flex-col h-full shrink-0 text-white overflow-hidden transition-all duration-200 ease-out will-change-transform shadow-[4px_0_24px_rgba(69,5,8,0.18)] ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
        style={{
          background: 'linear-gradient(180deg, #740F13 0%, #5B090C 52%, #3D0406 100%)',
        }}
      >
        {/* Subtle decorative curve overlay at bottom-left of sidebar */}
        <svg
          aria-hidden="true"
          viewBox="0 0 260 220"
          preserveAspectRatio="none"
          className="pointer-events-none absolute bottom-0 left-0 w-full h-56 opacity-25"
        >
          <path
            d="M0 130 C 70 70, 150 180, 260 95 L260 220 L0 220 Z"
            fill="rgba(255,255,255,0.08)"
          />
          <path
            d="M0 165 C 90 120, 170 210, 260 140 L260 220 L0 220 Z"
            fill="rgba(0,0,0,0.18)"
          />
        </svg>

        {/* Brand Header */}
        <div
          className={`relative z-10 flex items-center ${
            sidebarCollapsed ? 'md:justify-center md:px-3' : 'justify-between px-5'
          } py-5 border-b border-white/10`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <PerdanaLogo size="sm" variant="glass" />
            <div className={sidebarCollapsed ? 'md:hidden' : ''}>
              <h2 className="font-extrabold text-white text-base tracking-wide leading-tight">
                PERDANA
              </h2>
              <p className="text-[11px] text-rose-100/75 leading-tight mt-0.5 truncate">
                KPU Kab. Sukabumi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="md:hidden w-8 h-8 flex items-center justify-center text-white/75 hover:bg-white/10 rounded-lg"
            aria-label="Tutup menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative z-10 flex-1 overflow-y-auto flex flex-col">
          <nav className="py-4 px-3 flex flex-col gap-1 flex-1">
            {NAV_ITEMS.filter((item) => session.role === 'Admin' || allowedMenus.includes(item.id)).map(
              (item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={sidebarCollapsed ? item.label : undefined}
                    onClick={() => handleNavigate(item.id)}
                    className={`flex items-center ${
                      sidebarCollapsed ? 'md:justify-center md:px-0' : 'gap-3 px-3.5'
                    } py-2.5 rounded-xl text-[13.5px] text-left w-full transition-all ${
                      active
                        ? 'bg-white text-[#7A1014] font-bold shadow-[0_6px_18px_rgba(0,0,0,0.22)]'
                        : 'text-rose-100/85 font-medium hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {item.id === 'pembayaran' ? (
                      <span className="w-[18px] text-center text-[12px] font-extrabold tracking-tighter shrink-0">
                        Rp
                      </span>
                    ) : (
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                    )}
                    <span className={`truncate ${sidebarCollapsed ? 'md:hidden' : ''}`}>
                      {item.label}
                    </span>
                    {item.id === 'chat' && chatUnread > 0 && (
                      <span
                        className={`ml-auto min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                          active ? 'bg-[#811317] text-white' : 'bg-white text-[#811317]'
                        } ${sidebarCollapsed ? 'md:hidden' : ''}`}
                      >
                        {chatUnread > 99 ? '99+' : chatUnread}
                      </span>
                    )}
                  </button>
                );
              }
            )}
          </nav>

          {/* Bottom User Profile Card & Keluar */}
          <div className="p-3 border-t border-white/10 mt-auto space-y-2">
            <button
              type="button"
              onClick={() => handleNavigate('profil')}
              title={sidebarCollapsed ? `${session.nama} (${session.role})` : undefined}
              className={`w-full flex items-center ${
                sidebarCollapsed ? 'md:justify-center md:p-2' : 'justify-between gap-2.5 p-2.5'
              } bg-black/20 hover:bg-black/30 rounded-2xl border border-white/10 text-left transition-colors`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 bg-white/15 border border-white/25 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0 overflow-hidden">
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
                <div className={`overflow-hidden ${sidebarCollapsed ? 'md:hidden' : ''}`}>
                  <p className="text-xs sm:text-[13px] font-semibold text-white truncate leading-tight">
                    {session.nama}
                  </p>
                  <p className="text-[11px] text-rose-200/75 truncate mt-0.5">{session.role}</p>
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-white/60 shrink-0 ${sidebarCollapsed ? 'md:hidden' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title={sidebarCollapsed ? 'Keluar' : undefined}
              className={`flex items-center justify-center gap-2 text-rose-100/90 hover:text-white text-xs sm:text-[13px] font-semibold ${
                sidebarCollapsed ? 'md:px-0' : 'px-4'
              } py-2.5 hover:bg-white/10 w-full rounded-xl transition-colors`}
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className={sidebarCollapsed ? 'md:hidden' : ''}>Keluar</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="no-print relative flex-1 flex flex-col h-full overflow-hidden min-w-0 bg-[#F4F6F9]">
        {/* Atmospheric Hero Backdrop on Dashboard (extends behind top bar like Reference Image 2) */}
        {isDasbor && (
          <div
            aria-hidden="true"
            className="pointer-events-none app-hero-fade absolute top-0 inset-x-0 h-[210px] md:h-[250px] overflow-hidden select-none"
          >
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(120deg, rgba(255,255,255,0.94) 0%, rgba(244,246,249,0.78) 55%, rgba(241,245,249,0.52) 100%)',
              }}
            />
            {/* Mobile-tailored architectural watermark + Merah-Putih ribbon (tucked cleanly top-right) */}
            <svg
              viewBox="0 0 430 280"
              preserveAspectRatio="xMaxYMin slice"
              className="md:hidden absolute right-0 top-0 h-full w-full opacity-85"
            >
              <defs>
                <linearGradient id="kpuBldgFadeMob" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#94A3B8" stopOpacity="0" />
                  <stop offset="45%" stopColor="#94A3B8" stopOpacity="0.1" />
                  <stop offset="100%" stopColor="#64748B" stopOpacity="0.2" />
                </linearGradient>
                <linearGradient id="ribbonCrimsonMob" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#B91C1C" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#7A0E12" stopOpacity="0.9" />
                </linearGradient>
              </defs>
              <path
                d="M 140 280 C 230 215, 325 220, 430 140 L 430 280 Z"
                fill="rgba(255,255,255,0.65)"
              />
              <g transform="translate(225, 38)" fill="url(#kpuBldgFadeMob)">
                <rect x="20" y="60" width="180" height="104" rx="4" />
                <rect x="65" y="34" width="90" height="130" rx="4" />
                <polygon points="58,36 110,12 162,36" />
                <circle cx="110" cy="54" r="9" fill="#811317" fillOpacity="0.18" />
                {[76, 94, 112, 130].map((wx) => (
                  <g key={wx}>
                    <rect x={wx} y="72" width="9" height="18" rx="1.5" fill="#FFFFFF" fillOpacity="0.5" />
                    <rect x={wx} y="100" width="9" height="22" rx="1.5" fill="#FFFFFF" fillOpacity="0.5" />
                  </g>
                ))}
              </g>
              {/* Soft ribbon tucked on far right edge so text on left stays 100% readable */}
              <path
                d="M 325 215 C 355 182, 392 156, 435 142 L 435 178 C 398 188, 368 208, 344 232 Z"
                fill="url(#ribbonCrimsonMob)"
              />
              <path
                d="M 344 232 C 372 204, 402 184, 435 176 L 435 202 C 406 208, 380 222, 360 242 Z"
                fill="#FFFFFF"
                fillOpacity="0.92"
              />
            </svg>
            {/* Desktop architectural silhouette + Merah-Putih ribbon */}
            <svg
              viewBox="0 0 1200 320"
              preserveAspectRatio="xMaxYMid slice"
              className="hidden md:block absolute right-0 top-0 h-full w-full max-w-[1100px] opacity-90"
            >
              <defs>
                <linearGradient id="kpuBldgFade" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#94A3B8" stopOpacity="0" />
                  <stop offset="35%" stopColor="#94A3B8" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#64748B" stopOpacity="0.22" />
                </linearGradient>
                <linearGradient id="ribbonCrimson" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#B91C1C" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#7A0E12" stopOpacity="0.95" />
                </linearGradient>
              </defs>

              {/* Soft diagonal wave */}
              <path
                d="M 280 320 C 520 220, 820 260, 1200 120 L 1200 320 Z"
                fill="rgba(255,255,255,0.65)"
              />

              {/* Subtle architectural building watermark on upper right */}
              <g transform="translate(650, 26)" fill="url(#kpuBldgFade)">
                {/* Main wings */}
                <rect x="40" y="96" width="380" height="164" rx="4" />
                <rect x="140" y="54" width="180" height="206" rx="4" />
                {/* Pediment / roof accent */}
                <polygon points="128,56 230,18 332,56" />
                {/* Emblem shield on facade */}
                <circle cx="230" cy="86" r="16" fill="#811317" fillOpacity="0.22" />
                {/* Vertical pillars / windows */}
                {[64, 96, 128, 304, 336, 368].map((wx) => (
                  <g key={wx}>
                    <rect x={wx} y="118" width="16" height="30" rx="2" fill="#FFFFFF" fillOpacity="0.45" />
                    <rect x={wx} y="162" width="16" height="34" rx="2" fill="#FFFFFF" fillOpacity="0.45" />
                  </g>
                ))}
                {[162, 192, 222, 252, 282].map((wx) => (
                  <g key={wx}>
                    <rect x={wx} y="114" width="16" height="34" rx="2" fill="#FFFFFF" fillOpacity="0.5" />
                    <rect x={wx} y="162" width="16" height="38" rx="2" fill="#FFFFFF" fillOpacity="0.5" />
                  </g>
                ))}
                {/* Entrance portico */}
                <rect x="195" y="210" width="70" height="50" rx="3" fill="#475569" fillOpacity="0.16" />
              </g>

              {/* Flowing Merah-Putih Ribbon */}
              <path
                d="M 860 300 C 970 235, 1075 185, 1210 155 L 1210 218 C 1095 232, 990 272, 900 320 Z"
                fill="url(#ribbonCrimson)"
              />
              <path
                d="M 910 320 C 1005 268, 1105 230, 1210 216 L 1210 256 C 1118 264, 1028 292, 958 320 Z"
                fill="#FFFFFF"
                fillOpacity="0.92"
              />
            </svg>
          </div>
        )}

        <header
          className={`no-print relative z-40 h-16 flex items-center justify-between px-4 md:px-8 shrink-0 ${
            isDasbor
              ? 'bg-transparent'
              : 'bg-white/90 backdrop-blur-md border-b border-slate-200/80'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Hamburger / Sidebar Collapse Toggle (matches Reference Image 2) */}
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth < 768) {
                  setSidebarOpen(true);
                } else {
                  setSidebarCollapsed((v) => !v);
                }
              }}
              className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/95 hover:bg-white border border-slate-200/80 shadow-[0_2px_8px_rgba(15,23,42,0.05)] text-slate-700 shrink-0 transition-colors"
              aria-label="Toggle menu navigasi"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="md:hidden inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-white/90 border border-slate-200/80 shadow-[0_2px_8px_rgba(15,23,42,0.04)] min-w-0">
              <span className="w-2 h-2 rounded-full bg-[#811317] shrink-0" />
              <span className="text-xs font-extrabold tracking-wide text-[#811317] truncate">
                PERDANA
              </span>
            </div>
            {!isDasbor && (
              <span className="hidden md:block text-sm font-semibold text-slate-600 truncate">
                {activeNavTitle}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 relative">
            {/* Quick Chat Button */}
            <button
              type="button"
              onClick={() => handleNavigate('chat')}
              className={`relative w-9 h-9 border rounded-full flex items-center justify-center shadow-[0_2px_8px_rgba(15,23,42,0.05)] transition-colors ${
                activePage === 'chat'
                  ? 'bg-[#811317] text-white border-[#811317]'
                  : 'bg-white/95 hover:bg-rose-50 hover:text-[#811317] border-slate-200/80 text-slate-600'
              }`}
              aria-label={chatUnread > 0 ? `Chat Internal, ${chatUnread} belum dibaca` : 'Chat Internal'}
              title="Chat Grup & Pribadi"
            >
              <MessageSquare className="w-4 h-4" />
              {chatUnread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                  {chatUnread > 9 ? '9+' : chatUnread}
                </span>
              )}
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
                className="relative w-9 h-9 bg-white/95 hover:bg-rose-50 hover:text-[#811317] border border-slate-200/80 shadow-[0_2px_8px_rgba(15,23,42,0.05)] rounded-full flex items-center justify-center text-slate-600 transition-colors"
                aria-label="Notifikasi"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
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
                        className="w-8 h-8 -mr-2 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100"
                        aria-label="Tutup notifikasi"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifItems.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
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
                              <span className="text-[11px] text-slate-500 shrink-0">
                                {new Date(n.timestamp).toLocaleDateString('id-ID', {
                                  day: '2-digit',
                                  month: 'short',
                                })}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 line-clamp-2">{n.body}</p>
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
              className="flex items-center gap-2.5 bg-white/95 hover:bg-white border border-slate-200/80 shadow-[0_2px_8px_rgba(15,23,42,0.05)] rounded-full py-1 pl-1.5 pr-2.5 sm:pr-3 text-left group shrink-0 transition-colors"
              title="Buka Profil"
            >
              <div className="w-7 h-7 bg-[#811317]/10 group-hover:bg-[#811317]/15 border border-[#811317]/15 rounded-full flex items-center justify-center text-[#811317] transition-colors overflow-hidden shrink-0">
                {appData?.currentUser?.avatarDocId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/documents/${appData.currentUser.avatarDocId}`}
                    alt={session.nama}
                    decoding="sync"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="hidden sm:block leading-none">
                <p className="text-xs font-bold text-slate-800 group-hover:text-[#811317] transition-colors">
                  {session.nama}
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">{session.role}</p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
            </button>
          </div>
        </header>

        <div
          ref={mainScrollRef}
          className={`no-print app-main-scroll relative flex-1 overflow-y-auto overflow-x-hidden ${
            isDasbor ? 'px-4 sm:px-6 md:px-8 pt-1 sm:pt-2' : 'p-3.5 sm:p-5 md:p-8'
          } pb-24 md:pb-8`}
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
                    pendaftar={appData.pendaftar}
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
                    onUnreadChange={setChatUnread}
                    onToast={showToast}
                  />
                </div>
              )}

              {visitedPages.includes('pengaturan') && (
                <div className={activePage === 'pengaturan' ? 'block' : 'hidden'}>
                  <MemoPengaturanPage
                    roleMap={appData.roleMap}
                    dasarSt={appData.dasarSt}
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

        {/* Mobile Bottom Navigation Bar — navigasi 1 jempol selaras tema marun PERDANA */}
        <nav
          aria-label="Navigasi cepat mobile"
          className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/80 shadow-[0_-6px_24px_rgba(15,23,42,0.08)] rounded-t-2xl px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid grid-cols-5 gap-1">
            {(
              [
                { id: 'dasbor', label: 'Dasbor', icon: Home },
                { id: 'pengajuan', label: 'Pengajuan', icon: FileText },
                { id: 'laporan', label: 'Laporan', icon: TrendingUp },
                { id: 'pembayaran', label: 'Bayar', icon: Wallet },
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
                  className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-all ${
                    active
                      ? 'bg-[#811317] text-white font-bold shadow-[0_4px_12px_rgba(129,19,23,0.28)]'
                      : allowed
                        ? 'text-slate-500 hover:text-slate-800 font-medium'
                        : 'text-slate-300 opacity-50'
                  }`}
                >
                  {item.id === 'pembayaran' ? (
                    <span className="h-5 flex items-center justify-center text-[13px] font-extrabold tracking-tighter">
                      Rp
                    </span>
                  ) : (
                    <Icon className="w-[18px] h-[18px]" />
                  )}
                  <span className="text-[11px] leading-tight truncate max-w-full">{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-all ${
                !['dasbor', 'pengajuan', 'laporan', 'pembayaran'].includes(activePage)
                  ? 'bg-[#811317] text-white font-bold shadow-[0_4px_12px_rgba(129,19,23,0.28)]'
                  : 'text-slate-500 hover:text-slate-800 font-medium'
              }`}
            >
              <Menu className="w-[18px] h-[18px]" />
              <span className="text-[11px] leading-tight">Menu</span>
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
