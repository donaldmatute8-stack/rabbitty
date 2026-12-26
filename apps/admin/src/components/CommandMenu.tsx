"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, FileText, Percent, LayoutDashboard, Store, Users, Settings, ChefHat, ClipboardList, Package, Printer, Clock, Salad, Truck, Receipt, CreditCard, CalendarCheck, DollarSign, Monitor, Award, Gift, Megaphone, Cake, Repeat, QrCode, BookUser, Table2, Webhook, UserRound, Command, X, Banknote, TrendingUp, BookOpen, FlaskConical, Brain, Ticket, Sparkles, Compass, TerminalSquare, Smartphone, TabletSmartphone, LifeBuoy } from "lucide-react";
import { cn } from "@rabbitty/ui";
import { ADMIN_GUIDE_INDEX } from "@rabbitty/api/services/bunzySystemDirectory";

type CommandItem = {
  id: string;
  label: string;
  category: "Operación en vivo" | "Carta & productos" | "Dinero & Contabilidad" | "Lealtad & membresías" | "Marketing Studio" | "Configuración del negocio" | "Guías y ayuda";
  href: string;
  icon: any;
  keywords?: string[];
};

const commands: CommandItem[] = [
  // ⚡ Operación En Vivo
  { id: "dashboard", label: "Dashboard Principal", category: "Operación en vivo", href: "/", icon: LayoutDashboard, keywords: ["inicio", "resumen", "ventas", "métricas"] },
  { id: "cash-shifts", label: "Turnos de Caja & Arqueos", category: "Operación en vivo", href: "/cash-shifts", icon: Banknote, keywords: ["caja", "corte", "arqueo", "corte x", "corte z", "gaveta", "efectivo", "retiro", "sangría"] },
  { id: "audit-reports", label: "Cuadre & Auditoría de Turnos", category: "Dinero & Contabilidad", href: "/reports/audit", icon: TrendingUp, keywords: ["auditoría", "pdf", "corte", "diferencias", "cajero"] },
  { id: "operations-manual", label: "Manual Operativo & Caja", category: "Operación en vivo", href: "/operations-manual", icon: BookOpen, keywords: ["manual", "guía", "corte x", "corte z", "procedimientos", "instrucciones"] },
  { id: "academy", label: "Rabbitty Academy & Guías", category: "Operación en vivo", href: "/academy", icon: BookOpen, keywords: ["capacitación", "academia", "entrenamiento", "tutoriales"] },
  { id: "sandbox", label: "Modo Sandbox (Entrenamiento)", category: "Operación en vivo", href: "/sandbox", icon: FlaskConical, keywords: ["pruebas", "simulación", "entrenamiento", "test"] },
  { id: "kitchen", label: "Cocina / KDS", category: "Operación en vivo", href: "/kitchen", icon: ChefHat, keywords: ["comandas", "pedidos", "preparación"] },
  { id: "shifts", label: "Turnos y Asistencia", category: "Operación en vivo", href: "/staff/shifts", icon: Clock, keywords: ["horarios", "reloj", "asistencia", "checkin"] },
  { id: "tables", label: "Mapa de Mesas", category: "Operación en vivo", href: "/table-layout", icon: Table2, keywords: ["salón", "distribución", "mesas"] },
  { id: "reservations", label: "Reservaciones", category: "Operación en vivo", href: "/reservations", icon: BookUser, keywords: ["citas", "reservas", "clientes"] },
  { id: "waitlist", label: "Lista de Espera", category: "Operación en vivo", href: "/waitlist", icon: Clock, keywords: ["fila", "espera", "walk-in", "mesas"] },
  { id: "ratings", label: "Reputación de Servicio", category: "Operación en vivo", href: "/ratings", icon: Award, keywords: ["reseñas", "estrellas", "moderación", "calificaciones"] },
  { id: "refunds", label: "Reembolsos", category: "Operación en vivo", href: "/refunds", icon: Repeat, keywords: ["devolución", "cancelación"] },

  // 🍔 Carta & Productos
  { id: "menu", label: "Platillos y Menú", category: "Carta & productos", href: "/menu", icon: ClipboardList, keywords: ["carta", "productos", "comida", "bebidas", "categorías"] },
  { id: "recipes", label: "Recetas y Escandallos", category: "Carta & productos", href: "/recipes", icon: Salad, keywords: ["ingredientes", "costos", "escandallo"] },
  { id: "inventory", label: "Inventario y Stock", category: "Carta & productos", href: "/inventory", icon: Package, keywords: ["insumos", "almacén", "existencias"] },
  { id: "suppliers", label: "Proveedores", category: "Carta & productos", href: "/suppliers", icon: Truck, keywords: ["compras", "proveedor", "contactos"] },
  { id: "store", label: "Tienda & Envíos", category: "Carta & productos", href: "/store", icon: Store, keywords: ["tienda", "envíos", "delivery", "productos"] },
  { id: "purchases", label: "Órdenes de Compra", category: "Carta & productos", href: "/purchases", icon: ClipboardList, keywords: ["compras", "proveedores", "inventario"] },
  { id: "pricing", label: "Precios Dinámicos", category: "Carta & productos", href: "/pricing", icon: DollarSign, keywords: ["descuentos", "happy hour", "tarifas"] },
  { id: "menu-boards", label: "Menú Digital TV", category: "Carta & productos", href: "/menu-boards", icon: Monitor, keywords: ["pantalla", "tv", "cartelera"] },

  // 💰 Dinero & Contabilidad
  { id: "money", label: "Resumen de Dinero", category: "Dinero & Contabilidad", href: "/money", icon: Banknote, keywords: ["dinero", "contabilidad", "hub", "finanzas"] },
  { id: "payments", label: "Rieles de Cobro", category: "Dinero & Contabilidad", href: "/payments", icon: CreditCard, keywords: ["cobro", "stripe", "comisiones", "tarifas", "rabbitty"] },
  { id: "reports", label: "Reportes & Ingresos", category: "Dinero & Contabilidad", href: "/reports", icon: TrendingUp, keywords: ["reportes", "ventas", "inteligencia financiera", "csv"] },
  { id: "products-report", label: "Reporte por Producto", category: "Dinero & Contabilidad", href: "/reports/products", icon: ClipboardList, keywords: ["productos", "margen", "canal", "iva"] },
  { id: "reconciliation", label: "Conciliaciones Bunz", category: "Dinero & Contabilidad", href: "/conciliaciones", icon: Repeat, keywords: ["conciliación", "bunz", "cuadre"] },
  { id: "expenses", label: "Gastos Operativos", category: "Dinero & Contabilidad", href: "/expenses", icon: Receipt, keywords: ["egresos", "compras", "pagos", "gastos"] },
  { id: "invoices", label: "Facturas Emitidas", category: "Dinero & Contabilidad", href: "/invoices", icon: FileText, keywords: ["cfdi", "facturas", "timbrado", "xml", "pdf"] },
  { id: "billing", label: "Configuración CFDI (PAC)", category: "Dinero & Contabilidad", href: "/settings/billing", icon: FileText, keywords: ["pac", "facturama", "finkok", "cfdi", "impuestos"] },

  // 🎟️ Lealtad & Membresías (Operación)
  { id: "loyalty", label: "Cashback Bunz & Lealtad", category: "Lealtad & membresías", href: "/loyalty", icon: Award, keywords: ["puntos", "recompensas", "regalos"] },
  { id: "memberships", label: "Membresías & Planes", category: "Lealtad & membresías", href: "/memberships", icon: Ticket, keywords: ["membresía", "planes", "suscripciones", "pass", "derechos"] },
  { id: "niches", label: "Expansión a nichos", category: "Lealtad & membresías", href: "/niches", icon: Compass, keywords: ["nicho", "giro", "veterinaria", "hotel", "lavandería", "expansión"] },
  { id: "catering", label: "Eventos & Catering", category: "Lealtad & membresías", href: "/catering", icon: CalendarCheck, keywords: ["banquetes", "privados"] },

  // 🚀 Marketing Studio
  { id: "marketing-hub", label: "Marketing Studio · Overview", category: "Marketing Studio", href: "/marketing", icon: Megaphone, keywords: ["marketing", "crecimiento", "studio", "hub"] },
  { id: "campaigns", label: "Campañas & Promociones", category: "Marketing Studio", href: "/marketing/campaigns", icon: Megaphone, keywords: ["anuncios", "promociones", "push", "bunzin"] },
  { id: "mood", label: "Rabbitty Mood & Telemetría", category: "Marketing Studio", href: "/marketing/mood", icon: Sparkles, keywords: ["mood", "telemetria", "ambiente", "ia"] },
  { id: "atmosphere", label: "Atmósfera & PoA", category: "Marketing Studio", href: "/marketing/atmosphere", icon: Compass, keywords: ["atmosfera", "poa", "pasaporte", "musica"] },
  { id: "customers", label: "Audiencias & Rabbitters", category: "Marketing Studio", href: "/marketing/audiences", icon: UserRound, keywords: ["rabbitters", "usuarios", "crm", "audiencias", "segmentos"] },
  { id: "referrals", label: "Red de Referidos & Hops", category: "Marketing Studio", href: "/marketing/referrals", icon: Gift, keywords: ["invitaciones", "comisiones", "hops"] },
  { id: "birthdays", label: "Cumpleaños Automáticos", category: "Marketing Studio", href: "/marketing/automations/birthdays", icon: Cake, keywords: ["festejos", "promos", "cumpleaños"] },
  { id: "behavior", label: "Reglas de Comportamiento", category: "Marketing Studio", href: "/marketing/behavior", icon: Brain, keywords: ["reglas", "automatización", "comportamiento", "ia"] },
  { id: "qr-generator", label: "Códigos QR & Presencia Digital", category: "Marketing Studio", href: "/marketing/qr", icon: QrCode, keywords: ["mesa qr", "escaneo", "impresos"] },

  // ⚙️ Configuración del Negocio
  { id: "pos", label: "POS (punto de venta)", category: "Operación en vivo", href: "/pos", icon: TerminalSquare, keywords: ["caja", "cobrar", "mesas", "venta"] },
  { id: "kiosk", label: "Kiosko de autoservicio", category: "Operación en vivo", href: "/kiosk", icon: Monitor, keywords: ["autoservicio", "tablet", "pantalla"] },
  { id: "comandero", label: "Comandero digital", category: "Operación en vivo", href: "/comandero", icon: Smartphone, keywords: ["mesero", "pedidos", "checador"] },
  { id: "terminales", label: "Terminales POS", category: "Configuración del negocio", href: "/settings/terminals", icon: TabletSmartphone, keywords: ["dispositivos", "caja", "comandero", "kds", "vincular"] },
  { id: "checkin", label: "Reloj Checador", category: "Configuración del negocio", href: "/settings/checkin", icon: Clock, keywords: ["checkin", "asistencia", "reloj", "empleados"] },
  { id: "novedades", label: "Novedades del Negocio", category: "Configuración del negocio", href: "/novedades", icon: Megaphone, keywords: ["novedades", "actualizaciones", "noticias"] },
  { id: "printers", label: "Impresoras & estaciones", category: "Configuración del negocio", href: "/printers", icon: Printer, keywords: ["tickets", "impresora", "estaciones"] },
  { id: "rabbit-chair-mkt", label: "Rabbit Chair", category: "Marketing Studio", href: "/marketing/rabbit-chair", icon: Sparkles, keywords: ["silla", "experiencia", "invite"] },
  { id: "stripe", label: "Pasarela de Pagos & Stripe Connect", category: "Configuración del negocio", href: "/settings?tab=payments", icon: CreditCard, keywords: ["stripe", "tarjeta", "pagos", "banco", "clabe", "apple pay"] },
  { id: "restaurants", label: "Sucursales & restaurantes", category: "Configuración del negocio", href: "/restaurants", icon: Store, keywords: ["locales", "dirección", "restaurante"] },
  { id: "mi-negocio", label: "Mi negocio · perfil, sucursal, POS y Bunz", category: "Configuración del negocio", href: "/perfil-negocio", icon: Store, keywords: ["perfil", "negocio", "sucursal", "bunz", "pos"] },
  { id: "staff", label: "Personal y Roles", category: "Configuración del negocio", href: "/staff", icon: Users, keywords: ["equipo", "empleados", "permisos", "pin"] },
  { id: "hardware", label: "Hardware & conexión", category: "Configuración del negocio", href: "/hardware", icon: Printer, keywords: ["tickets", "impresora", "kds"] },
  { id: "sync", label: "Sincronización", category: "Configuración del negocio", href: "/restaurant-sync", icon: Webhook, keywords: ["integraciones", "api"] },
  { id: "settings", label: "Configuración General", category: "Configuración del negocio", href: "/settings", icon: Settings, keywords: ["ajustes", "perfil", "sistema"] },
  { id: "legal", label: "Documentación legal & MCCE", category: "Configuración del negocio", href: "/settings/legal", icon: FileText, keywords: ["rfc", "representante", "contrato", "legal", "mcce"] },
  { id: "recovery", label: "Recuperación de capacidad", category: "Configuración del negocio", href: "/settings/recovery", icon: Percent, keywords: ["capacidad", "recuperación", "propuesta", "bunz"] },
  { id: "demo", label: "Recorrido virtual", category: "Guías y ayuda", href: "/demo", icon: Compass, keywords: ["tour", "demo", "tutorial", "conocer"] },
  { id: "support", label: "Ayuda & Soporte (chat 1:1)", category: "Guías y ayuda", href: "/?chat=support", icon: LifeBuoy, keywords: ["soporte", "ayuda", "chat", "problema", "ticket"] },
];

