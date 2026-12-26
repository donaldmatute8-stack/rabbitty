'use client';

import { useEffect, useState } from 'react';
import {
  BarChart3,
  Bike,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  CreditCard,
  ExternalLink,
  Megaphone,
  Settings,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  ClipboardList,
} from 'lucide-react';
import { ActionTile, BusinessPage, PageHeader } from '@/components/business/BusinessUI';
import { PlatformBridge } from '@/lib/platform';

interface Biz {
  id: string;
  participationModel?: string | null;
  capabilities?: Record<string, unknown> | null;
}

export default function MorePage() {
  const [biz, setBiz] = useState<Biz | null>(null);
  const [cardAvailable, setCardAvailable] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
        const res = await fetch('/api/business', { headers: headers || undefined, cache: 'no-store' });
        const data = await res.json().catch(() => null);
        if (!alive || !data?.success || !data.business) return;
        const b = data.business as Biz;
        setBiz(b);
        if (b.participationModel === 'LITE') {
          const capsRes = await fetch(`/api/pay/capabilities?businessId=${encodeURIComponent(b.id)}`, { cache: 'no-store' });
          const caps = await capsRes.json().catch(() => null);
          if (alive) setCardAvailable(caps?.methods?.card?.available === true);
        }
      } catch {
        /* sin red: se muestran las secciones base */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const isLite = biz?.participationModel === 'LITE';
  const servicesEnabled = (biz?.capabilities as Record<string, unknown> | null)?.services === true;

  return (
    <BusinessPage>
      <PageHeader
        eyebrow="Portal de negocio"
        title="Más opciones"
        subtitle="Canjes, clientes, operación, dinero y configuración en un solo lugar."
      />
      <div className="bp-grid sm:grid-cols-2 lg:grid-cols-3">
        <ActionTile href="/business/clients" icon={Users} title="Clientes" subtitle="Historial, frecuencia y Bunz" />
        <ActionTile href="/business/redemptions" icon={ClipboardCheck} title="Canjes" subtitle="Certificados y reservas entregadas" />
        <ActionTile href="/business/orders" icon={ClipboardList} title="Pedidos" subtitle="App y plataformas" />
        <ActionTile href="/business/campaigns" icon={Megaphone} title="Campañas" subtitle="Oportunidades y promociones" />
        <ActionTile href="/business/pos-shifts" icon={ShieldCheck} title="Turnos POS" subtitle="Avisos y renovaciones de seguridad" />
        <ActionTile href="/business/marketplace" icon={Bike} title="Marketplace" subtitle="Uber Eats y agregadores" />
        <ActionTile href="/business/accounting" icon={BarChart3} title="Contabilidad" subtitle="Ventas por método y movimientos" />
        <ActionTile href="/business/reports" icon={BookOpen} title="Cuadre y reportes" subtitle="Corte oficial, impuestos y tickets" />
        <ActionTile href="/business/ledger" icon={Sparkles} title="Libro Bunz" subtitle="Auditoría de Bunz otorgados y canjeados" />
        {servicesEnabled ? (
          <>
            <ActionTile href="/business/services" icon={Ticket} title="Servicios" subtitle="Catálogo y precios por cita" />
            <ActionTile href="/business/agenda" icon={CalendarCheck} title="Agenda" subtitle="Citas del día y cobro de seña" />
          </>
        ) : null}
        {isLite && cardAvailable ? (
          <ActionTile href="/business/charge" icon={CreditCard} title="Cobrar con tarjeta" subtitle="Genera un cobro Rabbitty Pay" />
        ) : null}
        <ActionTile href="/business/settings" icon={Settings} title="Ajustes del negocio" subtitle="Datos, horario, PIN y Rabbitty Pay" />
        <ActionTile
          href={(process.env.NEXT_PUBLIC_ADMIN_URL || 'https://admin.rabbitty.me').replace(/\/$/, '')}
          icon={ExternalLink}
          title="Panel avanzado (Admin)"
          subtitle="POS, cocina, inventario, empleados y configuración completa"
        />
      </div>
    </BusinessPage>
  );
}
