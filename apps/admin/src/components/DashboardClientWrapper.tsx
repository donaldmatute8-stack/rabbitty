"use client";

import { BunzyUpdateCard } from './BunzyUpdateCard';
import React, { useState, createContext, useContext, useEffect, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { AdminSidebar } from "./AdminSidebar";
import { BranchSelector } from "./BranchSelector";
import { CommandMenu } from "./CommandMenu";
import { SandboxBanner } from "./SandboxBanner";
import { trpc } from "../lib/trpc-client";
import { toast } from "@rabbitty/ui";
import Link from "next/link";
import { TerminalSquare, TabletSmartphone, Smartphone, MessageSquare, X, Sparkles, RotateCw, CreditCard, Eye, Megaphone, LifeBuoy, Bell } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { ScannerPairModal } from "./ScannerPairModal";
import ReadinessBar from "./ReadinessBar";
import { EnableNotificationsBanner } from "./EnableNotificationsBanner";

const SidebarContext = createContext<{
  isCollapsed: boolean;
  setIsCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
}>({ isCollapsed: false, setIsCollapsed: () => {} });

const BranchContext = createContext<{
  branchId: string;
  setBranchId: React.Dispatch<React.SetStateAction<string>>;
}>({ branchId: "b1", setBranchId: () => {} });

export const useSidebar = () => useContext(SidebarContext);
export const useBranch = () => useContext(BranchContext);

/**
 * Convierte rutas internas (/staff, /academy?guide=...) y URLs http(s) en
 * enlaces clicables dentro de las respuestas de Bunzy. El resto queda igual.
 */
function BunzyLinkified({ text, onNavigate }: { text: string; onNavigate?: () => void }) {
  const re = /(https?:\/\/[^\s)]+)|(\/[a-zA-Z][a-zA-Z0-9\-_/?=&%#]*)/g;
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = re.exec(text)) !== null) {
    const raw = match[0];
    const isUrl = Boolean(match[1]);
    if (!isUrl) {
      const prev = match.index > 0 ? text[match.index - 1] : "";
      if (prev && !/[\s(¿¡"']/.test(prev)) continue;
    }
    let token = raw;
    let trailing = "";
    while (/[.,;:)]$/.test(token)) {
      trailing = token.slice(-1) + trailing;
      token = token.slice(0, -1);
    }
    if (!token) continue;
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (isUrl) {
      nodes.push(
        <a key={`l${key++}`} href={token} target="_blank" rel="noopener noreferrer" className="text-pink-300 underline break-all">
          {token}
        </a>,
      );
    } else {
      nodes.push(
        <Link key={`l${key++}`} href={token} onClick={onNavigate} className="text-pink-300 underline break-all">
          {token}
        </Link>,
      );
    }
    if (trailing) nodes.push(trailing);
    last = match.index + raw.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return <>{nodes.length > 0 ? nodes : text}</>;
}

export function DashboardClientWrapper({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  // On tablet (<lg), sidebar starts collapsed (hidden). On desktop, expanded.
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isNativeApp, setIsNativeApp] = useState(() => {
    if (typeof window === "undefined") return false;
    const isCapNative = Capacitor.isNativePlatform();
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    return Boolean(isCapNative || isStandalone);
  });
  const [pairModalOpen, setPairModalOpen] = useState(false);

  const createStripeLink = trpc.payments.createStripeConnectLink.useMutation({
    onSuccess: (data) => {
      if (data?.url) {
        const popup = window.open(data.url, "StripeConnectOnboarding", "width=650,height=850,scrollbars=yes");
        if (!popup || popup.closed || typeof popup.closed === "undefined") {
          window.location.href = data.url;
        }
      }
    },
    onError: (err) => {
      alert(`Error al generar enlace de Stripe: ${err.message}`);
    },
  });

  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"bunzy" | "official" | "customers" | "support" | "notices">("bunzy");
  // H-CHAT-TRUTH: la apertura ya NO escribe en localStorage — el visto bueno
  // vive en la DB (mutation markRead del server).
  const [activeCustomerChat, setActiveCustomerChat] = useState<string | null>(null);
  const [chatReply, setChatReply] = useState("");

  // Bunzy Co-Pilot conversation state
  const [bunzyInput, setBunzyInput] = useState("");
  const [bunzyMessages, setBunzyMessages] = useState<Array<{ role: "assistant" | "user"; text: string; modelUsed?: string }>>([
    {
      role: "assistant",
      text: "¡Hola! 🐰 Soy Bunzy Co-Pilot. Estoy conectado a los datos en vivo de tu sucursal (caja, ventas y lealtad). ¿En qué te puedo asesorar hoy?",
    },
  ]);

  // Accesos directos: /?chat=support abre Soporte; /?chat=bunzy&ask=... abre
  // el Co-Pilot con la pregunta prellenada; también acepta official/customers/notices.
  // Se re-evalúa al cambiar de ruta para funcionar desde enlaces internos (p. ej. Academy).
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const chat = params.get("chat");
      if (chat === "support" || chat === "bunzy" || chat === "official" || chat === "customers" || chat === "notices") {
        setChatDrawerOpen(true);
        setDrawerTab(chat);
        if (chat !== "support") setActiveCustomerChat(null);
      }
      const ask = params.get("ask");
      if (ask) setBunzyInput(ask.slice(0, 600));
    } catch {
      /* sin window (SSR) */
    }
  }, [pathname]);

  const [branchId, setBranchId] = useState("b1");
  const [twoFaChecked, setTwoFaChecked] = useState(false);
  const [isTablet, setIsTablet] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const utils = trpc.useUtils();
  const { data: inAppNotifications, refetch: refetchInApp } = trpc.inAppNotifications.list.useQuery(undefined, {
    refetchInterval: 60_000,
    retry: false,
  });
  const markNotificationRead = trpc.inAppNotifications.markRead.useMutation({
    onSuccess: () => void refetchInApp(),
  });
  const noticesUnread = (inAppNotifications ?? []).filter((n) => !n.isRead).length;

  // Detect breakpoint on mount and resize
  useEffect(() => {
    const checkTablet = () => {
      const tablet = window.innerWidth < 1024;
      setIsTablet(tablet);
      // Auto-collapse sidebar when on tablet
      if (tablet) setIsCollapsed(true);
    };
    checkTablet();
    window.addEventListener("resize", checkTablet);
    return () => window.removeEventListener("resize", checkTablet);
  }, []);

  // Auto-close drawer on navigation (tablet)
  useEffect(() => {
    if (isTablet) setIsCollapsed((prev) => (prev ? prev : true));
  }, [pathname, isTablet]);

  const { data: twoFa, isFetched } = trpc.totp.checkRequirement.useQuery(undefined, {
    retry: false,
    enabled: !twoFaChecked && pathname !== "/auth/2fa",
  });

  const { data: branches } = trpc.admin.getBranches.useQuery(undefined, {
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const { data: profile } = trpc.admin.getProfile.useQuery(undefined, {
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const { data: readinessData, refetch: refetchReadiness } = trpc.admin.getReadiness.useQuery(undefined, {
    retry: false,
    staleTime: 30 * 1000,
  });
  const [localScannerPaired, setLocalScannerPaired] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem("rabbitty_scanner_paired_b1") === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`rabbitty_scanner_paired_${branchId}`);
      const isPaired = saved === "1";
      setLocalScannerPaired((prev) => (prev === isPaired ? prev : isPaired));
    } catch {
      setLocalScannerPaired(false);
    }
  }, [branchId]);

  const isScannerPaired = Boolean(readinessData?.scannerPaired) || localScannerPaired;

  const {
    data: conversations,
    isLoading: conversationsLoading,
    refetch: refetchConversations,
  } = trpc.customerChat.listConversations.useQuery(undefined, {
    refetchInterval: chatDrawerOpen ? 8000 : 12000,
    retry: false,
  });

  // ── H-CHAT-TRUTH: badge por conversación desde DB (listConversations.unread) ──
  // Antes: contadores en localStorage por dispositivo — no era fuente de verdad
  // (una Mac y un iPad veían "vistos" distintos). El server ahora pondera
  // los mensajes del cliente con readAt NULL.
  const chatconvsWithUnread = (conversations || []).filter(
    (c: { unread?: number | null }) => Number(c?.unread ?? 0) > 0
  );
  const totalChatUnread = chatconvsWithUnread.reduce(
    (acc: number, c: { unread?: number | null }) => acc + Number(c.unread || 0),
    0
  );

  // ── Canal oficial Bunzy vs clientes ──
  const officialConversations = (conversations || []).filter(
    (c: { isOfficial?: boolean }) => c.isOfficial === true,
  );
  const supportConversations = (conversations || []).filter(
    (c: { isSupport?: boolean }) => c.isSupport === true,
  );
  const customerConversations = (conversations || []).filter(
    (c: { isOfficial?: boolean; isSupport?: boolean }) => c.isOfficial !== true && c.isSupport !== true,
  );
  const officialUnread = officialConversations.reduce(
    (acc: number, c: { unread?: number | null }) => acc + Number(c.unread || 0),
    0,
  );
  const customerUnread = customerConversations.reduce(
    (acc: number, c: { unread?: number | null }) => acc + Number(c.unread || 0),
    0,
  );
  const supportUnread = supportConversations.reduce(
    (acc: number, c: { unread?: number | null }) => acc + Number(c.unread || 0),
    0,
  );
  const activeIsOfficial = officialConversations.some((c) => c.id === activeCustomerChat);
  const activeIsSupport = supportConversations.some((c) => c.id === activeCustomerChat);

  // ── Aviso de mensaje NUEVO de cliente ──
  // El panel tenía badge pero sin aviso: si no lo mirabas, no te enterabas.
  // Se dispara SOLO cuando el contador SUBE (no en cada poll) y una vez por
  // ráfaga: toast + tono corto + notificación del sistema si hay permiso.
  const prevChatUnreadRef = useRef(totalChatUnread);
  useEffect(() => {
    const prev = prevChatUnreadRef.current;
    prevChatUnreadRef.current = totalChatUnread;
    if (totalChatUnread <= prev) return;

    const nuevos = totalChatUnread - prev;
    toast.info(nuevos === 1 ? "💬 Nuevo mensaje de un cliente" : `💬 ${nuevos} mensajes nuevos de clientes`);

    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) {
        const ctx = new Ctor();
        [880, 1180].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.value = freq;
          const start = ctx.currentTime + i * 0.14;
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
          osc.connect(gain).connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.14);
        });
        setTimeout(() => ctx.close().catch(() => {}), 1200);
      }
    } catch { /* audio bloqueado */ }

    try {
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification("Rabbitty · Nuevo mensaje", {
          body: nuevos === 1 ? "Un cliente te escribió" : `${nuevos} mensajes nuevos de clientes`,
          tag: "rabbitty-chat",
        });
      }
    } catch { /* sin permiso */ }
  }, [totalChatUnread]);

  const markChatRead = trpc.customerChat.markRead.useMutation({
    onSuccess: () => {
      refetchConversations();
    },
  });

  const openChat = (c: { id: string; unread?: number }) => {
    setActiveCustomerChat(c.id);
    if (Number(c.unread ?? 0) > 0) markChatRead.mutate({ conversationId: c.id });
  };

  const {
    data: thread,
    isLoading: threadLoading,
    refetch: refetchThread,
  } = trpc.customerChat.getMessages.useQuery(
    { conversationId: activeCustomerChat ?? "" },
    {
      enabled: !!activeCustomerChat,
      refetchInterval: activeCustomerChat ? 5000 : false,
      retry: false,
    }
  );

  // Mientras el drawer está abierto, cada hilo nuevo también se marca leído
  // (readAt en DB) — el cliente móvil ve el ✓✓ del negocio al momento.
  useEffect(() => {
    if (!activeCustomerChat || !thread?.messages?.length) return;
    const viewerId = (thread as { viewerSenderId?: string }).viewerSenderId ?? thread.businessId;
    const unseen = (thread.messages as Array<{ senderId?: string; readAt?: string | null }>)
      .filter((m) => m.senderId !== viewerId && !m.readAt).length;
    if (unseen > 0) markChatRead.mutate({ conversationId: activeCustomerChat });
  }, [thread, activeCustomerChat, markChatRead]);

  // ── Soporte 1:1: el hilo del negocio se crea al abrir la pestaña ──
  const { data: myBusinesses } = trpc.customerChat.myBusinesses.useQuery(undefined, {
    retry: false,
    staleTime: 5 * 60_000,
  });
  const [supportBusinessId, setSupportBusinessId] = useState<string | null>(null);
  const supportBizId = supportBusinessId ?? myBusinesses?.[0]?.id ?? null;

  const ensureSupport = trpc.customerChat.ensureSupportConversation.useMutation({
    onSuccess: () => refetchConversations(),
  });
  useEffect(() => {
    if (drawerTab !== "support") return;
    if (!supportBizId) return;
    // Si ya hay hilo para ESTE negocio, no se crea otro.
    const hasThread = supportConversations.some(
      (c: { businessName?: string }) => c.businessName === myBusinesses?.find((b) => b.id === supportBizId)?.name,
    );
    if (hasThread) return;
    if (ensureSupport.isPending) return;
    ensureSupport.mutate({ businessId: supportBizId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerTab, supportBizId, supportConversations.length, myBusinesses]);

  const sendMessage = trpc.customerChat.sendMessage.useMutation({
    onSuccess: () => {
      setChatReply("");
      refetchThread();
      refetchConversations();
    },
  });

  const bunzyChat = trpc.bunzy.chat.useMutation({
    onSuccess: (res) => {
      setBunzyMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.reply,
          modelUsed: res.metadata?.modelUsed,
        },
      ]);
    },
    onError: (err) => {
      const isSecurityReject = err.message.includes("políticas de seguridad");
      setBunzyMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: isSecurityReject
            ? "⚠️ Tu consulta no pudo ser procesada por contener términos no permitidos o exceder el límite de seguridad."
            : "⚠️ En este momento no pude conectar con el asistente. Por favor intenta de nuevo en unos segundos.",
        },
      ]);
    },
  });

  useEffect(() => {
    if (branches && branches.length > 0) {
      const saved = typeof window !== "undefined" ? localStorage.getItem("activeBranchId") : null;
      const savedBranch = saved ? branches.find((b) => b.id === saved) : null;

      if (branchId === "b1" && savedBranch) {
        setBranchId((prev) => (prev === savedBranch.id ? prev : savedBranch.id));
        return;
      }

      const currentValid = branches.some((b) => b.id === branchId);
      if (!currentValid || branchId === "b1") {
        const prodBranch =
          branches.find(
            (b) =>
              !b.name.toLowerCase().includes("sandbox") &&
              !b.name.toLowerCase().includes("entrenamiento")
          ) || branches[0]!;
        setBranchId((prev) => (prev === prodBranch.id ? prev : prodBranch.id));
        if (typeof window !== "undefined") {
          localStorage.setItem("activeBranchId", prodBranch.id);
        }
      }
    }
  }, [branches, branchId]);

  useEffect(() => {
    if (isFetched && !twoFaChecked) {
      if (twoFa?.requireTotpForLogin) {
        router.replace("/auth/2fa");
      }
      setTwoFaChecked((prev) => (prev ? prev : true));
    }
  }, [isFetched, twoFa, twoFaChecked, router]);

  useEffect(() => {
    if (profile) {
      if (profile.role === "CASHIER" && !pathname.startsWith("/pos")) {
        router.replace("/pos");
      } else if (profile.role === "WAITER" && !pathname.startsWith("/pos")) {
        router.replace("/pos");
      } else if (profile.role === "KITCHEN" && !pathname.startsWith("/kitchen")) {
        router.replace("/kitchen");
      }
    }
  }, [profile, pathname, router]);

  const sidebarOpen = !isCollapsed;

  return (
    <BranchContext.Provider value={{ branchId, setBranchId }}>
      <SidebarContext.Provider value={{ isCollapsed, setIsCollapsed }}>
        <div className="relative flex h-screen w-full overflow-hidden bg-black text-(--text-primary)">
          {/* ── Chip: Vista Tenant activa (impersonación God) ── */}
          <ImpersonationChip />
          {/* Neon Glow Accents */}
          <div className="absolute top-[-10%] right-[-10%] h-125 w-125 rounded-full bg-pink-500/10 blur-[120px] pointer-events-none" />
          <div className="absolute bottom-[-10%] left-[-10%] h-125 w-125 rounded-full bg-purple-500/10 blur-[120px] pointer-events-none" />
          <div className="absolute top-[30%] left-[20%] h-75 w-75 rounded-full bg-blue-500/5 blur-[100px] pointer-events-none" />

          {/*
            SIDEBAR STRATEGY:
            - Desktop (≥1024px): inline flex, pushes main content, can collapse to icon-only
            - Tablet/Phone (<1024px): fixed overlay drawer, floats over content
          */}

          {/* Tablet/Phone: overlay drawer mode */}
          {isTablet ? (
            <>
              {/* Backdrop */}
              {sidebarOpen && (
                <div
                  className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm transition-opacity"
                  onClick={() => setIsCollapsed(true)}
                />
              )}
              {/* Drawer */}
              <div
                className={`fixed inset-y-0 left-0 z-50 transition-transform duration-300 ease-in-out ${
                  sidebarOpen ? "translate-x-0" : "-translate-x-full"
                }`}
              >
                <AdminSidebar />
              </div>
            </>
          ) : (
            /* Desktop: inline sidebar */
            <AdminSidebar />
          )}

          {/* Main Layout Area — always fills full width on tablet */}
          <div className="relative z-10 flex flex-col h-screen overflow-hidden min-w-0 w-full">
            {/* Executive Top Bar */}
            <SandboxBanner />
            <header className="flex h-14 lg:h-16 items-center justify-between border-b border-white/5 bg-black/40 backdrop-blur-xl px-3 sm:px-5 lg:px-8 z-10 gap-2 shrink-0">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                {/* Hamburger — shown on tablet, hidden on desktop */}
                <button
                  onClick={() => setIsCollapsed(!isCollapsed)}
                  className="lg:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-gray-400 hover:bg-pink-500/20 hover:text-pink-400 shrink-0 transition-all cursor-pointer"
                  aria-label="Abrir menú de navegación"
                >
                  {sidebarOpen ? (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  ) : (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                    </svg>
                  )}
                </button>
                <CommandMenu />
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-3 shrink-0">
                <button
                  onClick={() => setChatDrawerOpen(true)}
                  className="relative flex items-center gap-1.5 sm:gap-2 rounded-xl bg-pink-500/15 px-3 py-2 text-xs font-black text-pink-400 hover:bg-pink-500/25 active:scale-95 transition-all border border-pink-500/30 cursor-pointer shadow-[0_0_15px_rgba(236,72,153,0.15)]"
                  title="Bunzy Co-Pilot & Chats de Clientes"
                >
                  <span className="text-sm">🐰</span>
                  <span className="font-extrabold tracking-wide">Bunzy</span>
                  {totalChatUnread + noticesUnread > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-pink-500 px-1 text-[10px] font-black text-white shadow-lg z-10">
                      {totalChatUnread + noticesUnread}
                    </span>
                  )}
                  {totalChatUnread + noticesUnread > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-pink-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-pink-500"></span>
                    </span>
                  )}
                </button>
                <ReadinessBar />
                {!isScannerPaired && (
                  <button
                    onClick={() => setPairModalOpen(true)}
                    className="flex items-center gap-1.5 sm:gap-2 rounded-xl bg-pink-500/10 px-2.5 sm:px-3 py-2 text-xs font-bold text-pink-400 hover:bg-pink-500/20 active:scale-95 transition-all border border-pink-500/20 cursor-pointer"
                    title="Vincular teléfono móvil como terminal de escaneo"
                  >
                    <Smartphone className="h-4 w-4 shrink-0 text-pink-400" />
                    <span className="hidden lg:inline whitespace-nowrap">Vincular</span>
                  </button>
                )}
                <Link
                  href="/pos"
                  // Siempre en la MISMA app/ventana: abrir una pestaña nueva
                  // perdía el contexto nativo y la impresora Bluetooth.
                  className="flex items-center gap-1.5 sm:gap-2 rounded-xl bg-cyan-500/10 px-2.5 sm:px-3 py-2 text-xs font-bold text-cyan-400 hover:bg-cyan-500/20 active:scale-95 transition-all border border-cyan-500/20"
                >
                  <TerminalSquare className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline whitespace-nowrap">POS</span>
                </Link>
                <Link
                  href="/kiosk"
                  target={isNativeApp ? undefined : "_blank"}
                  rel={isNativeApp ? undefined : "noopener noreferrer"}
                  className="flex items-center gap-1.5 sm:gap-2 rounded-xl bg-purple-500/10 px-2.5 sm:px-3 py-2 text-xs font-bold text-purple-400 hover:bg-purple-500/20 active:scale-95 transition-all border border-purple-500/20"
                >
                  <TabletSmartphone className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline whitespace-nowrap">Kiosko</span>
                </Link>
                <div className="w-px h-6 bg-white/10 mx-0.5 hidden sm:block" />
                <button
                  onClick={async () => {
                    if (isRefreshing) return;
                    setIsRefreshing(true);
                    try {
                      await utils.invalidate();
                      router.refresh();
                    } finally {
                      setTimeout(() => setIsRefreshing(false), 600);
                    }
                  }}
                  disabled={isRefreshing}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 border border-white/10 text-gray-400 hover:text-white hover:bg-white/10 active:scale-90 transition-all cursor-pointer shrink-0 disabled:opacity-50"
                  title="Refrescar datos (Mac / iPad / Web)"
                  aria-label="Refrescar datos"
                >
                  <RotateCw className={`h-4 w-4 transition-transform ${isRefreshing ? "animate-spin text-pink-400" : ""}`} />
                </button>
                <BranchSelector />
              </div>
            </header>

            {/* Scrollable Content View */}
            <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5 lg:p-8">
              <div className="mx-auto max-w-7xl w-full min-w-0">
                <EnableNotificationsBanner />
                {children}
              </div>
            </main>

            {/* Slide-over Customer Chat Drawer (B2C) */}
            {chatDrawerOpen && (
              <div className="fixed inset-0 z-50 flex justify-end">
                {/* Backdrop */}
                <div 
                  className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
                  onClick={() => setChatDrawerOpen(false)}
                />

                {/* Panel lateral */}
                <aside className="relative z-50 w-full max-w-md h-full bg-[#111113] border-l border-white/10 flex flex-col shadow-2xl animate-in slide-in-from-right duration-300">
                  {/* Header con tabs */}
                  <div className="p-4 border-b border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-pink-500/20 border border-pink-500/40 flex items-center justify-center text-sm shadow-[0_0_12px_rgba(236,72,153,0.3)]">
                          🐰
                        </div>
                        <div>
                          <h3 className="text-sm font-black text-white m-0">Bunzy Workspace</h3>
                          <p className="text-[11px] text-gray-400 m-0">Co-Pilot, canal oficial y mensajería B2C</p>
                        </div>
                      </div>
                      <button
                        onClick={() => setChatDrawerOpen(false)}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors border-0 bg-transparent cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {/* Sub-tabs Bunzy Co-Pilot vs Chats Clientes */}
                    <div className="grid grid-cols-5 p-1 bg-black/60 rounded-xl border border-white/10 gap-1">
                      <button
                        onClick={() => {
                          setDrawerTab("bunzy");
                          setActiveCustomerChat(null);
                        }}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer ${
                          drawerTab === "bunzy"
                            ? "bg-pink-500 text-white shadow-md shadow-pink-500/25"
                            : "text-gray-400 hover:text-white"
                        }`}
                      >
                        <Sparkles size={12} /> Co-Pilot
                      </button>
                      <button
                        onClick={() => {
                          setDrawerTab("official");
                          setActiveCustomerChat(null);
                        }}
                        className={`relative py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer ${
                          drawerTab === "official"
                            ? "bg-pink-500 text-white shadow-md shadow-pink-500/25"
                            : "text-gray-400 hover:text-white"
                        }`}
                      >
                        <Megaphone size={12} /> Bunzy
                        {officialUnread > 0 && (
                          <span className="absolute -right-0.5 -top-1 rounded-full bg-[#E91E63] px-1.5 py-0.5 text-[8px] font-black text-white">
                            {officialUnread}
                          </span>
                        )}
                      </button>
                      <button
                        onClick={() => {
                          setDrawerTab("customers");
                          setActiveCustomerChat(null);
                        }}
                        className={`relative py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer ${
                          drawerTab === "customers"
                            ? "bg-pink-500 text-white shadow-md shadow-pink-500/25"
                            : "text-gray-400 hover:text-white"
                        }`}
                      >
                        <MessageSquare size={12} /> Clientes
                        {customerUnread > 0 && (
                          <span className="absolute -right-0.5 -top-1 rounded-full bg-[#E91E63] px-1.5 py-0.5 text-[8px] font-black text-white">
                            {customerUnread}
                          </span>
                        )}
                      </button>
                      <button
                        onClick={() => {
                          setDrawerTab("support");
                          setActiveCustomerChat(null);
                        }}
                        className={`relative py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer ${
                          drawerTab === "support"
                            ? "bg-cyan-500 text-white shadow-md shadow-cyan-500/25"
                            : "text-gray-400 hover:text-white"
                        }`}
                      >
                        <LifeBuoy size={12} /> Soporte
                        {supportUnread > 0 && (
                          <span className="absolute -right-0.5 -top-1 rounded-full bg-cyan-500 px-1.5 py-0.5 text-[8px] font-black text-white">
                            {supportUnread}
                          </span>
                        )}
                      </button>
                      <button
                        onClick={() => {
                          setDrawerTab("notices");
                          setActiveCustomerChat(null);
                        }}
                        className={`relative py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer ${
                          drawerTab === "notices"
                            ? "bg-amber-500 text-white shadow-md shadow-amber-500/25"
                            : "text-gray-400 hover:text-white"
                        }`}
                      >
                        <Bell size={12} /> Avisos
                        {noticesUnread > 0 && (
                          <span className="absolute -right-0.5 -top-1 rounded-full bg-amber-500 px-1.5 py-0.5 text-[8px] font-black text-white">
                            {noticesUnread}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {drawerTab === "notices" && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <p className="m-0 text-xs font-black uppercase tracking-wider text-amber-300">Avisos para ti</p>
                          {noticesUnread > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                for (const n of (inAppNotifications ?? []).filter((x) => !x.isRead)) {
                                  markNotificationRead.mutate({ id: n.id });
                                }
                              }}
                              className="border-0 bg-transparent p-0 text-[10px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                            >
                              Marcar todas leídas
                            </button>
                          )}
                        </div>
                        {(!inAppNotifications || inAppNotifications.length === 0) && (
                          <p className="m-0 text-xs text-gray-500">Sin avisos por ahora.</p>
                        )}
                        {(inAppNotifications ?? []).map((n) => (
                          <div
                            key={n.id}
                            className={`rounded-2xl border p-3 ${n.isRead ? "border-white/10 bg-white/[0.03]" : "border-amber-400/40 bg-amber-500/10"}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="m-0 text-xs font-black text-white">{n.title}</p>
                                <p className="m-0 mt-1 whitespace-pre-line text-[11px] leading-relaxed text-gray-300">{n.message}</p>
                                <p className="m-0 mt-1 text-[9px] text-gray-500">
                                  {new Date(n.createdAt ?? Date.now()).toLocaleDateString("es-MX", { day: "2-digit", month: "short" })}
                                </p>
                              </div>
                              {!n.isRead && (
                                <button
                                  type="button"
                                  onClick={() => markNotificationRead.mutate({ id: n.id })}
                                  className="shrink-0 rounded-lg bg-white/10 px-2 py-1 text-[9px] font-bold text-white hover:bg-white/20 cursor-pointer border-0"
                                >
                                  Entendido
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {drawerTab === "bunzy" && (
                      <div className="flex flex-col h-full justify-between space-y-4">
                        <div className="flex justify-end">
                          <Link
                            href="/settings/bunzy"
                            className="text-[10px] font-bold text-pink-300 hover:text-pink-200"
                          >
                            Preferencias de Bunzy Connect →
                          </Link>
                        </div>
                        <div className="space-y-3">
                          {bunzyMessages.map((msg, i) => (
                            <div
                              key={i}
                              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                            >
                              <div
                                className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                                  msg.role === "user"
                                    ? "bg-pink-600 text-white"
                                    : "bg-white/5 text-gray-200 border border-white/10"
                                }`}
                              >
                                {msg.role === "assistant" && (
                                  <div className="flex items-center justify-between mb-1 gap-2">
                                    <span className="text-[10px] font-black uppercase text-pink-400 block">
                                      🐰 Bunzy Co-Pilot
                                    </span>
                                    {msg.modelUsed && (
                                      <span className="text-[9px] font-mono text-gray-500 bg-white/5 px-1.5 py-0.5 rounded border border-white/5">
                                        {msg.modelUsed}
                                      </span>
                                    )}
                                  </div>
                                )}
                                <div className="m-0 whitespace-pre-wrap">
                                  <BunzyLinkified text={msg.text} onNavigate={() => setChatDrawerOpen(false)} />
                                </div>
                              </div>
                            </div>
                          ))}
                          {bunzyChat.isPending && (
                            <div className="flex justify-start">
                              <div className="rounded-2xl px-4 py-2.5 text-xs bg-white/5 border border-pink-500/30 text-pink-300 flex items-center gap-2">
                                <Sparkles className="w-3.5 h-3.5 animate-spin text-pink-400" />
                                <span>Bunzy está analizando los datos de tu sucursal...</span>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Quick Navigation Chips to Real Tools */}
                        <div className="pt-3 border-t border-white/10 space-y-2">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2">Herramientas Operativas Activas:</p>
                          <div className="grid grid-cols-1 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const origin = typeof window !== "undefined" ? window.location.origin : "https://admin.rabbitty.me";
                                createStripeLink.mutate({
                                  branchId: branchId || undefined,
                                  refreshUrl: `${origin}/settings/stripe-callback?status=refresh`,
                                  returnUrl: `${origin}/settings/stripe-callback?status=success`,
                                });
                              }}
                              disabled={createStripeLink.isPending}
                              className="px-3 py-2 rounded-xl bg-linear-to-r from-pink-500/20 to-purple-500/20 hover:from-pink-500/30 hover:to-purple-500/30 text-white border border-pink-500/30 text-xs font-bold transition-all flex items-center justify-between cursor-pointer"
                            >
                              <span className="flex items-center gap-1.5">
                                <CreditCard size={13} className="text-pink-400" />
                                <span>{createStripeLink.isPending ? "Generando link..." : "💳 Conectar Stripe & Pagos en Mesa"}</span>
                              </span>
                              <span className="text-[10px] text-pink-400 font-mono">Conectar →</span>
                            </button>
                            <Link
                              href="/reports/audit"
                              onClick={() => setChatDrawerOpen(false)}
                              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 text-xs font-bold transition-all flex items-center justify-between no-underline"
                            >
                              <span>🧾 Cuadre de Caja & Auditoría</span>
                              <span className="text-[10px] text-pink-400 font-mono">Verificado →</span>
                            </Link>
                            <Link
                              href="/marketing/campaigns"
                              onClick={() => setChatDrawerOpen(false)}
                              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 text-xs font-bold transition-all flex items-center justify-between no-underline"
                            >
                              <span>📍 Radar de Proximidad & Bunz&apos;in</span>
                              <span className="text-[10px] text-emerald-400 font-mono">Abrir →</span>
                            </Link>
                            <Link
                              href="/marketing/mood"
                              onClick={() => setChatDrawerOpen(false)}
                              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 text-xs font-bold transition-all flex items-center justify-between no-underline"
                            >
                              <span>✨ Rabbitty Mood Telemetría</span>
                              <span className="text-[10px] text-purple-400 font-mono">En Vivo →</span>
                            </Link>
                          </div>
                        </div>

                        {/* Guías y documentación */}
                        <div className="pt-3 border-t border-white/10 space-y-2">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2">Guías y documentación:</p>
                          <div className="grid grid-cols-2 gap-2">
                            <Link
                              href="/academy"
                              onClick={() => setChatDrawerOpen(false)}
                              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 text-xs font-bold text-center no-underline"
                            >
                              📘 Academy
                            </Link>
                            <Link
                              href="/operations-manual"
                              onClick={() => setChatDrawerOpen(false)}
                              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 text-xs font-bold text-center no-underline"
                            >
                              🧾 Manual operativo
                            </Link>
                            <Link
                              href="/academy?guide=mapa-admin"
                              onClick={() => setChatDrawerOpen(false)}
                              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 text-xs font-bold text-center no-underline"
                            >
                              🗺️ Mapa del admin
                            </Link>
                            <a
                              href="https://app.rabbitty.me/support/docs"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 text-xs font-bold text-center no-underline"
                            >
                              📚 Docs de la app
                            </a>
                          </div>
                        </div>
                      </div>
                    )}

                    {drawerTab === "official" && !activeCustomerChat && (
                      <>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-rose-400 text-sm">
                              🐰
                            </div>
                            <div>
                              <p className="m-0 text-xs font-black text-white">Bunzy</p>
                              <p className="m-0 text-[9px] font-bold uppercase tracking-wider text-pink-300">Canal oficial</p>
                            </div>
                          </div>
                          <Link href="/settings/bunzy" className="text-[10px] font-bold text-pink-300 hover:text-pink-200">
                            Preferencias →
                          </Link>
                        </div>

                        {conversationsLoading && (
                          <p className="text-xs text-gray-400 text-center py-6">Cargando actualizaciones…</p>
                        )}
                        {!conversationsLoading && officialConversations.length === 0 && (
                          <div className="text-center py-10 px-4">
                            <p className="text-xs text-gray-400 m-0">Aún no tienes actualizaciones de Bunzy.</p>
                            <p className="text-[11px] text-gray-500 mt-2 m-0">
                              Aquí llegarán las novedades, tips y avisos de Rabbitty para tu negocio.
                            </p>
                          </div>
                        )}
                        {officialConversations.map((conv) => {
                          const convWithUnread = conv as { id: string; unread?: number | null; lastMessageAt?: string | null; lastMessage?: string | null };
                          const unreadCount = Number(convWithUnread.unread ?? 0);
                          return (
                            <div
                              key={conv.id}
                              onClick={() => openChat(conv)}
                              className="p-3.5 rounded-2xl bg-pink-500/5 border border-pink-500/25 hover:border-pink-500/50 transition-all cursor-pointer"
                            >
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-xs font-bold text-white flex items-center gap-2">
                                  Bunzy · Oficial
                                  {unreadCount > 0 && (
                                    <span className="text-[9px] font-black text-white bg-[#E91E63] rounded-full px-1.5 py-0.5 min-w-4 text-center">
                                      {unreadCount}
                                    </span>
                                  )}
                                </span>
                                <span className="text-[10px] text-gray-500">
                                  {conv.lastMessageAt ? new Date(conv.lastMessageAt).toLocaleString("es-MX", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                                </span>
                              </div>
                              <p className="text-xs text-gray-300 m-0 line-clamp-2">{conv.lastMessage || "Sin mensajes"}</p>
                            </div>
                          );
                        })}
                      </>
                    )}

                    {drawerTab === "customers" && !activeCustomerChat && (
                      <>
                        {conversationsLoading && (
                          <p className="text-xs text-gray-400 text-center py-6">Cargando conversaciones…</p>
                        )}
                        {!conversationsLoading && customerConversations.length === 0 && (
                          <div className="text-center py-10 px-4">
                            <p className="text-xs text-gray-400 m-0">
                              Aún no hay mensajes de clientes.
                            </p>
                            <p className="text-[11px] text-gray-500 mt-2 m-0">
                              Cuando un usuario te escriba desde la MiniApp, aparecerá aquí.
                            </p>
                          </div>
                        )}
                        {customerConversations.map((conv) => {
                          const convWithUnread = conv as { id: string; customerName?: string; unread?: number | null; lastMessageAt?: string | null; businessName?: string; lastMessage?: string | null };
                          const unreadCount = Number(convWithUnread.unread ?? 0);
                          return (
                            <div
                              key={conv.id}
                              onClick={() => openChat(conv)}
                              className="p-3.5 rounded-2xl bg-white/3 border border-white/10 hover:border-pink-500/40 transition-all cursor-pointer"
                            >
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-xs font-bold text-white flex items-center gap-2">
                                  {conv.customerName}
                                  {unreadCount > 0 && (
                                    <span className="text-[9px] font-black text-white bg-[#E91E63] rounded-full px-1.5 py-0.5 min-w-4 text-center">
                                      {unreadCount}
                                    </span>
                                  )}
                                </span>
                                <span className="text-[10px] text-gray-500">
                                  {conv.lastMessageAt ? new Date(conv.lastMessageAt).toLocaleString("es-MX", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                                </span>
                              </div>
                              <p className="text-[10px] text-pink-400 mb-1 m-0">{conv.businessName}</p>
                              <p className="text-xs text-gray-300 m-0 line-clamp-2">{conv.lastMessage || "Sin mensajes"}</p>
                            </div>
                          );
                        })}
                      </>
                    )}

                    {drawerTab === "support" && !activeCustomerChat && (
                      <>
                        {(myBusinesses?.length ?? 0) > 1 && (
                          <select
                            value={supportBizId ?? ""}
                            onChange={(e) => setSupportBusinessId(e.target.value)}
                            className="mb-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
                          >
                            {(myBusinesses ?? []).map((b) => (
                              <option key={b.id} value={b.id}>{b.name}</option>
                            ))}
                          </select>
                        )}

                        <div className="rounded-2xl border border-cyan-500/25 bg-cyan-500/10 p-3">
                          <p className="m-0 text-xs font-black text-cyan-200">🛟 Soporte Rabbitty</p>
                          <p className="m-0 mt-0.5 text-[11px] leading-relaxed text-gray-300">
                            Chat directo con el equipo. Un hilo por negocio: aquí ves tu
                            historial y el contexto de tu cuenta.
                          </p>
                        </div>

                        {conversationsLoading && (
                          <p className="text-xs text-gray-400 text-center py-6">Abriendo soporte…</p>
                        )}

                        {!conversationsLoading && supportConversations.length === 0 && (
                          <div className="text-center py-8 px-4">
                            <p className="text-xs text-gray-400 m-0">
                              {ensureSupport.isPending ? "Abriendo tu hilo de soporte…" : "Preparando soporte…"}
                            </p>
                          </div>
                        )}

                        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                          <p className="m-0 text-[9px] font-black uppercase tracking-wider text-gray-400">
                            Guías rápidas
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <Link href="/academy" className="rounded-lg bg-white/5 px-2 py-1 text-[10px] font-bold text-gray-200 no-underline hover:bg-white/10">
                              Guías del panel
                            </Link>
                            <Link href="/operations-manual" className="rounded-lg bg-white/5 px-2 py-1 text-[10px] font-bold text-gray-200 no-underline hover:bg-white/10">
                              Manual de caja
                            </Link>
                            <button
                              type="button"
                              onClick={() => { setDrawerTab("bunzy"); }}
                              className="rounded-lg bg-white/5 px-2 py-1 text-[10px] font-bold text-gray-200 hover:bg-white/10"
                            >
                              Preguntar a Bunzy
                            </button>
                          </div>
                        </div>

                        {supportConversations.map((conv) => {
                          const convWithUnread = conv as { id: string; unread?: number | null; lastMessageAt?: string | null; lastMessage?: string | null; supportStatus?: string | null };
                          const unreadCount = Number(convWithUnread.unread ?? 0);
                          const status = convWithUnread.supportStatus;
                          return (
                            <div
                              key={conv.id}
                              onClick={() => openChat(conv)}
                              className="p-3.5 rounded-2xl bg-cyan-500/5 border border-cyan-500/25 hover:border-cyan-400/50 transition-all cursor-pointer"
                            >
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-xs font-bold text-white flex items-center gap-2">
                                  Soporte Rabbitty
                                  {status && (
                                    <span className={`rounded-full px-1.5 py-0.5 text-[8px] font-black uppercase ${
                                      status === "RESOLVED"
                                        ? "bg-emerald-500/15 text-emerald-300"
                                        : status === "PENDING"
                                        ? "bg-amber-500/15 text-amber-300"
                                        : "bg-cyan-500/15 text-cyan-300"
                                    }`}>
                                      {status === "RESOLVED" ? "Resuelto" : status === "PENDING" ? "Respondido" : "Abierto"}
                                    </span>
                                  )}
                                  {unreadCount > 0 && (
                                    <span className="text-[9px] font-black text-white bg-cyan-500 rounded-full px-1.5 py-0.5 min-w-4 text-center">
                                      {unreadCount}
                                    </span>
                                  )}
                                </span>
                                <span className="text-[10px] text-gray-500">
                                  {conv.lastMessageAt ? new Date(conv.lastMessageAt).toLocaleString("es-MX", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                                </span>
                              </div>
                              <p className="text-xs text-gray-300 m-0 line-clamp-2">{conv.lastMessage || "Escríbenos: te responde una persona."}</p>
                            </div>
                          );
                        })}
                      </>
                    )}

                    {activeCustomerChat && (
                      <>
                        <button
                          onClick={() => {
                            setActiveCustomerChat(null);
                            setChatReply("");
                          }}
                          className="text-[11px] text-gray-400 hover:text-white bg-transparent border-0 cursor-pointer p-0 mb-2"
                        >
                          ← Volver a conversaciones
                        </button>

                        {activeIsSupport && (
                          <div className="mb-3 rounded-2xl border border-cyan-500/25 bg-cyan-500/10 p-3">
                            <p className="m-0 text-[10px] font-black uppercase tracking-wider text-cyan-300">
                              Soporte Rabbitty
                            </p>
                            <p className="m-0 mt-0.5 text-[11px] leading-relaxed text-gray-300">
                              Escribes como el equipo. El afiliado recibe la respuesta en
                              su app y en este mismo hilo.
                            </p>
                          </div>
                        )}

                        {activeIsOfficial && (
                          <div className="mb-3 rounded-2xl border border-pink-500/25 bg-pink-500/10 p-3">
                            <p className="m-0 text-[10px] font-black uppercase tracking-wider text-pink-300">
                              Bunzy · Canal oficial
                            </p>
                            <p className="m-0 mt-0.5 text-[11px] leading-relaxed text-gray-300">
                              Actualizaciones, tips y avisos de Rabbitty para tu negocio.
                            </p>
                            <Link href="/settings/bunzy" className="mt-1 inline-block text-[10px] font-bold text-pink-300 hover:text-pink-200">
                              Preferencias →
                            </Link>
                          </div>
                        )}

                        {threadLoading && (
                          <p className="text-xs text-gray-400 text-center py-6">Cargando mensajes…</p>
                        )}

                        {thread?.messages.map((msg) => {
                          if (msg.type === 'BUNZY_UPDATE') {
                            return <BunzyUpdateCard key={msg.id} message={msg} />;
                          }
                          const viewerId = (thread as { viewerSenderId?: string }).viewerSenderId ?? thread.businessId;
                          const mine = msg.senderId === viewerId;
                          return (
                            <div key={msg.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                              <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 ${mine ? "bg-pink-600 text-white" : "bg-white/6 text-gray-100 border border-white/10"}`}>
                                <p className="text-xs m-0 whitespace-pre-wrap wrap-break-word">{msg.content}</p>
                                <span className={`text-[9px] mt-1 block ${mine ? "text-pink-100/80" : "text-gray-500"}`}>
                                  {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" }) : ""}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>

                  {/* Input Bar for Bunzy Co-Pilot */}
                  {drawerTab === "bunzy" && (
                    <div className="p-3 border-t border-white/10 bg-black/40">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Pregunta a Bunzy: caja, ventas, módulos, guías o docs..."
                          value={bunzyInput}
                          onChange={(e) => setBunzyInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && bunzyInput.trim() && !bunzyChat.isPending) {
                              const text = bunzyInput.trim();
                              setBunzyInput("");
                              setBunzyMessages((prev) => [...prev, { role: "user", text }]);
                              bunzyChat.mutate({
                                branchId,
                                message: text,
                                mode: "strategist",
                                history: bunzyMessages.slice(-4).map((m) => ({
                                  role: m.role,
                                  content: m.text,
                                })),
                              });
                            }
                          }}
                          disabled={bunzyChat.isPending}
                          className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 outline-none focus:border-pink-500 disabled:opacity-50"
                        />
                        <button
                          onClick={() => {
                            if (!bunzyInput.trim() || bunzyChat.isPending) return;
                            const text = bunzyInput.trim();
                            setBunzyInput("");
                            setBunzyMessages((prev) => [...prev, { role: "user", text }]);
                            bunzyChat.mutate({
                              branchId,
                              message: text,
                              mode: "strategist",
                              history: bunzyMessages.slice(-4).map((m) => ({
                                role: m.role,
                                content: m.text,
                              })),
                            });
                          }}
                          disabled={bunzyChat.isPending || !bunzyInput.trim()}
                          className="bg-pink-600 hover:bg-pink-500 disabled:opacity-50 text-white font-bold text-xs px-3.5 py-2 rounded-xl border-none cursor-pointer active:scale-95 transition-transform flex items-center gap-1.5"
                        >
                          <Sparkles size={12} />
                          <span>{bunzyChat.isPending ? "..." : "Consultar"}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Quick Reply Bar for Customer Chat */}
                  {(drawerTab === "customers" || drawerTab === "support") && activeCustomerChat && (
                    <div className="p-3 border-t border-white/10 bg-black/40">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder={drawerTab === "support" ? "Responder como Soporte Rabbitty…" : "Responder al cliente..."}
                          value={chatReply}
                          onChange={(e) => setChatReply(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && chatReply.trim() && !sendMessage.isPending) {
                              sendMessage.mutate({ conversationId: activeCustomerChat, content: chatReply.trim() });
                            }
                          }}
                          className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 outline-none focus:border-pink-500"
                        />
                        <button
                          onClick={() => {
                            if (!chatReply.trim() || sendMessage.isPending) return;
                            sendMessage.mutate({ conversationId: activeCustomerChat, content: chatReply.trim() });
                          }}
                          disabled={sendMessage.isPending}
                          className="bg-pink-600 hover:bg-pink-500 disabled:opacity-50 text-white font-bold text-xs px-3.5 py-2 rounded-xl border-none cursor-pointer active:scale-95 transition-transform"
                        >
                          {sendMessage.isPending ? "..." : "Enviar"}
                        </button>
                      </div>
                    </div>
                  )}
                </aside>
              </div>
            )}

            <ScannerPairModal
              isOpen={pairModalOpen}
              onClose={() => setPairModalOpen(false)}
              onLinked={() => {
                setLocalScannerPaired(true);
                try {
                  localStorage.setItem(`rabbitty_scanner_paired_${branchId}`, "1");
                } catch {}
                refetchReadiness();
              }}
            />
          </div>
        </div>
      </SidebarContext.Provider>
    </BranchContext.Provider>
  );
}

// ── Vista Tenant (impersonación God): chip persistente con salida en 1 clic ──
function ImpersonationChip() {
  const [imp, setImp] = useState<{ businessName: string; branchName?: string } | null>(null);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    fetch("/api/admin/impersonate")
      .then((r) => r.json())
      .then((d) => setImp(d?.impersonating ?? null))
      .catch(() => setImp(null));
  }, []);

  if (!imp) return null;

  const exit = async () => {
    setExiting(true);
    try {
      await fetch("/api/admin/impersonate", { method: "DELETE" });
      window.location.href = "/";
    } catch {
      setExiting(false);
    }
  };

  return (
    <div className="fixed top-2 left-1/2 -translate-x-1/2 z-60 flex items-center gap-2 px-4 py-2 rounded-full bg-linear-to-r from-rose-600 to-pink-600 text-white shadow-[0_0_30px_rgba(244,63,94,0.5)] border border-rose-400/40">
      <Eye className="h-3.5 w-3.5 shrink-0" />
      <span className="text-[11px] font-black tracking-wide truncate max-w-56">
        Vista: {imp.businessName}{imp.branchName ? ` · ${imp.branchName}` : ""}
      </span>
      <button
        type="button"
        onClick={exit}
        disabled={exiting}
        className="ml-1 px-2.5 py-0.5 rounded-full bg-white/20 hover:bg-white/30 text-[10px] font-black transition-all cursor-pointer disabled:opacity-50"
        title="Salir de la Vista Tenant y volver a God Mode"
      >
        {exiting ? "Saliendo…" : "Salir ✕"}
      </button>
    </div>
  );
}
