'use client';

import { useRouter } from 'next/navigation';
import { Store, ScanLine, ClipboardList, Ticket, BarChart3, Settings } from 'lucide-react';
import { PlatformBridge } from '@/lib/platform';

/**
 * Navegación inferior propia del Portal de Negocio (web/TMA/móvil).
 * 5 destinos grandes, táctiles (≥56px), con "Más" como hub de secciones.
 */
export default function BusinessBottomNav({
  isLite,
  pathname,
}: {
  isLite: boolean;
  pathname: string | null;
}) {
  const router = useRouter();

  const items = isLite
    ? [
        { id: 'dashboard', label: 'Inicio', icon: Store, href: '/business' },
        { id: 'orders', label: 'Pedidos', icon: ClipboardList, href: '/business/orders' },
        { id: 'offers', label: 'Ofertas', icon: Ticket, href: '/business/offers' },
        { id: 'money', label: 'Dinero', icon: BarChart3, href: '/business/accounting' },
        { id: 'more', label: 'Más', icon: Settings, href: '/business/more' },
      ]
    : [
        { id: 'dashboard', label: 'Inicio', icon: Store, href: '/business' },
        { id: 'scan', label: 'Escáner', icon: ScanLine, href: '/business/scan' },
        { id: 'offers', label: 'Ofertas', icon: Ticket, href: '/business/offers' },
        { id: 'money', label: 'Dinero', icon: BarChart3, href: '/business/accounting' },
        { id: 'more', label: 'Más', icon: Settings, href: '/business/more' },
      ];

  const isActive = (href: string) => {
    if (href === '/business') return pathname === '/business';
    if (href === '/business/accounting') {
      return Boolean(
        pathname?.startsWith('/business/accounting') ||
          pathname?.startsWith('/business/reports') ||
          pathname?.startsWith('/business/ledger'),
      );
    }
    return Boolean(pathname?.startsWith(href));
  };

  return (
    <div
      className="bp-shell md:hidden fixed bottom-0 left-0 right-0 z-50 border-t"
      style={{
        background: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
        paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 8px)',
        boxShadow: '0 -8px 28px rgba(0,0,0,0.28)',
      }}
    >
      <nav aria-label="Navegación del negocio" className="flex items-stretch justify-around px-1 pt-1.5">
        {items.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                PlatformBridge.hapticFeedback('light');
                router.push(item.href);
              }}
              className="flex min-h-[60px] min-w-[56px] flex-1 flex-col items-center justify-center gap-1 rounded-xl border-none bg-transparent px-1 py-1.5"
              style={{ color: active ? '#E91E63' : 'var(--text-secondary)' }}
            >
              <Icon size={23} strokeWidth={active ? 2.6 : 2} />
              <span className="text-[12.5px] font-extrabold leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
