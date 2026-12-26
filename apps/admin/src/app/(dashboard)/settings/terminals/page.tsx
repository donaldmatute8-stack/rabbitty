"use client";

/**
 * ── Terminales POS (Fase 5 del ADR-014) ──
 *
 * Vista de administración: qué dispositivos están autorizados, quién tiene el
 * turno abierto, cuándo se vieron por última vez y solicitudes de
 * reautorización pendientes.
 *
 * Vincular una terminal SIEMPRE se hace desde el dispositivo (/pos/link), no
 * desde aquí: el secreto del dispositivo nunca viaja a este panel.
 */

import { useState } from "react";
import Link from "next/link";
import { trpc } from "../../../../lib/trpc-client";
import { Card, Badge, Button, toast } from "@rabbitty/ui";
import {
  POS_SHIFT_TERMS_VERSION,
  POS_SHIFT_TERMS_TITLE,
  POS_SHIFT_TERMS_SECTIONS,
} from "@rabbitty/api/services/posShiftTerms";
import {
  Ban,
  AlertTriangle,
  CheckCircle2,
  Clock,
  History,
  KeyRound,
  Loader2,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Store,
  UserRound,
  Wifi,
} from "lucide-react";
import { TeamTabs } from "../../../../components/TeamTabs";

function fmt(value?: string | Date | null) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
}

function statusBadge(status: string, expired: boolean) {
  if (status === "REVOKED") return <Badge variant="danger">Revocada</Badge>;
  if (expired) return <Badge variant="warning">Vencida</Badge>;
  return <Badge variant="success">Activa</Badge>;
}

