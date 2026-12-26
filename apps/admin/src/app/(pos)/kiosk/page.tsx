"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { trpc } from "../../../lib/trpc-client";
import { QRCodeSVG } from "qrcode.react";
import QRDiscovery from "@/components/QRDiscovery";
import { cn, useWakeLock } from "@rabbitty/ui";
import { ShoppingBag, ChevronRight, CheckCircle2, ChevronLeft, Minus, Plus, Scan, X, QrCode, Lock, KeyRound, ArrowRight } from "lucide-react";

const PLACEHOLDER_IMG = "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?q=80&w=1000&auto=format&fit=crop";
const BG_VIDEO_PLACEHOLDER = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?q=80&w=2574&auto=format&fit=crop";

export default function KioskPage() {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<any[]>([]);
  const [view, setView] = useState<"welcome" | "menu" | "checkout" | "qr_payment" | "success">("welcome");
  const [intent, setIntent] = useState<{ orderId: string; intentId: string; payUrl: string; total: number; claimToken?: string; orderLabel?: string } | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<any | null>(null);
  // Notas y alergias del comensal en el kiosko (ADR-025).
  const [itemNotes, setItemNotes] = useState("");
  const [itemAllergens, setItemAllergens] = useState<string[]>([]);
  const [itemAllergyNote, setItemAllergyNote] = useState("");
  // Extras reales del menú para el platillo abierto.
  const [itemMods, setItemMods] = useState<string[]>([]);

  const [adminPinModal, setAdminPinModal] = useState(false);
  const [adminPin, setAdminPin] = useState("");
  const [pinError, setPinError] = useState(false);
  const [showKioskQrModal, setShowKioskQrModal] = useState(false);

  // Keep screen awake (WakeLock API) for iPad / Kiosk stands
  useWakeLock();

  // Query restaurant/branch info for the QR
  const { data: ticketContext } = trpc.printing.getTicketData.useQuery(undefined, { retry: false });

  // Ruteo por nicho: restaurante/bar piden mesa; café/food truck van a mostrador.
  const niche = (ticketContext?.restaurant as { businessType?: string } | null)?.businessType ?? "restaurant";
  const isTableNiche = niche === "restaurant" || niche === "bar";
  const [orderTypeChoice, setOrderTypeChoice] = useState<"DINE_IN" | "TO_GO" | null>(null);
  const effectiveOrderType = orderTypeChoice ?? (isTableNiche ? "DINE_IN" : "TO_GO");
  const [kioskTableId, setKioskTableId] = useState<string>("");
  const kioskTables = trpc.pos.getTables.useQuery(undefined, {
    enabled: isTableNiche,
    staleTime: 60_000,
  });

  // Idle Timer (90 seconds auto-reset to welcome screen if abandoned)
  const idleTimerRef = useRef<NodeJS.Timeout | null>(null);
  const resetIdleTimer = useCallback(() => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    if (view !== "welcome") {
      idleTimerRef.current = setTimeout(() => {
        setCart([]);
        setSelectedItem(null);
        setView("welcome");
      }, 90_000); // 90 seconds
    }
  }, [view]);

  useEffect(() => {
    resetIdleTimer();
    const handleUserInteraction = () => resetIdleTimer();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") resetIdleTimer();
    };
    window.addEventListener("pointerdown", handleUserInteraction);
    window.addEventListener("keydown", handleUserInteraction);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      window.removeEventListener("pointerdown", handleUserInteraction);
      window.removeEventListener("keydown", handleUserInteraction);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [resetIdleTimer]);

  const [pairToken, setPairToken] = useState<string | null>(null);
  const [pairCustomer, setPairCustomer] = useState<{ id: string; name: string } | null>(null);
  const [pairUrl, setPairUrl] = useState<string>('');

  // ── Identificación del cliente (opcional, antes de pagar) ──
  const startPairing = async () => {
    try {
      const res = await fetch('/api/kiosk/pair/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ restaurantName: ticketContext?.restaurant?.name || 'Kiosko Rabbitty' }),
      });
      const data = await res.json();
      if (data?.success) {
        setPairToken(data.token);
        setPairCustomer(null);
        setPairUrl(`https://app.rabbitty.me/kiosk-confirm?token=${data.token}`);
      }
    } catch { /* noop */ }
  };

  useEffect(() => {
    if (view !== 'checkout' || !pairToken || pairCustomer) return;
    const poll = setInterval(async () => {
      try {
        const res = await fetch(`/api/kiosk/pair/status?token=${encodeURIComponent(pairToken)}`);
        const d = await res.json();
        if (d?.linked && d.customerId) {
          setPairCustomer({ id: d.customerId, name: d.customerName || 'Rabbitter' });
          // haptic: kiosk
        }
      } catch { /* noop */ }
    }, 2500);
    return () => clearInterval(poll);
  }, [view, pairToken, pairCustomer]);

  const kioskIntentMutation = trpc.pos.createStripeChargeIntent.useMutation();
  const kioskMembershipCheckout = trpc.pos.directCheckout.useMutation();



  const itemModifiers = trpc.pos.getModifiers.useQuery(
    { itemId: selectedItem?.id ?? "" },
    { enabled: Boolean(selectedItem?.id), staleTime: 60_000 },
  );
  const kioskIntentCancel = trpc.payments.cancelPaymentIntent.useMutation();
  const { data: categories } = trpc.pos.getCategories.useQuery(undefined, { retry: false });
  const { data: kioskCheckIns } = trpc.pos.getActiveCheckIns.useQuery(undefined, { refetchInterval: 30000, retry: false });
  const { data: menuItems } = trpc.pos.getMenuItems.useQuery({}, { retry: false });

  // Poll the payment intent while on the QR payment screen (hoisted so the
  // hook isn't called conditionally).
  useEffect(() => {
    if (view !== "qr_payment" || !intent) return;
    const poll = setInterval(async () => {
      try {
        const inputStr = encodeURIComponent(JSON.stringify({ "0": { intentId: intent.intentId } }));
        const res = await fetch(`/api/trpc/payments.getPaymentIntent?batch=1&input=${inputStr}`, {
          cache: "no-store",
        });
        const data = await res.json();
        // tRPC sin transformer: el intent llega en result.data (no en .data.json).
        const st = data?.[0]?.result?.data?.status;
        if (st === "SUCCEEDED" || st === "SETTLED") {
          clearInterval(poll);
          setView("success");
        } else if (st === "CANCELLED" || st === "CANCELED" || st === "EXPIRED" || st === "FAILED") {
          clearInterval(poll);
          setPayError("El pago fue cancelado. Vuelve a intentar.");
          setView("checkout");
        }
      } catch { /* reintenta */ }
    }, 2500);
    return () => clearInterval(poll);
  }, [view, intent]);

  const filteredItems = useMemo(() => {
    if (!menuItems) return [];
    if (!activeCategory && categories && categories.length > 0) {
      return menuItems.filter((i) => i.categoryId === categories[0].id);
    }
    return menuItems.filter((i) => i.categoryId === activeCategory);
  }, [menuItems, activeCategory, categories]);

  const addToCart = (item: any) => {
    resetIdleTimer();
    const notes = itemNotes.trim() || undefined;
    const allergies = [...itemAllergens, itemAllergyNote.trim()].filter(Boolean).join(", ") || undefined;

    // Extras elegidos: el precio sale del menú, nunca del cliente.
    const chosen = (itemModifiers.data ?? []).filter((m: any) => itemMods.includes(m.id));
    const extra = chosen.reduce((sum: number, m: any) => sum + Number(m.priceAdjust || 0), 0);
    const unitPrice = Math.round((Number(item.price) + extra) * 100) / 100;
    const modifiers = chosen.map((m: any) => ({ id: m.id, name: m.name, priceAdjust: Number(m.priceAdjust || 0) }));
    const modKey = modifiers.map((m: any) => m.id).sort().join("+");

    setCart((prev) => {
      // Misma línea solo si coinciden platillo, notas, alergias y extras.
      const existing = prev.find(
        (i) =>
          i.menuItemId === item.id &&
          (i.notes ?? "") === (notes ?? "") &&
          (i.allergies ?? "") === (allergies ?? "") &&
          (i.modKey ?? "") === modKey,
      );
      if (existing) {
        return prev.map((i) => (i.id === existing.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          id: Math.random().toString(36).substr(2, 9),
          menuItemId: item.id,
          name: item.name,
          price: unitPrice,
          basePrice: item.price,
          quantity: 1,
          notes,
          allergies,
          modifiers,
          modKey,
        },
      ];
    });

    setSelectedItem(null);
    setItemNotes("");
    setItemAllergens([]);
    setItemAllergyNote("");
    setItemMods([]);
  };

  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  // ── Membresía del cliente vinculado (mismo content-aware que el POS) ──
  const kioskBusinessId = (ticketContext?.restaurant as { businessId?: string } | null)?.businessId ?? "";
  const memberBenefits = trpc.memberships.getMembershipBenefits.useQuery(
    { businessId: kioskBusinessId, customerId: pairCustomer?.id ?? "" },
    { enabled: Boolean(kioskBusinessId && pairCustomer?.id), retry: false },
  );
  // Se aplican todos los beneficios que tocan el ticket; el saldo de crédito
  // no se gasta solo (es dinero del socio).
  const kioskEntitlementIds = (memberBenefits.data ?? [])
    .filter((b: any) => b.benefitType !== "CREDIT_BALANCE" && (b.remaining ?? 1) > 0)
    .map((b: any) => b.entitlementId);
  const kioskHasMemberConsumption = (memberBenefits.data ?? []).some(
    (b: any) => b.benefitType === "MEMBER_CONSUMPTION" && (b.remaining ?? 1) > 0,
  );

  const membershipPreview = trpc.memberships.previewOrderBenefits.useQuery(
    {
      customerId: pairCustomer?.id ?? "",
      items: cart.map((i: any) => ({ menuItemId: i.menuItemId, quantity: i.quantity, unitPrice: i.price })),
      entitlementIds: kioskEntitlementIds,
      memberMenuItemIds: kioskHasMemberConsumption ? cart.map((i: any) => i.menuItemId) : undefined,
      baseAmount: total,
    },
    { enabled: Boolean(pairCustomer?.id && cart.length > 0 && kioskEntitlementIds.length > 0), retry: false },
  );
  const membershipDiscount = Number(membershipPreview.data?.discount ?? 0);
  const membershipCovered = Boolean(membershipPreview.data?.covered);
  const netTotal = membershipPreview.data ? Number(membershipPreview.data.finalAmount) : total;

  // Extras seleccionados en la hoja abierta (precio del menú).
  const sheetMods = (itemModifiers.data ?? []) as Array<{ id: string; name: string; priceAdjust: number }>;
  const sheetExtra = sheetMods
    .filter((m) => itemMods.includes(m.id))
    .reduce((sum, m) => sum + Number(m.priceAdjust || 0), 0);
  const sheetUnitPrice = Number(selectedItem?.price ?? 0) + sheetExtra;

  // 1. WELCOME SCREEN
  if (view === "welcome") {
    return (
      <div 
        className="flex h-dvh w-full flex-col items-center justify-center bg-gray-950 text-white select-none cursor-pointer relative overflow-hidden group"
        onClick={() => {
          if (categories && categories.length > 0) setActiveCategory(categories[0].id);
          setView("menu");
        }}
      >
        <div className="absolute inset-0 bg-cover bg-center opacity-40 transition-transform duration-[10s] group-hover:scale-110" style={{ backgroundImage: `url(${BG_VIDEO_PLACEHOLDER})` }} />
        <div className="absolute inset-0 bg-linear-to-t from-black via-black/60 to-transparent" />
        
        {/* ── Presencia: clientes con check-in activo en el local ── */}
        {(kioskCheckIns?.length ?? 0) > 0 && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 pointer-events-none">
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-black/60 backdrop-blur-md border border-emerald-500/30">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[12px] font-bold text-emerald-200">
                🐰 {kioskCheckIns![0].name} está en el local — pide tu teléfono o escanea el QR para vincular tus Bunz
              </span>
            </div>
            {(kioskCheckIns!.length > 1) && (
              <span className="text-[10px] text-emerald-300/70 font-bold">
                +{kioskCheckIns!.length - 1} cliente(s) más con check-in activo
              </span>
            )}
          </div>
        )}

        {/* Discreet Staff Exit Button (Protected) */}
        <div className="absolute top-6 left-6 z-30">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setAdminPin("");
              setPinError(false);
              setAdminPinModal(true);
            }}
            className="flex items-center justify-center h-10 w-10 rounded-full bg-black/40 hover:bg-black/80 border border-white/10 text-white/30 hover:text-white/80 transition-all cursor-pointer backdrop-blur-md"
            title="Acceso Personal / Salir"
          >
            <Lock className="h-4 w-4" />
          </button>
        </div>

        {/* Floating QR Neón Check-in Button */}
        <div className="absolute top-6 right-6 z-30">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowKioskQrModal(true);
            }}
            className="flex items-center gap-3 rounded-full bg-black/70 hover:bg-pink-500/20 px-6 py-3 border border-pink-500/40 text-pink-300 text-base font-black transition-all cursor-pointer backdrop-blur-xl shadow-[0_0_30px_rgba(236,72,153,0.3)] active:scale-95 group/qr"
          >
            <QrCode className="h-6 w-6 text-pink-400 group-hover/qr:scale-110 transition-transform animate-pulse" />
            <span>🐰 Escanea para ganar Bunz</span>
          </button>
        </div>

        <div className="relative z-10 flex flex-col items-center text-center px-12">
          <div className="h-40 w-40 rounded-[2.5rem] bg-black/90 border border-white/20 flex items-center justify-center mb-10 shadow-[0_0_80px_rgba(236,72,153,0.35)] backdrop-blur-2xl transform transition-transform duration-500 group-hover:-translate-y-4">
            <img
              src="/Ra.png"
              alt="Rabbitty Ra"
              className="h-28 w-28 object-contain drop-shadow-[0_0_25px_rgba(236,72,153,0.5)] select-none"
            />
          </div>
          <h1 className="text-7xl font-black mb-6 tracking-tight text-white drop-shadow-2xl">Diseña tu pedido</h1>
          <p className="text-3xl text-gray-300 font-medium max-w-2xl mb-16 drop-shadow-md">
            Toca en cualquier parte de la pantalla para comenzar y acumula Bunz en tu cuenta.
          </p>
          
          <div className="animate-pulse flex h-24 w-24 items-center justify-center rounded-full bg-white/10 backdrop-blur-2xl border border-white/20 shadow-[0_0_40px_rgba(255,255,255,0.1)]">
            <ChevronRight className="h-12 w-12 text-white rotate-90" />
          </div>
        </div>
      </div>
    );
  }

  // 2. SUCCESS SCREEN
  if (view === "success") {
    return (
      <div className="flex h-dvh w-full flex-col items-center justify-center bg-gray-950 text-white select-none relative overflow-hidden">
        <div className="absolute inset-0 bg-linear-to-br from-purple-500/20 via-black to-pink-500/20" />
        
        <div className="relative z-10 flex flex-col items-center text-center px-12 max-w-3xl">
          <div className="h-48 w-48 rounded-full bg-emerald-500/10 border-2 border-emerald-500 flex items-center justify-center mb-10 shadow-[0_0_100px_rgba(16,185,129,0.3)]">
            <CheckCircle2 className="h-24 w-24 text-emerald-400" />
          </div>
          <h1 className="text-7xl font-black mb-6 tracking-tight">
            {intent?.total === 0 ? "¡Orden confirmada!" : "¡Orden Pagada!"}
          </h1>
          <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-4xl p-10 w-full mb-12">
            <p className="text-2xl text-gray-400 font-medium mb-2">Tu número de orden es</p>
            <p className="text-[6rem] font-black text-emerald-400 leading-none">
              {intent?.orderLabel ?? (intent?.orderId ? intent.orderId.slice(-4).toUpperCase() : "----")}
            </p>
          </div>
          
          {intent?.claimToken && (
            <div className="mb-12 flex flex-col items-center gap-4">
              <p className="text-2xl text-pink-300 font-black">🎁 Escanea para llevar tus Bunz</p>
              <div className="bg-white p-5 rounded-[2rem] shadow-[0_0_60px_rgba(236,72,153,0.3)]">
                <QRDiscovery
                  value={`https://app.rabbitty.me/scan?claimToken=${intent.claimToken}`}
                  variant="rabbitter"
                  size={200}
                  revealMode="immediate"
                  surfaceKey="kiosk-claim"
                />
              </div>
              <p className="text-sm text-gray-500 max-w-md">Apunta la cámara de tu teléfono — tus Bunz se acreditan al instante en tu cuenta.</p>
            </div>
          )}
          <button 
            onClick={() => { setCart([]); setIntent(null); setView("welcome"); }}
            className="rounded-[2.5rem] bg-white/10 px-16 py-8 text-3xl font-black text-white backdrop-blur-xl border border-white/20 active:scale-95 transition-all hover:bg-white/20"
          >
            Nueva Orden
          </button>
        </div>
      </div>
    );
  }

  // 3. QR PAYMENT SCREEN
  if (view === "qr_payment") {
    return (
      <div className="flex h-dvh w-full flex-col items-center justify-center bg-gray-950 text-white select-none relative overflow-hidden">
        <div className="absolute inset-0 bg-linear-to-tr from-purple-900/30 to-black" />

        <header className="absolute top-0 left-0 w-full p-8 flex justify-between items-center z-10">
          <button
            onClick={async () => {
              try { await kioskIntentCancel?.mutateAsync({ intentId: intent?.intentId || "", reason: "Kiosko: cliente regresó" }); } catch {}
              setIntent(null);
              setView("checkout");
            }}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-white/10 text-white active:bg-white/20 transition-all border border-white/20"
          >
            <ChevronLeft className="h-8 w-8" />
          </button>
          <div className="text-3xl font-black text-purple-400">${(intent?.total ?? total).toFixed(2)}</div>
        </header>

        <div className="relative z-10 flex flex-col items-center text-center max-w-3xl">
          <h1 className="text-5xl font-black mb-4">Escanea para Pagar</h1>
          <p className="text-2xl text-gray-400 mb-10">Con la App Rabbitty o la cámara de tu teléfono — pagas desde tu celular y ganas Bunz.</p>

          {intent ? (
            <div className="bg-white p-6 rounded-[3rem] shadow-[0_0_100px_rgba(168,85,247,0.35)] mb-10">
              <QRDiscovery
                value={`rabbitty://pay?intent=${intent.intentId}`}
                variant="rabbitter"
                size={280}
                revealMode="immediate"
                surfaceKey="kiosk-pay"
              />
            </div>
          ) : (
            <div className="w-70 h-70 flex items-center justify-center mb-10">
              <div className="w-14 h-14 rounded-full border-4 border-purple-500 border-t-transparent animate-spin" />
            </div>
          )}

          <p className="text-lg text-gray-500 font-mono mb-6 break-all max-w-2xl">{intent?.payUrl}</p>

          <div className="flex items-center gap-3 text-xl text-purple-300 font-bold">
            <span className="w-3 h-3 rounded-full bg-purple-400 animate-pulse" />
            Esperando confirmación de pago…
          </div>

          {payError && <p className="mt-4 text-rose-400 font-bold">{payError}</p>}
        </div>
      </div>
    );
  }

  // 4. MAIN MENU & CHECKOUT
  return (
    <div className="flex h-dvh w-full flex-col bg-gray-950 text-white font-sans overflow-hidden select-none">
      
      {/* ── Immersive Header ── */}
      <header className="flex h-28 shrink-0 items-center justify-between px-10 bg-black/40 backdrop-blur-3xl border-b border-white/5 z-20 shadow-xl">
        <div className="flex items-center gap-6">
          <button 
            onClick={() => setView(view === "checkout" ? "menu" : "welcome")}
            className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5 text-white active:bg-white/10 transition-all border border-white/10 shadow-inner"
          >
            <ChevronLeft className="h-8 w-8" />
          </button>
          <div>
            <h1 className="text-4xl font-black tracking-tight">{view === "checkout" ? "Confirma tu Orden" : "Menú Principal"}</h1>
            <p className="text-lg text-gray-400 font-medium">Sucursal Centro</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setShowKioskQrModal(true)}
            className="flex items-center gap-3 rounded-full bg-white/5 hover:bg-pink-500/20 px-6 py-4 border border-pink-500/30 text-pink-300 text-lg font-black transition-all cursor-pointer backdrop-blur-xl shadow-[0_0_25px_rgba(236,72,153,0.2)] active:scale-95"
          >
            <QrCode className="h-6 w-6 text-pink-400 animate-pulse" />
            <span className="hidden sm:inline">🐰 QR Bunz</span>
          </button>

          {view === "menu" && (
            <button 
              onClick={() => setView("checkout")}
              className="group relative flex items-center gap-4 rounded-full bg-linear-to-r from-purple-600 to-pink-600 px-8 py-5 text-2xl font-black text-white shadow-[0_15px_40px_rgba(168,85,247,0.4)] active:scale-95 transition-all overflow-hidden cursor-pointer"
            >
              <div className="absolute inset-0 bg-white/20 -translate-x-full group-hover:translate-x-[0%] transition-transform duration-300" />
              <ShoppingBag className="h-8 w-8 relative z-10" />
              <span className="relative z-10">Ver Orden (${total.toFixed(2)})</span>
              
              {cart.length > 0 && (
                <div className="absolute -top-2 -right-2 flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 border-2 border-gray-900 text-sm">
                  {cart.length}
                </div>
              )}
            </button>
          )}
        </div>
      </header>

      {view === "menu" && (
        <div className="flex flex-1 overflow-hidden relative">
          {/* Subtle Background Elements */}
          <div className="absolute top-0 right-0 h-150 w-150 rounded-full bg-purple-900/10 blur-[150px] pointer-events-none" />

          {/* Categories Sidebar */}
          <aside className="w-[320px] shrink-0 overflow-y-auto border-r border-white/5 bg-black/20 backdrop-blur-md custom-scrollbar py-8 pl-8 pr-6 space-y-4 z-10">
            {categories?.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={cn(
                  "w-full rounded-4xl px-8 py-6 text-left transition-all border shadow-lg group relative overflow-hidden",
                  activeCategory === cat.id 
                    ? "bg-purple-500 border-purple-400 scale-105" 
                    : "bg-white/5 border-white/5 active:bg-white/10 hover:border-white/20"
                )}
              >
                {activeCategory === cat.id && <div className="absolute inset-0 bg-linear-to-r from-white/20 to-transparent" />}
                <span className={cn("relative z-10 text-2xl font-black", activeCategory === cat.id ? "text-white" : "text-gray-300 group-hover:text-white")}>
                  {cat.name}
                </span>
              </button>
            ))}
          </aside>

          {/* Menu Grid */}
          <main className="flex-1 overflow-y-auto p-10 custom-scrollbar z-10">
            <div className="grid grid-cols-2 xl:grid-cols-3 gap-8">
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => { setSelectedItem(item); setItemNotes(""); setItemAllergens([]); setItemAllergyNote(""); setItemMods([]); }} // Opens Item Modal
                  className="group relative flex flex-col overflow-hidden rounded-[2.5rem] border border-white/10 bg-gray-900/90 backdrop-blur-md text-left transition-all active:scale-95 active:border-purple-500/50 hover:shadow-[0_20px_50px_rgba(0,0,0,0.6)] hover:-translate-y-2 hover:border-white/20"
                >
                  <div className="relative aspect-4/3 w-full overflow-hidden bg-black/60 flex items-center justify-center">
                    {item.imageUrl ? (
                      <div className="absolute inset-0 bg-cover bg-center transition-transform duration-700 group-hover:scale-110" style={{ backgroundImage: `url(${item.imageUrl})` }} />
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-radial from-gray-800 to-black p-6">
                        <img src="/Ra.png" alt="Rabbitty" className="h-20 w-20 object-contain grayscale opacity-30 select-none group-hover:scale-105 transition-transform" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-linear-to-t from-gray-900 via-transparent to-transparent opacity-90" />
                    
                    {/* Price Tag */}
                    <div className="absolute top-4 right-4 rounded-2xl bg-black/80 backdrop-blur-xl px-5 py-2 border border-white/20 shadow-2xl">
                      <span className="text-xl font-black text-emerald-400">${item.price.toFixed(2)}</span>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between p-7 pt-5 min-h-56">
                    <div>
                      {/* Fixed 2-line height for product title so cards always align */}
                      <h3 className="h-16 text-2xl font-black leading-tight text-white line-clamp-2 drop-shadow-sm group-hover:text-purple-300 transition-colors flex items-start">
                        {item.name}
                      </h3>
                      {/* Fixed 1-line height for description/spec */}
                      <p className="mt-2 text-sm text-gray-400 font-medium leading-relaxed line-clamp-1 h-5">
                        {item.description || "240 ML • Especialidad Rabbitty"}
                      </p>
                    </div>
                    
                    <div className="mt-4 flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-white/10 border border-white/10 text-base font-bold text-gray-100 group-hover:bg-purple-600 group-hover:border-purple-400 group-hover:text-white transition-all shadow-md">
                      <Plus className="h-5 w-5" /> Toca para Agregar
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </main>
        </div>
      )}

      {/* Item Modifiers Modal (Overlays menu) */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-8 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex w-full max-w-5xl h-[80vh] overflow-hidden rounded-[3rem] bg-gray-900 border border-white/10 shadow-[0_0_100px_rgba(0,0,0,0.5)]">
            {/* Left Image */}
            <div className="w-1/2 relative bg-black/60 flex items-center justify-center overflow-hidden">
              {selectedItem.imageUrl ? (
                <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${selectedItem.imageUrl})` }} />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-radial from-gray-800 to-black p-10">
                  <img src="/Ra.png" alt="Rabbitty" className="h-32 w-32 object-contain grayscale opacity-30 select-none" />
                </div>
              )}
              <div className="absolute inset-0 bg-linear-to-r from-transparent to-gray-900" />
            </div>
            {/* Right Content */}
            <div className="w-1/2 flex flex-col p-12 relative">
              <button onClick={() => setSelectedItem(null)} className="absolute top-8 right-8 h-12 w-12 rounded-full bg-white/5 flex items-center justify-center hover:bg-white/10">
                <X className="h-6 w-6 text-gray-400" />
              </button>
              
              <h2 className="text-5xl font-black mb-2">{selectedItem.name}</h2>
              <p className="text-2xl text-emerald-400 font-black mb-8">${selectedItem.price.toFixed(2)}</p>

              <div className="flex-1 overflow-y-auto custom-scrollbar pr-4 space-y-6">
                {sheetMods.length > 0 && (
                  <div>
                    <h3 className="text-xl font-bold mb-3">Extras</h3>
                    <div className="grid grid-cols-2 gap-2">
                      {sheetMods.map((m) => {
                        const on = itemMods.includes(m.id);
                        const price = Number(m.priceAdjust || 0);
                        return (
                          <button
                            key={m.id}
                            onClick={() =>
                              setItemMods((prev) => (on ? prev.filter((x) => x !== m.id) : [...prev, m.id]))
                            }
                            className={
                              "flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-bold transition-all active:scale-95 " +
                              (on
                                ? "border-purple-400/60 bg-purple-500/20 text-purple-200"
                                : "border-white/10 bg-white/5 text-gray-300")
                            }
                          >
                            <span>{on ? "✓ " : ""}{m.name}</span>
                            <span className="text-xs text-gray-400">
                              {price > 0 ? `+${price.toFixed(2)}` : "incluido"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <h3 className="text-xl font-bold mb-3">¿Tienes alguna alergia?</h3>
                  <div className="flex flex-wrap gap-2">
                    {["Gluten", "Lactosa", "Nuez", "Mariscos", "Huevo", "Soya", "Cacahuate"].map((a) => {
                      const on = itemAllergens.includes(a);
                      return (
                        <button
                          key={a}
                          onClick={() =>
                            setItemAllergens((prev) => (on ? prev.filter((x) => x !== a) : [...prev, a]))
                          }
                          className={
                            "rounded-full border px-4 py-2 text-sm font-bold transition-all active:scale-95 " +
                            (on
                              ? "border-rose-400/60 bg-rose-500/20 text-rose-200"
                              : "border-white/10 bg-white/5 text-gray-300")
                          }
                        >
                          {on ? "✓ " : ""}{a}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    value={itemAllergyNote}
                    onChange={(e) => setItemAllergyNote(e.target.value)}
                    placeholder="Otra alergia (escríbela)…"
                    className="mt-3 w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-gray-500 outline-none focus:border-rose-400/60"
                  />
                </div>

                <div>
                  <h3 className="text-xl font-bold mb-3">Nota para cocina</h3>
                  <input
                    value={itemNotes}
                    onChange={(e) => setItemNotes(e.target.value)}
                    placeholder="Sin cebolla, sin hielo, término medio…"
                    className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-gray-500 outline-none focus:border-purple-400/60"
                  />
                </div>
              </div>

              <button 
                onClick={() => addToCart(selectedItem)}
                className="mt-8 w-full rounded-4xl bg-purple-500 py-6 text-2xl font-black text-white shadow-[0_15px_40px_rgba(168,85,247,0.4)] hover:bg-purple-400 active:scale-95 transition-all"
              >
                AGREGAR · ${sheetUnitPrice.toFixed(2)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Checkout Screen - Immersive 2-Column Full Screen Layout */}
      {view === "checkout" && (
        <main className="flex flex-1 overflow-hidden p-8 lg:p-12 gap-8 relative z-10">
          {/* Left Column: Cart Items List */}
          <div className="flex-1 flex flex-col overflow-hidden rounded-[2.5rem] bg-gray-900/80 backdrop-blur-2xl border border-white/10 p-8 shadow-2xl">
            <div className="flex items-center justify-between pb-6 border-b border-white/10">
              <div>
                <h2 className="text-3xl lg:text-4xl font-black text-white">Revisa tu Pedido</h2>
                <p className="text-gray-400 text-sm mt-1">{cart.length} {cart.length === 1 ? "platillo seleccionado" : "platillos seleccionados"}</p>
              </div>
              {cart.length > 0 && (
                <button
                  onClick={() => setCart([])}
                  className="text-sm font-bold text-rose-400 hover:text-rose-300 px-4 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 active:scale-95 transition-all"
                >
                  Vaciar Orden
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar py-6 space-y-4 pr-2">
              {cart.map((item) => (
                <div key={item.id} className="flex items-center justify-between p-5 rounded-3xl bg-white/5 border border-white/5 hover:border-white/10 transition-all">
                  <div className="flex-1 pr-4">
                    <h3 className="text-xl lg:text-2xl font-bold text-white leading-tight">{item.name}</h3>
                    <p className="text-purple-400 text-lg font-black mt-1">${item.price.toFixed(2)} c/u</p>
                    {item.modifiers?.length > 0 && (
                      <p className="m-0 mt-1 text-sm font-bold text-purple-300">
                        + {item.modifiers.map((m: any) => m.name).join(", ")}
                      </p>
                    )}
                    {item.allergies && (
                      <p className="m-0 mt-1 text-sm font-bold text-rose-300">⚠ Alergias: {item.allergies}</p>
                    )}
                    {item.notes && (
                      <p className="m-0 mt-1 text-sm text-yellow-200/80">Nota: {item.notes}</p>
                    )}
                  </div>
                  
                  {/* Quantity Stepper */}
                  <div className="flex items-center gap-4 bg-black/70 rounded-2xl p-2 border border-white/10 shadow-inner">
                    <button 
                      onClick={() => {
                        if (item.quantity === 1) setCart(prev => prev.filter(i => i.id !== item.id));
                        else setCart(prev => prev.map(i => i.id === item.id ? { ...i, quantity: i.quantity - 1 } : i));
                      }}
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 active:bg-white/20 text-white"
                    >
                      <Minus className="h-5 w-5" />
                    </button>
                    <span className="w-8 text-center text-2xl font-black">{item.quantity}</span>
                    <button 
                      onClick={() => setCart(prev => prev.map(i => i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i))}
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 active:bg-white/20 text-white"
                    >
                      <Plus className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="w-28 text-right text-2xl font-black text-white pl-4">
                    ${(item.price * item.quantity).toFixed(2)}
                  </div>
                </div>
              ))}

              {cart.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-center py-20 text-gray-500">
                  <ShoppingBag className="h-20 w-20 mb-4 opacity-20" />
                  <p className="text-2xl font-bold">No has agregado nada aún</p>
                  <button 
                    onClick={() => setView("menu")}
                    className="mt-6 rounded-2xl bg-white/10 hover:bg-white/15 px-6 py-3 text-base font-bold text-white transition-all"
                  >
                    Explorar Menú
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Summary & Checkout CTA */}
          <div className="w-105 lg:w-120 shrink-0 flex flex-col justify-between gap-4 rounded-[2.5rem] bg-gray-900/90 backdrop-blur-2xl border border-white/10 p-8 shadow-2xl">
            <div className="space-y-6">
              <div className="w-full shrink-0 rounded-[2rem] border border-pink-500/25 bg-pink-500/5 p-6">
                {pairCustomer ? (
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-2xl">✓</div>
                      <div>
                        <p className="text-lg font-black text-emerald-300">¡Hola, {pairCustomer.name}!</p>
                        <p className="text-xs text-gray-400">Tus Bunz de esta orden se acreditan automáticamente.</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      {pairToken ? (
                        <div className="rounded-2xl bg-white p-2">
                          <QRDiscovery
                            value={pairUrl}
                            variant="rabbitter"
                            size={110}
                            revealMode="immediate"
                            surfaceKey="kiosk-pair"
                          />
                        </div>
                      ) : (
                        <div className="w-31 h-31 rounded-2xl bg-black/40 flex items-center justify-center">
                          <span className="text-4xl">🐰</span>
                        </div>
                      )}
                      <div>
                        <p className="text-lg font-black text-white">🏆 Gana Bunz con esta orden</p>
                        <p className="text-xs text-gray-400 mt-1 max-w-xs leading-snug">
                          Escanea con la cámara de tu teléfono y confirma en la App — se acreditan solos.
                        </p>
                      </div>
                    </div>
                    {!pairToken && (
                      <button
                        onClick={() => void startPairing()}
                        className="rounded-xl border border-pink-500/30 bg-pink-500/10 hover:bg-pink-500/20 px-5 py-2.5 text-xs font-black text-pink-300 transition-all cursor-pointer"
                      >
                        Generar QR
                      </button>
                    )}
                  </div>
                )}
              </div>

              <h3 className="text-2xl font-black text-white border-b border-white/10 pb-4">Resumen de Cuenta</h3>
              
              <div className="space-y-4">
                <div className="flex justify-between text-lg text-gray-400 font-medium">
                  <span>Subtotal (Base)</span>
                  <span className="text-white font-bold">${(Math.round((netTotal / 1.16) * 100) / 100).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-lg text-purple-400 font-medium">
                  <span>IVA (16% Incluido)</span>
                  <span className="font-bold">${(Math.round((netTotal - Math.round((netTotal / 1.16) * 100) / 100) * 100) / 100).toFixed(2)}</span>
                </div>
                {membershipDiscount > 0 && (
                  <div className="flex justify-between text-lg font-bold text-amber-300">
                    <span>🎟️ Tu membresía cubre</span>
                    <span>−${membershipDiscount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-4 font-semibold">
                  <span>Puntos Bunz a Acumular</span>
                  <span>+{Math.round(netTotal * 0.2)} Bunz</span>
                </div>
              </div>

              <div className="h-px bg-white/10 my-4" />

              <div className="flex justify-between items-baseline">
                <div>
                  <span className="text-3xl font-black text-white block">Total</span>
                  <span className="text-xs text-gray-400 font-normal">Impuestos incluidos</span>
                </div>
                <span className="text-5xl font-black text-emerald-400 tracking-tight">${netTotal.toFixed(2)}</span>
              </div>
            </div>

            <div className="space-y-4 pt-6">
              {/* Ruteo por nicho: dónde se consume y, si aplica, qué mesa */}
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="m-0 mb-2 text-sm font-black uppercase tracking-wider text-gray-300">
                  ¿Dónde lo vas a consumir?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: "DINE_IN" as const, label: isTableNiche ? "En el local" : "Aquí mismo" },
                    { key: "TO_GO" as const, label: "Para llevar" },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      onClick={() => setOrderTypeChoice(opt.key)}
                      className={
                        "rounded-xl border px-4 py-3 text-sm font-black transition-all active:scale-95 " +
                        (effectiveOrderType === opt.key
                          ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                          : "border-white/10 bg-black/30 text-gray-300")
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {effectiveOrderType === "DINE_IN" && isTableNiche && (
                  <select
                    value={kioskTableId}
                    onChange={(e) => setKioskTableId(e.target.value)}
                    className="mt-2 w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-white outline-none"
                  >
                    <option value="">¿En qué mesa? (opcional)</option>
                    {(kioskTables.data ?? []).map((t: any) => (
                      <option key={t.id} value={t.id}>
                        Mesa {t.number}
                        {t.location ? ` · ${t.location}` : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <button 
                disabled={cart.length === 0 || kioskIntentMutation.isPending || kioskMembershipCheckout.isPending}
                onClick={async () => {
                  // ── Cubierto por membresía: no hay cobro (Stripe no acepta $0) ──
                  if (membershipCovered && pairCustomer) {
                    try {
                      const res = await kioskMembershipCheckout.mutateAsync({
                        orderType: effectiveOrderType,
                        tableId: effectiveOrderType === "DINE_IN" && kioskTableId ? kioskTableId : undefined,
                        customerId: pairCustomer.id,
                        customerName: pairCustomer.name,
                        items: cart.map((i) => ({
                          menuItemId: i.menuItemId,
                          quantity: i.quantity,
                          price: i.price,
                          modifiers: i.modifiers?.map((m: any) => ({ id: m.id, name: m.name })),
                          notes: i.notes,
                          allergies: i.allergies,
                        })),
                        paymentMethod: "MEMBERSHIP" as const,
                        entitlementIds: kioskEntitlementIds,
                        memberMenuItemIds: kioskHasMemberConsumption ? cart.map((i) => i.menuItemId) : undefined,
                        idempotencyKey: `kiosk-mem-${Date.now()}`,
                      });
                      setIntent({
                        orderId: (res as any).orderId,
                        intentId: "",
                        payUrl: "",
                        total: 0,
                        orderLabel: (res as any).orderNumber ? String((res as any).orderNumber) : undefined,
                      });
                      setView("success");
                    } catch (err) {
                      console.error("[KIOSK] membresía:", err);
                      setPayError("No se pudo confirmar con tu membresía. Pide ayuda al personal.");
                    }
                    return;
                  }
                  try {
                    const res = await kioskIntentMutation.mutateAsync({
                      // `menuItemId` (no `id`, que es la clave de la línea) y los
                      // datos que el comensal capturó para cocina.
                      items: cart.map((i) => ({
                        menuItemId: i.menuItemId,
                        quantity: i.quantity,
                        notes: i.notes,
                        allergies: i.allergies,
                        modifiers: i.modifiers?.map((m: any) => ({ id: m.id, name: m.name })),
                      })),
                      orderType: effectiveOrderType,
                      tableId: effectiveOrderType === "DINE_IN" && kioskTableId ? kioskTableId : undefined,
                      ...(pairCustomer ? { customerId: pairCustomer.id, customerName: pairCustomer.name } : {}),
                      // Beneficios de membresía (mismas reglas que el POS).
                      entitlementIds: kioskEntitlementIds.length > 0 ? kioskEntitlementIds : undefined,
                      memberMenuItemIds: kioskHasMemberConsumption ? cart.map((i) => i.menuItemId) : undefined,
                    });
                    setIntent({ orderId: res.orderId, intentId: res.intentId, payUrl: res.payUrl, total: res.total, claimToken: (res as unknown as { claimToken?: string }).claimToken });
                    setView("qr_payment");
                  } catch (err) {
                    console.error("[KIOSK] intent error:", err);
                  }
                }}
                className="w-full flex items-center justify-center gap-3 rounded-2xl bg-linear-to-r from-purple-500 to-pink-500 py-6 text-2xl font-black text-white shadow-[0_15px_40px_rgba(168,85,247,0.4)] active:scale-95 disabled:opacity-40 transition-all cursor-pointer"
              >
                {membershipCovered ? "CONFIRMAR · Membresía" : "PAGAR ORDEN"} <ChevronRight className="h-7 w-7" />
              </button>
              
              <button 
                onClick={() => setView("menu")}
                className="w-full rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 py-4 text-base font-bold text-gray-300 hover:text-white transition-all active:scale-95"
              >
                ← Seguir Agregando Platillos
              </button>
            </div>
          </div>
        </main>
      )}

      {/* Admin PIN Unlock Modal */}
      {adminPinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xl p-6">
          <div className="w-full max-w-md rounded-3xl bg-gray-900 border border-white/15 p-8 shadow-2xl text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-500/20 text-purple-400 border border-purple-500/30 mb-4">
              <KeyRound className="h-7 w-7" />
            </div>
            <h3 className="text-2xl font-black text-white mb-2">Acceso de Personal</h3>
            <p className="text-sm text-gray-400 mb-6">Ingresa el PIN de seguridad para salir al Panel Administrativo.</p>
            
            <input
              type="password"
              maxLength={6}
              autoFocus
              value={adminPin}
              onChange={(e) => {
                setAdminPin(e.target.value);
                setPinError(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (adminPin === "1234" || adminPin === "0000") {
                    window.location.href = "/";
                  } else {
                    setPinError(true);
                  }
                }
              }}
              placeholder="PIN de 4 dígitos"
              className="w-full text-center tracking-[0.5em] text-3xl font-black py-3 px-4 rounded-2xl bg-black border border-white/20 text-white focus:outline-none focus:border-purple-500 mb-2"
            />
            {pinError && <p className="text-rose-400 text-xs font-semibold mb-4">PIN incorrecto. Intenta de nuevo.</p>}

            <div className="grid grid-cols-2 gap-3 mt-6">
              <button
                type="button"
                onClick={() => setAdminPinModal(false)}
                className="py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-sm"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (adminPin === "1234" || adminPin === "0000") {
                    window.location.href = "/";
                  } else {
                    setPinError(true);
                  }
                }}
                className="py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-sm"
              >
                Desbloquear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kiosk Business QR Neon Modal */}
      {showKioskQrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-2xl p-6 animate-in fade-in zoom-in-95 duration-200">
          <div className="w-full max-w-lg rounded-[3rem] bg-gray-900 border-2 border-pink-500/50 p-10 shadow-[0_0_80px_rgba(236,72,153,0.35)] text-center relative flex flex-col items-center">
            <button
              onClick={() => setShowKioskQrModal(false)}
              className="absolute top-6 right-6 h-12 w-12 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-400 hover:text-white transition-all cursor-pointer"
            >
              <X className="h-6 w-6" />
            </button>

            <div className="h-20 w-20 rounded-3xl bg-pink-500/20 border border-pink-500/40 text-pink-400 flex items-center justify-center mb-6 shadow-lg shadow-pink-500/20">
              <QrCode className="h-10 w-10 animate-pulse" />
            </div>

            <h3 className="text-3xl font-black text-white mb-2">Escanea y Gana Bunz</h3>
            <p className="text-base text-gray-300 max-w-sm mb-6">
              Apunta con la cámara de tu celular o abre tu App Rabbitty / Telegram para registrar tu visita y acumular hasta <strong>+{ticketContext?.restaurant?.defaultRewardRate ?? 20}% de Cashback</strong>.
            </p>

            <div className="bg-white p-4 rounded-3xl shadow-2xl mb-6">
              <QRDiscovery
                  value={`https://rabbitty.me/scan?branchId=${ticketContext?.branch?.id || "default"}&business=${encodeURIComponent(ticketContext?.restaurant?.name || "Rabbitty")}`}
                  variant="rabbitter"
                  size={280}
                  revealMode="immediate"
                  surfaceKey="kiosk-checkin"
                />
            </div>

            <div className="flex items-center gap-2 mb-6">
              <span className="text-lg font-black text-white">🐰 {ticketContext?.restaurant?.name || "Rabbitty"}</span>
              <span className="text-xs font-bold text-pink-400 bg-pink-500/20 px-3 py-1 rounded-full border border-pink-500/30">
                +{ticketContext?.restaurant?.defaultRewardRate ?? 20}% Bunz
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowKioskQrModal(false)}
              className="w-full py-5 rounded-2xl bg-linear-to-r from-pink-500 to-purple-600 hover:from-pink-400 hover:to-purple-500 text-white font-black text-xl shadow-lg shadow-pink-500/30 active:scale-95 transition-all cursor-pointer"
            >
              ¡Ya lo Escaneé! (Continuar)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