// Guías y ayuda: cualquier guía de Academy se abre directo con ?guide=<id>
const guideCommands: CommandItem[] = ADMIN_GUIDE_INDEX.map((g) => ({
  id: `guide-${g.id}`,
  label: g.label,
  category: "Guías y ayuda",
  href: g.path,
  icon: BookOpen,
  keywords: [g.id, g.desc, "guia", "ayuda", "academy", "documentacion"],
}));

const allCommands: CommandItem[] = [...commands, ...guideCommands];

export function CommandMenu() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const router = useRouter();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const filteredCommands = allCommands.filter((cmd) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      cmd.label.toLowerCase().includes(q) ||
      cmd.category.toLowerCase().includes(q) ||
      cmd.keywords?.some((k) => k.toLowerCase().includes(q))
    );
  });

  const handleSelect = (href: string) => {
    setOpen(false);
    setQuery("");
    router.push(href);
  };

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDownModal = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredCommands.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredCommands.length) % Math.max(1, filteredCommands.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filteredCommands[selectedIndex]) {
        handleSelect(filteredCommands[selectedIndex].href);
      }
    }
  };

  return (
    <>
      {/* Search trigger button for top bar */}
      <button
        onClick={() => setOpen(true)}
        className="adm-command-trigger"
      >
        <Search className="h-4 w-4 shrink-0" />
        <span className="hidden xl:inline truncate">Buscar sección, guía o comando…</span>
        <span className="inline xl:hidden truncate">Buscar…</span>
        <kbd className="hidden md:inline-flex items-center gap-0.5">
          <Command className="h-3 w-3" /> K
        </kbd>
      </button>

      {/* Modal Backdrop & Dialog */}
      {open && (
        <div className="adm-command-overlay">
          <div
            className="adm-command-dialog"
            onKeyDown={handleKeyDownModal}
          >
            {/* Header / Input */}
            <div className="adm-command-input-row">
              <Search className="h-4 w-4 shrink-0" />
              <input
                autoFocus
                type="text"
                placeholder="Buscar sección, guía o comando (ej. Personal, Inventario, CFDI…)"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button
                onClick={() => setOpen(false)}
                className="adm-topbar-icon"
                aria-label="Cerrar búsqueda"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Results List */}
            <div className="adm-command-list">
              {filteredCommands.length === 0 ? (
                <div className="py-12 text-center text-sm text-gray-500">
                  Sin resultados para "{query}". Prueba con otro término o abre /academy.
                </div>
              ) : (
                filteredCommands.map((cmd, idx) => {
                  const Icon = cmd.icon;
                  const isSelected = idx === selectedIndex;
                  return (
                    <button
                      key={cmd.id}
                      onClick={() => handleSelect(cmd.href)}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={cn("adm-command-item", isSelected && "is-selected")}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="adm-command-item-icon">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="adm-command-item-label m-0 truncate">{cmd.label}</p>
                          <p className="adm-command-item-meta m-0 truncate">{cmd.category}</p>
                        </div>
                      </div>
                      {isSelected && <span className="text-[10px] font-bold text-pink-400">Ir ↵</span>}
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer tips */}
            <div className="adm-command-footer">
              <div className="flex items-center gap-3">
                <span><kbd>↑↓</kbd> Navegar</span>
                <span><kbd>↵</kbd> Seleccionar</span>
                <span><kbd>esc</kbd> Cerrar</span>
              </div>
              <span className="font-bold">Rabbitty · ⌘K</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