export default function PosTerminalsPage() {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [renewSessionId, setRenewSessionId] = useState<string | null>(null);
  const [renewAccepted, setRenewAccepted] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");

  const feature = trpc.posTerminals.featureEnabled.useQuery(undefined, { retry: false });
  const overview = trpc.posTerminals.overview.useQuery(undefined, { retry: false });
  // Diagnóstico sin Sentry: explica en segundos por qué un POS no abre.
  const diagnose = trpc.posTerminals.diagnose.useQuery(undefined, {
    retry: false,
    refetchInterval: 60_000,
  });
  const expiringShifts = trpc.posTerminals.expiringShifts.useQuery(
    // Incluye los vencidos dentro de la ventana de gracia (24 h): el owner
    // todavía puede renovar antes de que el empleado tenga que usar su PIN.
    { expiringWithinHours: 72, includeExpired: true },
    { retry: false, refetchInterval: 60_000 },
  );

  const utils = trpc.useUtils();

  const { data: stationsData } = trpc.stations.list.useQuery();
  const setKind = trpc.posTerminals.setKind.useMutation({
    onSuccess: () => { utils.posTerminals.overview.invalidate(); toast.success("Tipo de dispositivo actualizado"); },
    onError: (e) => toast.error(e.message),
  });

  const setStation = trpc.posTerminals.setStation.useMutation({
    onSuccess: () => { utils.posTerminals.list.invalidate(); toast.success("Estación de la terminal actualizada"); },
    onError: (e: { message: string }) => toast.error(e.message),
  });

  const setRegister = trpc.posTerminals.setRegister.useMutation({
    onSuccess: () => { utils.posTerminals.overview.invalidate(); utils.posTerminals.list.invalidate(); toast.success("Caja de la terminal actualizada"); },
    onError: (e: { message: string }) => toast.error(e.message),
  });

  const revoke = trpc.posTerminals.revoke.useMutation({
    onSuccess: () => {
      toast.success("Terminal revocada. No podrá abrir nuevas sesiones.");
      utils.posTerminals.overview.invalidate();
    },
    onError: (err) => toast.error(err.message),
    onSettled: () => setBusyId(null),
  });

  const endShift = trpc.posTerminals.forceEndShift.useMutation({
    onSuccess: (data) => {
      toast.success(data.closed ? "Turno cerrado en la terminal." : "Esa terminal no tenía turno abierto.");
      utils.posTerminals.overview.invalidate();
    },
    onError: (err) => toast.error(err.message),
    onSettled: () => setBusyId(null),
  });

  const renewShift = trpc.posTerminals.renewOperatorShift.useMutation({
    onSuccess: (res) => {
      toast.success(`Turno renovado hasta ${fmt(res.newExpiresAt)}`);
      setRenewSessionId(null);
      setRenewAccepted(false);
      utils.posTerminals.overview.invalidate();
      utils.posTerminals.expiringShifts.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const registersList = trpc.registers.list.useQuery(undefined, { retry: false });
  const createRegister = trpc.registers.create.useMutation({
    onSuccess: () => {
      toast.success("Caja creada");
      setNewCode("");
      setNewName("");
      utils.registers.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const updateRegister = trpc.registers.update.useMutation({
    onSuccess: () => utils.registers.list.invalidate(),
    onError: (e) => toast.error(e.message),
  });

  const history = trpc.posTerminals.shiftHistory.useInfiniteQuery(
    { limit: 20 },
    { getNextPageParam: (last) => last.nextCursor ?? undefined, retry: false },
  );

  const terminals = overview.data?.terminals ?? [];
  const shifts = history.data?.pages.flatMap((p) => p.items) ?? [];
  const pending = overview.data?.pendingRequests ?? [];
  const expiring = expiringShifts.data ?? [];
  const renewTarget = expiring.find((s) => s.sessionId === renewSessionId) ?? null;
  const enabled = feature.data?.enabled === true;

  return (
    <div className="adm-page min-h-full p-4 sm:p-6">
      <TeamTabs />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="m-0 text-[10px] font-black uppercase tracking-[0.25em] text-pink-500">Operación</p>
          <h1 className="m-0 mt-1 text-2xl font-black">Terminales POS</h1>
          <p className="m-0 mt-1 max-w-xl text-sm text-gray-500">
            Dispositivos autorizados para cobrar sin la sesión del administrador. El turno del empleado se
            identifica con su PIN.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={enabled ? "success" : "warning"}>
            {enabled ? "Modo terminal activo" : "Modo terminal apagado"}
          </Badge>
          <Button variant="secondary" onClick={() => overview.refetch()} disabled={overview.isFetching}>
            <RefreshCw className={`mr-1.5 h-4 w-4 ${overview.isFetching ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
        </div>
      </div>

      {/* ── Cajas: catálogo por sucursal (turno y terminal se atan a una) ── */}
      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Store className="h-4 w-4 text-pink-500" />
          <p className="m-0 text-sm font-black">Cajas de la sucursal</p>
          <Badge variant="default">{(registersList.data ?? []).length}</Badge>
          <span className="text-[11px] text-gray-500">
            Cada caja abre su propio turno. Una terminal de caja se asigna a una sola.
          </span>
        </div>

        <div className="space-y-1.5">
          {(registersList.data ?? []).map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2"
            >
              <div className="min-w-0">
                <p className="m-0 truncate text-[12.5px] font-black text-white">
                  {r.name} <span className="text-gray-500">· {r.code}</span>
                  <span className="ml-1.5 text-[10px] font-bold text-gray-500">
                    {terminals.filter((t) => ((t as { registerId?: string }).registerId ?? "MAIN") === r.code).length} terminal(es)
                  </span>
                </p>
                {r.location ? (
                  <p className="m-0 truncate text-[10.5px] text-gray-500">{r.location}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => updateRegister.mutate({ id: r.id, isActive: !r.isActive })}
                className={`rounded-full px-2.5 py-1 text-[10px] font-black ${
                  r.isActive
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-white/5 text-gray-400"
                }`}
              >
                {r.isActive ? "Activa" : "Inactiva"}
              </button>
            </div>
          ))}
          {(registersList.data ?? []).length === 0 && (
            <p className="m-0 text-[11.5px] text-gray-500">
              Aún no hay cajas. Crea la primera (por ejemplo, Caja 2).
            </p>
          )}
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-[110px_1fr_auto]">
          <input
            value={newCode}
            onChange={(e) => setNewCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 12))}
            placeholder="C2"
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-pink-500"
          />
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value.slice(0, 60))}
            placeholder="Caja 2 · barra"
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-pink-500"
          />
          <Button
            variant="secondary"
            disabled={newCode.trim().length < 1 || newName.trim().length < 2 || createRegister.isPending}
            onClick={() => createRegister.mutate({ code: newCode.trim(), name: newName.trim() })}
          >
            {createRegister.isPending ? "Creando…" : "Agregar caja"}
          </Button>
        </div>
      </Card>

      <Card className="p-4">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {diagnose.data?.ok ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          ) : (
            <AlertTriangle className={`h-4 w-4 ${diagnose.data ? "text-amber-500" : "text-gray-400"}`} />
          )}
          <p className="m-0 text-sm font-black">Diagnóstico de la sucursal</p>
          {diagnose.data && (
            <Badge variant={diagnose.data.ok ? "success" : "warning"}>
              {diagnose.data.ok ? "Todo en orden" : `${diagnose.data.issues.length} punto(s) a revisar`}
            </Badge>
          )}
        </div>

        {diagnose.isLoading ? (
          <p className="m-0 text-xs text-gray-500">Revisando terminales, staff y turnos…</p>
        ) : diagnose.error ? (
          <p className="m-0 text-xs text-rose-500">{diagnose.error.message}</p>
        ) : diagnose.data ? (
          <>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-gray-600 dark:text-gray-300 sm:grid-cols-4">
              <div>
                <span className="block text-[9px] font-bold uppercase text-gray-400">Sucursal</span>
                {diagnose.data.branchName ?? "—"} · {diagnose.data.branchActive ? "activa" : "inactiva"}
              </div>
              <div>
                <span className="block text-[9px] font-bold uppercase text-gray-400">Terminales</span>
                {diagnose.data.terminals.filter((t) => t.usable).length} de {diagnose.data.terminals.length} usables
              </div>
              <div>
                <span className="block text-[9px] font-bold uppercase text-gray-400">Staff con PIN</span>
                {diagnose.data.staffWithPin}
              </div>
              <div>
                <span className="block text-[9px] font-bold uppercase text-gray-400">Turnos abiertos</span>
                {diagnose.data.activeOperators}
              </div>
            </div>
            {diagnose.data.issues.length > 0 && (
              <ul className="m-0 mt-2 list-disc space-y-1 pl-4 text-[11px] text-amber-700 dark:text-amber-300">
                {diagnose.data.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            )}
          </>
        ) : null}
      </Card>

      {!enabled && (
        <Card className="border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="m-0 text-sm font-bold text-amber-800 dark:text-amber-300">El modelo de terminal está apagado</p>
          <p className="m-0 mt-1 text-xs text-amber-700 dark:text-amber-200/80">
            El POS seguirá usando la sesión del administrador. Para habilitarlo, activa
            <code className="mx-1 rounded bg-black/10 px-1 py-0.5 text-[11px]">POS_TERMINAL_SESSIONS=1</code>
            en el entorno y vuelve a desplegar.
          </p>
        </Card>
      )}

      {/* Cómo se asigna (lo que más pregunta el equipo) */}
      <Card className="border-cyan-500/20 bg-cyan-500/5 p-4">
        <p className="m-0 text-[10px] font-black uppercase tracking-widest text-cyan-500">Cómo se asigna</p>
        <div className="mt-2 grid gap-2 text-[11px] text-gray-600 dark:text-gray-300 sm:grid-cols-2 lg:grid-cols-4">
          <p className="m-0"><strong>Tipo</strong><br />Caja cobra · Comandero toma pedidos · KDS cocina.</p>
          <p className="m-0"><strong>Caja / gaveta</strong><br />Nombre del corte (por defecto <span className="font-mono">MAIN</span>). Mismo nombre = mismo corte.</p>
          <p className="m-0"><strong>Estación fija</strong><br />A dónde manda los pedidos (comandero/KDS).</p>
          <p className="m-0"><strong>Empleado</strong><br />No se asigna aquí: abre turno con su PIN en el POS.</p>
        </div>
        <p className="m-0 mt-2 text-[10px] text-gray-500">
          Nada es automático: cada terminal se configura en su tarjeta. El dispositivo se asigna a la caja; la persona se asigna al turno.
          {" "}
          <Link href="/academy" className="font-bold text-cyan-500 underline">
            Ver guía completa
          </Link>
        </p>
      </Card>

      {/* Turnos por vencer */}
      {expiring.length > 0 && (
        <Card className="p-4 border-amber-500/30 bg-amber-500/5">
          <div className="mb-3 flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-500" />
            <p className="m-0 text-sm font-black">Turnos POS por vencer</p>
            <Badge variant="warning">{expiring.length}</Badge>
          </div>
          <p className="m-0 mb-3 text-xs text-gray-500">
            Los turnos de empleados vencen automáticamente. El propietario puede renovarlos con un clic aceptando los términos.
          </p>
          <div className="space-y-2">
            {expiring.map((s) => {
              const ms = s.remainingMs ?? 0;
              const urgent = ms <= 30 * 60_000;
              const soon = ms <= 2 * 3_600_000;
              return (
                <div
                  key={s.sessionId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 px-3 py-2.5 dark:border-white/10"
                >
                  <div className="min-w-0">
                    <p className="m-0 truncate text-sm font-bold">
                      {s.staffName} · {s.terminalName}
                    </p>
                    <p className="m-0 text-[11px] text-gray-500">
                      {s.businessName ? `${s.businessName} · ` : ""}
                      vence {fmt(s.expiresAt)}
                      {s.expired ? " · vencido" : ` · ${Math.max(1, Math.round(ms / 60_000))} min`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={urgent ? "danger" : soon ? "warning" : "default"}>
                      {s.expired ? "Vencido" : urgent ? "Urgente" : soon ? "Pronto" : "Aviso"}
                    </Badge>
                    {s.canRenew ? (
                      <Button
                        size="sm"
                        onClick={() => {
                          setRenewSessionId(s.sessionId);
                          setRenewAccepted(false);
                        }}
                      >
                        <ShieldCheck className="mr-1 h-3.5 w-3.5" /> Renovar
                      </Button>
                    ) : (
                      <span className="text-[11px] text-gray-400">{s.reason ?? "No renovable"}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Solicitudes pendientes */}
      {pending.length > 0 && (
        <Card className="p-4">
          <div className="mb-3 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-pink-500" />
            <p className="m-0 text-sm font-black">Solicitudes pendientes</p>
          </div>
          <div className="space-y-2">
            {pending.map((r) => (
              <Link
                key={r.code}
                href={`/pos/auth?code=${r.code}`}
                className="flex items-center justify-between rounded-xl border border-gray-200 px-3 py-2.5 hover:border-pink-400 dark:border-white/10"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold">{r.terminalName}</span>
                  <span className="block text-[11px] text-gray-500">
                    {r.requestedHours} h · vence {fmt(r.expiresAt)}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="rounded-lg bg-pink-500/10 px-2 py-1 text-xs font-black tracking-widest text-pink-500">
                    {r.code}
                  </span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                </span>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {/* Terminales */}
      {overview.isLoading ? (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando terminales…
        </div>
      ) : overview.error ? (
        <Card className="p-4">
          <p className="m-0 text-sm font-bold text-red-500">No se pudieron cargar las terminales</p>
          <p className="m-0 mt-1 text-xs text-gray-500">{overview.error.message}</p>
        </Card>
      ) : terminals.length === 0 ? (
        <Card className="p-6 text-center">
          <MonitorSmartphone className="mx-auto mb-2 h-8 w-8 text-gray-400" />
          <p className="m-0 text-sm font-black">Aún no hay terminales vinculadas</p>
          <p className="m-0 mx-auto mt-1 max-w-md text-xs text-gray-500">
            Abre <code className="rounded bg-black/5 px-1 dark:bg-white/10">/pos/link</code> en el dispositivo que
            quieres usar como caja e inicia sesión como administrador. El secreto del dispositivo nunca sale de él.
          </p>
        </Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {terminals.map((t) => {
            const busy = busyId === t.id;
            const isActive = t.status === "ACTIVE" && !t.expired;
            return (
              <Card key={t.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-500/10 text-pink-500">
                      <MonitorSmartphone className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="m-0 truncate text-sm font-black">{t.name}</p>
                      <p className="m-0 text-[11px] text-gray-500">
                        {t.platform || "web"} · alta {fmt(t.authorizedAt)}
                      </p>
                    </div>
                  </div>
                  {statusBadge(t.status, t.expired)}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg bg-gray-50 p-2 dark:bg-white/5">
                    <p className="m-0 font-bold uppercase text-gray-400">Última conexión</p>
                    <p className="m-0 mt-0.5 font-bold">{fmt(t.lastSeenAt)}</p>
                  </div>
                  <div className="rounded-lg bg-gray-50 p-2 dark:bg-white/5">
                    <p className="m-0 font-bold uppercase text-gray-400">Autorización vence</p>
                    <p className="m-0 mt-0.5 font-bold">{fmt(t.expiresAt)}</p>
                  </div>
                </div>

                <div className="mt-3">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Tipo de dispositivo
                  </label>
                  <select
                    value={(t as { kind?: string }).kind ?? "CASHIER"}
                    onChange={(e) => setKind.mutate({ terminalId: t.id, kind: e.target.value as "CASHIER" | "COMANDERO" | "KDS" })}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-xs text-white outline-none"
                  >
                    <option value="CASHIER">Caja (cobra)</option>
                    <option value="COMANDERO">Comandero (solo toma pedidos)</option>
                    <option value="KDS">Pantalla de cocina</option>
                  </select>
                </div>

                <div className="mt-3">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Caja / gaveta
                  </label>
                  <div className="mt-1">
                    {(() => {
                      const current = (t as { registerId?: string }).registerId ?? "MAIN";
                      const list = registersList.data ?? [];
                      return (
                        <select
                          value={current}
                          onChange={(e) => {
                            const next = e.target.value;
                            if (next !== current) setRegister.mutate({ terminalId: t.id, registerId: next });
                          }}
                          className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-xs text-white outline-none"
                        >
                          {list
                            .filter((r) => r.isActive)
                            .map((r) => (
                              <option key={r.id} value={r.code}>
                                {r.name} · {r.code}
                              </option>
                            ))}
                          {!list.some((r) => r.code === current) && (
                            <option value={current}>{current} (sin catálogo)</option>
                          )}
                        </select>
                      );
                    })()}
                  </div>
                  <p className="m-0 mt-1 text-[10px] text-gray-500">
                    Varias cajas por sucursal: la terminal abre el turno en esta gaveta.
                  </p>
                </div>

                <div className="mt-3">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Estación fija
                  </label>
                  <select
                    value={(t as { stationId?: string | null }).stationId ?? ""}
                    onChange={(e) => setStation.mutate({ terminalId: t.id, stationId: e.target.value || null })}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-xs text-white outline-none"
                  >
                    <option value="">Sin estación (elige la pantalla)</option>
                    {(stationsData ?? []).map((st) => (
                      <option key={st.id} value={st.id}>{st.name}</option>
                    ))}
                  </select>
                </div>

                {t.activeOperator ? (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2">
                    <div className="min-w-0">
                      <p className="m-0 flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        <UserRound className="h-3 w-3" /> Turno abierto
                      </p>
                      <p className="m-0 truncate text-xs font-bold">
                        {t.activeOperator.name}
                        {t.activeOperator.role ? ` · ${t.activeOperator.role}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setBusyId(t.id);
                        endShift.mutate({ terminalId: t.id });
                      }}
                      className="shrink-0 rounded-lg border border-emerald-500/40 px-2.5 py-1.5 text-[10px] font-black text-emerald-700 hover:bg-emerald-500/10 disabled:opacity-40 dark:text-emerald-300"
                    >
                      Cerrar turno
                    </button>
                  </div>
                ) : (
                  <p className="m-0 mt-3 flex items-center gap-1 text-[11px] text-gray-400">
                    <Clock className="h-3 w-3" /> Sin turno abierto
                  </p>
                )}

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-100 pt-3 dark:border-white/5">
                  <p className="m-0 flex items-center gap-1 text-[10px] text-gray-400">
                    <Wifi className={`h-3 w-3 ${isActive ? "text-emerald-500" : "text-gray-400"}`} />
                    {isActive ? "Puede abrir sesión" : "No puede abrir sesión"}
                  </p>
                  <button
                    type="button"
                    disabled={busy || t.status === "REVOKED"}
                    onClick={() => {
                      if (!window.confirm(`¿Revocar "${t.name}"? Dejará de poder abrir el POS hasta vincularla de nuevo.`)) return;
                      setBusyId(t.id);
                      revoke.mutate({ terminalId: t.id });
                    }}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-red-600 hover:bg-red-500/10 disabled:opacity-40 dark:text-red-400"
                  >
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="h-3.5 w-3.5" />}
                    Revocar
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Historial de turnos */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-pink-500" />
            <p className="m-0 text-sm font-black">Historial de turnos</p>
          </div>
          <span className="text-[11px] text-gray-400">{shifts.length} recientes</span>
        </div>

        {history.isLoading ? (
          <p className="m-0 flex items-center gap-2 text-xs text-gray-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Cargando…
          </p>
        ) : shifts.length === 0 ? (
          <p className="m-0 text-xs text-gray-500">Todavía no hay turnos registrados en esta sucursal.</p>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-white/5">
            {shifts.map((sh) => {
              const open = !sh.endedAt;
              return (
                <div key={sh.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="m-0 truncate text-xs font-bold">
                      {sh.staffName}
                      {sh.staffRole ? <span className="ml-1 font-normal text-gray-400">· {sh.staffRole}</span> : null}
                    </p>
                    <p className="m-0 truncate text-[10.5px] text-gray-500">
                      {sh.terminalName} · {fmt(sh.startedAt)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    {open ? (
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-black text-emerald-600 dark:text-emerald-400">
                        Abierto
                      </span>
                    ) : (
                      <span className="text-[10.5px] font-bold text-gray-500">
                        {sh.durationMinutes != null ? `${sh.durationMinutes} min` : "—"}
                      </span>
                    )}
                    {!open && <p className="m-0 text-[10px] text-gray-400">cerró {fmt(sh.endedAt)}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {history.hasNextPage && (
          <div className="mt-3 text-center">
            <Button
              variant="ghost"
              size="sm"
              disabled={history.isFetchingNextPage}
              onClick={() => history.fetchNextPage()}
            >
              {history.isFetchingNextPage ? "Cargando…" : "Cargar más"}
            </Button>
          </div>
        )}
      </Card>

      <Card className="p-4">
        <div className="flex items-start gap-2">
          <ShieldOff className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
          <p className="m-0 text-[11px] leading-relaxed text-gray-500">
            Revocar no borra el historial de ventas: solo impide que ese dispositivo abra una sesión nueva. Para
            volver a usarlo, abre <code className="rounded bg-black/5 px-1 dark:bg-white/10">/pos/link</code> en el
            dispositivo con una cuenta de administrador, o genera una reautorización desde el propio POS.
          </p>
        </div>
      </Card>

      {renewTarget && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-4 sm:items-center">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#121214]">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="m-0 text-[10px] font-black uppercase tracking-widest text-amber-500">Autorización requerida</p>
                <h2 className="m-0 mt-1 text-lg font-black">{POS_SHIFT_TERMS_TITLE}</h2>
                <p className="m-0 mt-1 text-xs text-gray-500">
                  {renewTarget.staffName} · {renewTarget.terminalName}
                  {renewTarget.businessName ? ` · ${renewTarget.businessName}` : ""}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setRenewSessionId(null);
                  setRenewAccepted(false);
                }}
              >
                Cerrar
              </Button>
            </div>

            <div className="mb-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-800 dark:text-amber-200">
              <p className="m-0 font-bold">Vencimiento actual: {fmt(renewTarget.expiresAt)}</p>
              <p className="m-0 mt-1">
                Al autorizar, el turno se extenderá por 8 horas desde el vencimiento actual si aún no vence, o desde ahora si ya venció.
              </p>
            </div>

            <div className="space-y-4 rounded-xl border border-gray-200 p-4 text-sm dark:border-white/10">
              <p className="m-0 text-[11px] font-bold uppercase tracking-wider text-gray-400">Versión {POS_SHIFT_TERMS_VERSION}</p>
              {POS_SHIFT_TERMS_SECTIONS.map((section) => (
                <section key={section.title}>
                  <h3 className="m-0 text-sm font-black">{section.title}</h3>
                  <div className="mt-1 space-y-2 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                    {section.paragraphs.map((p) => (
                      <p key={p} className="m-0">{p}</p>
                    ))}
                  </div>
                </section>
              ))}
            </div>

            <label className="mt-4 flex items-start gap-3 rounded-xl border border-gray-200 p-3 text-xs dark:border-white/10">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4"
                checked={renewAccepted}
                onChange={(e) => setRenewAccepted(e.target.checked)}
              />
              <span>
                Soy el propietario o tengo facultades para autorizar esta renovación. He leído y acepto la{" "}
                <strong>{POS_SHIFT_TERMS_TITLE}</strong> versión {POS_SHIFT_TERMS_VERSION}. Entiendo que la autorización queda registrada con fecha, usuario, turno, terminal, IP y agente de usuario.
              </span>
            </label>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => {
                  setRenewSessionId(null);
                  setRenewAccepted(false);
                }}
              >
                Cancelar
              </Button>
              <Button
                disabled={!renewAccepted || renewShift.isPending}
                onClick={() =>
                  renewShift.mutate({
                    sessionId: renewTarget.sessionId,
                    termsVersion: POS_SHIFT_TERMS_VERSION,
                    acceptTerms: true,
                    expectedExpiresAt: renewTarget.expiresAt
                      ? new Date(renewTarget.expiresAt).toISOString()
                      : undefined,
                  })
                }
              >
                {renewShift.isPending ? (
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="mr-1 h-4 w-4" />
                )}
                Autorizar y renovar 8 h
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
