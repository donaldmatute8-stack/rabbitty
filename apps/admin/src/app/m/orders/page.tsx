"use client";

import { useState } from "react";
import { CheckCircle2, ChefHat, Clock, Loader2 } from "lucide-react";
import { toast } from "@rabbitty/ui";
import { useMobileAdmin } from "@/components/mobile/MobileShell";
import {
  Badge,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  MobileCard,
  ModuleUnavailable,
  relativeAge,
  money,
  timeShort,
} from "@/components/mobile/ui";
import { trpc } from "@/lib/trpc-client";

const NEXT_STATUS: Record<
  string,
  { status: "IN_PROGRESS" | "READY" | "SERVED"; label: string } | undefined
> = {
  PENDING: { status: "IN_PROGRESS", label: "Preparar" },
  IN_PROGRESS: { status: "READY", label: "Listo" },
  READY: { status: "SERVED", label: "Servido" },
};

const STATUS_LABEL: Record<string, string> = {
  PENDING: "Pendiente",
  IN_PROGRESS: "En preparación",
  READY: "Listo",
  SERVED: "Servido",
};

export default function MobileOrdersPage() {
  const data = useMobileAdmin();
  const enabled = data.mobileModules.includes("orders");
  const utils = trpc.useUtils();
  const [busyItem, setBusyItem] = useState<string | null>(null);

  const orders = trpc.kds.getOrders.useQuery(undefined, {
    enabled,
    refetchInterval: 15_000,
  });

  const updateStatus = trpc.kds.updateOrderItemStatus.useMutation({
    onSuccess: async () => {
      await utils.kds.getOrders.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  if (!enabled) return <ModuleUnavailable label="Pedidos" />;

  const active = (orders.data ?? []).filter((order) =>
    order.items.some((item) => item.status !== "SERVED"),
  );

  const advance = (orderItemId: string) => {
    // Releer el estado actual desde la cola evita mandar una transición vieja
    // si otro dispositivo ya movió el ítem.
    const item = (orders.data ?? [])
      .flatMap((order) => order.items)
      .find((row) => row.id === orderItemId);
    const next = item ? NEXT_STATUS[item.status] : undefined;
    if (!next) return;
    setBusyItem(orderItemId);
    updateStatus.mutate(
      { orderItemId, status: next.status },
      { onSettled: () => setBusyItem(null) },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] text-white/40">Cola de cocina</p>
          <p className="text-lg font-black">{active.length} comandas activas</p>
        </div>
        <button
          type="button"
          onClick={() => void orders.refetch()}
          disabled={orders.isFetching}
          className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-bold text-white/70 active:scale-95 disabled:opacity-50"
        >
          {orders.isFetching ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Clock className="h-3.5 w-3.5" />
          )}
          Actualizar
        </button>
      </div>

      {orders.isLoading && <LoadingBlock label="Cargando comandas…" />}
      {orders.error && (
        <ErrorBlock message={orders.error.message} onRetry={() => void orders.refetch()} />
      )}

      {!orders.isLoading && !orders.error && active.length === 0 && (
        <EmptyState
          title="Sin comandas activas"
          hint="Cuando entre un pedido a cocina aparecerá aquí. La lista se refresca sola cada 15 s."
          icon={<ChefHat className="h-6 w-6 text-white/30" />}
        />
      )}

      <div className="space-y-3">
        {active.map((order) => {
          const pending = order.items.filter((item) => item.status !== "SERVED");
          const age = relativeAge(order.createdAt);
          return (
            <MobileCard key={order.id} className="p-0">
              <div className="flex items-start justify-between gap-3 border-b border-white/5 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-black">
                    {order.tableNumber ? `Mesa ${order.tableNumber}` : order.customerName || "Para llevar"}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-white/40">
                    <Clock className="h-3 w-3" />
                    {timeShort(order.createdAt)} · hace {age}
                    {order.orderType ? ` · ${order.orderType}` : ""}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-black">{money(order.total)}</p>
                  <Badge tone={order.status === "PENDING_PAYMENT" ? "amber" : "green"}>
                    {order.status === "PENDING_PAYMENT" ? "Por cobrar" : "En curso"}
                  </Badge>
                </div>
              </div>

              <div className="divide-y divide-white/5">
                {pending.map((item) => {
                  const next = NEXT_STATUS[item.status];
                  return (
                    <div key={item.id} className="flex items-start gap-3 px-4 py-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/5 text-[11px] font-black text-white/70">
                        {item.quantity}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold leading-snug text-white">{item.name}</p>
                        {item.notes && (
                          <p className="mt-0.5 text-[10px] leading-snug text-amber-300/90">
                            Nota: {item.notes}
                          </p>
                        )}
                        {item.allergies && (
                          <p className="mt-0.5 text-[10px] font-bold leading-snug text-rose-300">
                            Alergias: {item.allergies}
                          </p>
                        )}
                        <div className="mt-1">
                          <Badge
                            tone={
                              item.status === "READY"
                                ? "green"
                                : item.status === "IN_PROGRESS"
                                  ? "amber"
                                  : "default"
                            }
                          >
                            {STATUS_LABEL[item.status] ?? item.status}
                          </Badge>
                        </div>
                      </div>
                      {next && (
                        <button
                          type="button"
                          onClick={() => advance(item.id)}
                          disabled={busyItem === item.id}
                          className="mt-0.5 flex shrink-0 items-center gap-1 rounded-xl bg-pink-500/15 px-2.5 py-1.5 text-[10px] font-black text-pink-300 active:scale-95 disabled:opacity-40"
                        >
                          {busyItem === item.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          {next.label}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </MobileCard>
          );
        })}
      </div>

      <p className="pb-2 text-center text-[10px] leading-relaxed text-white/30">
        Los estados se guardan en el servidor y respetan la sucursal activa. Cobro y cierre de
        cuenta siguen en el admin completo.
      </p>
    </div>
  );
}
