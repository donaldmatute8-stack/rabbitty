'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Store, Users, Settings, ScanLine, Ticket, ClipboardCheck, CreditCard, BarChart3, ClipboardList, CalendarCheck, Bike } from 'lucide-react';
import BusinessBottomNav from '@/components/business/BusinessBottomNav';
import { PlatformBridge } from '@/lib/platform';

export default function BusinessLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  // Modelo del negocio y acceso desde app nativa.
  // · Web/Telegram: el portal siempre está disponible.
  // · App nativa: solo para quien tiene negocio (afiliado). Un consumidor vuelve
  //   a la app. Así el afiliado LITE puede operar desde el teléfono.
  const [model, setModel] = useState<'POS' | 'LITE' | null>(null);
  // Solo se ofrece "Cobrar con tarjeta" si el negocio puede cobrarla:
  // capacidad rabbityPay + Stripe Connect. Si no, la opción no existe.
  const [cardAvailable, setCardAvailable] = useState(false);
  // Citas/servicios: solo si el nicho los declara en sus capacidades.
  const [servicesEnabled, setServicesEnabled] = useState(false);
  // Guard de rutas condicionales: espera a conocer modelo/capabilities.
  const [capsChecked, setCapsChecked] = useState(false);

  useEffect(() => {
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
          const caps = (data.business.capabilities ?? {}) as Record<string, unknown>;
          setServicesEnabled(caps.services === true);
          if (isLiteBiz) {
            fetch(`/api/pay/capabilities?businessId=${encodeURIComponent(data.business.id)}`, {
              cache: 'no-store',
            })
              .then((r) => r.json())
              .then((caps) => {
                if (!alive) return;
                setCardAvailable(caps?.methods?.card?.available === true);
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
        // Sin red no se bloquea la entrada: el portal mostrará el error.
      });
    return () => {
      alive = false;
    };
  }, [router]);

  const isLite = model === 'LITE';

  // Rutas que dependen de modelo/capabilities: si no aplican, regresan al panel.
  useEffect(() => {
    if (!model || !capsChecked) return;
    const needsCharge = pathname?.startsWith('/business/charge');
    const needsServices =
      pathname?.startsWith('/business/services') || pathname?.startsWith('/business/agenda');
    if ((needsCharge && !(isLite && cardAvailable)) || (needsServices && !servicesEnabled)) {
      router.replace('/business');
    }
  }, [pathname, model, capsChecked, isLite, cardAvailable, servicesEnabled, router]);

  const NAV_ITEMS = [
    { id: 'dashboard', label: 'Panel Principal', icon: Store, href: '/business' },
    // Cobro de monto libre con tarjeta: propio de LITE (POS ya tiene su caja).
    ...(isLite && cardAvailable
      ? [{ id: 'charge', label: 'Cobrar', icon: CreditCard, href: '/business/charge' }]
      : []),
    // Citas/servicios: reutilizable por cualquier nicho que lo declare.
    ...(servicesEnabled
      ? [
          { id: 'services', label: 'Servicios', icon: Ticket, href: '/business/services' },
          { id: 'agenda', label: 'Agenda', icon: CalendarCheck, href: '/business/agenda' },
        ]
      : []),
    // Módulos de LITE: pedidos (app + agregadores), contabilidad y marketplaces.
    ...(isLite
      ? [
          { id: 'orders', label: 'Pedidos', icon: ClipboardList, href: '/business/orders' },
          { id: 'ledger', label: 'Contabilidad', icon: BarChart3, href: '/business/accounting' },
          { id: 'marketplace', label: 'Marketplace', icon: Bike, href: '/business/marketplace' },
        ]
      : []),
    // LITE no tiene caja: el escáner es para dar/canjear puntos, no para cobrar.
    {
      id: 'scan',
      label: isLite ? 'Puntos y canjes' : 'Escáner (Caja)',
      icon: ScanLine,
      href: '/business/scan',
    },
    {
      id: 'offers',
      label: isLite ? 'Ofertas' : 'Ofertas · Stock',
      icon: Ticket,
      href: '/business/offers',
    },
    { id: 'redemptions', label: 'Canjes', icon: ClipboardCheck, href: '/business/redemptions' },
    { id: 'clients', label: 'Mis Clientes', icon: Users, href: '/business/clients' },
    { id: 'settings', label: 'Configuración', icon: Settings, href: '/business/settings' },
  ];

  return (
    <div className="flex h-screen" style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      {/* Sidebar for Desktop */}
      <aside
        className="hidden md:flex flex-col w-64 p-6 shrink-0"
        style={{ background: 'var(--bg-elevated)', borderRight: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center gap-3 mb-10">
          <div className="w-10 h-10 bg-black rounded-xl flex items-center justify-center">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
              <polyline points="9 22 9 12 15 12 15 22"></polyline>
            </svg>
          </div>
          <div>
            <h2 className="text-xl font-black text-(--text-primary) tracking-tight leading-none">Rabbitty</h2>
            <p className="text-xs text-(--text-muted) font-bold tracking-wide uppercase mt-0.5">Business</p>
          </div>
        </div>

        <nav className="flex flex-col gap-2 flex-1">
          {NAV_ITEMS.map((item) => (
            <NavItem 
              key={item.id}
              active={pathname === item.href} 
              onClick={() => router.push(item.href)} 
              icon={<item.icon size={20} />} 
              label={item.label} 
            />
          ))}
        </nav>

        <div className="mt-auto">
          <button 
            onClick={() => router.push('/')}
            className="flex items-center gap-3 w-full p-3 rounded-xl text-left text-sm font-semibold text-(--text-muted) hover:bg-(--bg-pressed) hover:text-(--text-primary) transition-colors border-none cursor-pointer"
          >
            <span className="text-lg">↩️</span>
            Modo Usuario
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto relative pb-28 md:pb-0" style={{ background: 'var(--bg-primary)' }}>
        {children}
      </main>

      {/* Navegación móvil propia del portal (no la del consumidor) */}
      <BusinessBottomNav isLite={isLite} pathname={pathname} />
    </div>
  );
}

function NavItem({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl p-3 text-left text-[15px] font-semibold transition-colors"
      style={{
        background: active ? 'var(--rabbitty-pink)' : 'transparent',
        color: active ? '#FFFFFF' : 'var(--text-secondary)',
      }}
    >
      <span className="flex items-center justify-center w-6 h-6">{icon}</span>
      {label}
    </button>
  );
}
