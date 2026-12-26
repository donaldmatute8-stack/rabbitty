'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Store,
  Users,
  Settings,
  ScanLine,
  Ticket,
  ClipboardCheck,
  CreditCard,
  BarChart3,
  ClipboardList,
  CalendarCheck,
  Bike,
  Megaphone,
  BookOpen,
  ShieldCheck,
  LayoutDashboard,
  Layers,
  LogOut,
} from 'lucide-react';
import BusinessBottomNav from '@/components/business/BusinessBottomNav';
import { PlatformBridge } from '@/lib/platform';

type NavItemDef = {
  id: string;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  href: string;
};

type NavGroup = { title: string; items: NavItemDef[] };

export default function BusinessLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [model, setModel] = useState<'POS' | 'LITE' | null>(null);
  const [cardAvailable, setCardAvailable] = useState(false);
  const [servicesEnabled, setServicesEnabled] = useState(false);
  const [capsChecked, setCapsChecked] = useState(false);
  const [businessName, setBusinessName] = useState('');
  const [nativeBlocked, setNativeBlocked] = useState(
    () => typeof window !== 'undefined' && PlatformBridge.isNative(),
  );
  const isLoginRoute = pathname === '/business/login';

  useEffect(() => {
    // App nativa = app de consumo (App Store 2.1/3.1.1): el portal de negocio
    // solo vive en web/Telegram. Redirige antes de pedir /api/business.
    if (PlatformBridge.isNative()) {
      setNativeBlocked(true);
      router.replace('/');
      return;
    }
    if (isLoginRoute) return;
    let alive = true;
    PlatformBridge.getAuthHeaders()
      .then((headers) => fetch('/api/business', { headers }))
      .then(async (res) => {
        if (!alive) return;
        if (!res.ok) {
          if (PlatformBridge.isNative()) router.replace('/');
          return;
        }
        const data = await res.json().catch(() => null);
        if (!alive) return;
        if (data?.success && data.business) {
          const isLiteBiz = data.business.participationModel === 'LITE';
          setModel(isLiteBiz ? 'LITE' : 'POS');
          setBusinessName(String(data.business.name || ''));
          const caps = (data.business.capabilities ?? {}) as Record<string, unknown>;
          setServicesEnabled(caps.services === true);
          if (isLiteBiz) {
            fetch(`/api/pay/capabilities?businessId=${encodeURIComponent(data.business.id)}`, {
              cache: 'no-store',
            })
              .then((r) => r.json())
              .then((c) => {
                if (!alive) return;
                setCardAvailable(c?.methods?.card?.available === true);
              })
              .catch(() => {})
              .finally(() => {
                if (alive) setCapsChecked(true);
              });
          } else {
            setCapsChecked(true);
          }
          return;
        }
        if (PlatformBridge.isNative()) router.replace('/');
      })
      .catch(() => {
        /* sin red: la página muestra su error */
      });
    return () => {
      alive = false;
    };
  }, [router, isLoginRoute]);

  const isLite = model === 'LITE';

  // Rutas condicionales por modelo/capabilities → regresan al panel.
  useEffect(() => {
    if (!model || !capsChecked) return;
    const needsCharge = pathname?.startsWith('/business/charge');
    const needsServices =
      pathname?.startsWith('/business/services') || pathname?.startsWith('/business/agenda');
    if ((needsCharge && !(isLite && cardAvailable)) || (needsServices && !servicesEnabled)) {
      router.replace('/business');
    }
  }, [pathname, model, capsChecked, isLite, cardAvailable, servicesEnabled, router]);

  if (nativeBlocked) return null;
  // El login de negocio es una pantalla pública sin shell del portal.
  if (isLoginRoute) return <>{children}</>;

  const navGroups: NavGroup[] = [
    {
      title: 'Principal',
      items: [
        { id: 'dashboard', label: 'Inicio', icon: LayoutDashboard, href: '/business' },
        { id: 'campaigns', label: 'Motor de crecimiento', icon: Megaphone, href: '/business/campaigns' },
      ],
    },
    {
      title: 'Operación',
      items: [
        ...(isLite && cardAvailable
          ? [{ id: 'charge', label: 'Cobrar con tarjeta', icon: CreditCard, href: '/business/charge' }]
          : []),
        {
          id: 'scan',
          label: isLite ? 'Puntos y canjes' : 'Escáner (Caja)',
          icon: ScanLine,
          href: '/business/scan',
        },
        { id: 'orders', label: 'Pedidos', icon: ClipboardList, href: '/business/orders' },
        { id: 'redemptions', label: 'Canjes', icon: ClipboardCheck, href: '/business/redemptions' },
        { id: 'clients', label: 'Clientes', icon: Users, href: '/business/clients' },
        ...(servicesEnabled
          ? [
              { id: 'services', label: 'Servicios', icon: Ticket, href: '/business/services' },
              { id: 'agenda', label: 'Agenda', icon: CalendarCheck, href: '/business/agenda' },
            ]
          : []),
        { id: 'pos-shifts', label: 'Turnos POS', icon: ShieldCheck, href: '/business/pos-shifts' },
        { id: 'marketplace', label: 'Marketplace', icon: Bike, href: '/business/marketplace' },
      ],
    },
    {
      title: 'Crecimiento',
      items: [
        { id: 'offers', label: 'Ofertas y stock', icon: Layers, href: '/business/offers' },
        { id: 'campaigns-2', label: 'Campañas', icon: Megaphone, href: '/business/campaigns' },
      ],
    },
    {
      title: 'Dinero',
      items: [
        { id: 'accounting', label: 'Contabilidad', icon: BarChart3, href: '/business/accounting' },
        { id: 'reports', label: 'Cuadre y reportes', icon: BookOpen, href: '/business/reports' },
        { id: 'ledger', label: 'Libro', icon: BookOpen, href: '/business/ledger' },
      ],
    },
    {
      title: 'Configuración',
      items: [{ id: 'settings', label: 'Ajustes del negocio', icon: Settings, href: '/business/settings' }],
    },
  ];

  return (
    <div className="bp-shell flex h-screen" style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      {/* Sidebar escritorio agrupado */}
      <aside
        className="hidden md:flex w-[272px] shrink-0 flex-col border-r"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-3 px-5 pb-4 pt-5">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-2xl"
            style={{ background: 'var(--rabbitty-pink)', color: '#fff' }}
          >
            <Store size={22} />
          </div>
          <div className="min-w-0">
            <p className="m-0 text-lg font-black leading-none tracking-tight">Rabbitty</p>
            <p className="m-0 mt-1 text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--text-secondary)' }}>
              Business
            </p>
          </div>
        </div>
        {businessName ? (
          <div className="mx-5 mb-3 rounded-2xl px-3 py-2.5" style={{ background: 'var(--bg-subtle)' }}>
            <p className="m-0 truncate text-sm font-black">{businessName}</p>
            <p className="m-0 mt-0.5 text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Portal de negocio
            </p>
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto px-3 pb-4">
          {navGroups.map((group) => (
            <div key={group.title} className="mb-4">
              <p
                className="m-0 px-3 pb-1.5 pt-1 text-[11px] font-black uppercase tracking-[0.16em]"
                style={{ color: 'var(--text-muted)' }}
              >
                {group.title}
              </p>
              <nav className="flex flex-col gap-1">
                {group.items.map((item) => (
                  <NavItem
                    key={item.id}
                    active={
                      item.href === '/business'
                        ? pathname === '/business'
                        : Boolean(pathname?.startsWith(item.href))
                    }
                    onClick={() => router.push(item.href)}
                    icon={<item.icon size={19} />}
                    label={item.label}
                  />
                ))}
              </nav>
            </div>
          ))}
        </div>

        <div className="border-t p-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => router.push('/')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold"
            style={{ color: 'var(--text-secondary)' }}
          >
            <LogOut size={18} /> Modo usuario
          </button>
        </div>
      </aside>

      <main className="relative flex-1 overflow-y-auto pb-28 md:pb-0" style={{ background: 'var(--bg-primary)' }}>
        {children}
      </main>

      <BusinessBottomNav isLite={isLite} pathname={pathname} />
    </div>
  );
}

function NavItem({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] font-semibold transition-colors"
      style={{
        background: active ? 'rgba(233,30,99,0.14)' : 'transparent',
        color: active ? '#E91E63' : 'var(--text-secondary)',
      }}
    >
      <span className="flex items-center justify-center">{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  );
}
