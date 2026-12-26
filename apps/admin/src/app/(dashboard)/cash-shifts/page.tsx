"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { trpc } from "../../../lib/trpc-client";
import { Card, Badge, Button, toast } from "@rabbitty/ui";
import { Banknote, ChevronDown, ChevronRight, RefreshCw, ShieldCheck, Settings2, Printer, FileText } from "lucide-react";

const fmt = (n: number | null | undefined) => `$${Number(n ?? 0).toFixed(2)}`;
const dt = (d: any) => (d ? new Date(d).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" }) : "—");

const EVENT_LABEL: Record<string, string> = {
  OPEN: "Apertura",
  WITHDRAWAL: "Retiro",
  PARTIAL_CLOSE: "Cierre parcial (X)",
  HANDOVER: "Traspaso",
  CLOSE: "Cierre (Z)",
};

function ShiftEvents({ shiftId }: { shiftId: string }) {
  const { data, isLoading } = trpc.cashShifts.events.useQuery({ shiftId });
  if (isLoading) return <p className="p-4 text-xs text-gray-500">Cargando bitácora...</p>;
  return (
    <div className="p-4" style={{ background: "var(--adm-surface-2)", borderTop: "1px solid var(--adm-border)" }}>
      <p className="text-[10px] uppercase tracking-wider font-bold text-gray-500 mb-2 flex items-center gap-1">
        <ShieldCheck className="h-3 w-3" /> Bitácora inmutable
      </p>
      <ul className="space-y-1.5">
        {data?.map((e: any) => (
          <li key={e.id} className="flex flex-wrap items-center gap-x-3 text-xs text-gray-300">
            <span className="font-mono text-gray-500">{dt(e.createdAt)}</span>
            <span className="font-bold text-white">{EVENT_LABEL[e.type] ?? e.type}</span>
            <span>{e.staffName ?? "—"}{e.toStaffName ? ` → ${e.toStaffName}` : ""}</span>
            {e.amount != null && <span>{fmt(e.amount)}</span>}
            {e.countedAmount != null && (
              <span>
                contado {fmt(e.countedAmount)} / esperado {fmt(e.expectedAmount)} ({e.difference > 0 ? "+" : ""}
                {fmt(e.difference)})
              </span>
            )}
            {e.authorizedByName && <span className="text-cyan-300">autorizó {e.authorizedByName}</span>}
            {e.notes && <span className="italic text-gray-400">“{e.notes}”</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function CashShiftsPage() {
  const utils = trpc.useUtils();
  const { data: shifts, isLoading } = trpc.cashShifts.history.useQuery({});
  const { data: settings } = trpc.cashDrops.getSettings.useQuery({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [mgrThreshold, setMgrThreshold] = useState<string>("");

  const save = trpc.cashDrops.updateSettings.useMutation({
    onSuccess: () => {
      utils.cashDrops.getSettings.invalidate();
      toast.success("Umbral actualizado");
    },
    onError: (e) => toast.error(e.message),
  });

  const effectiveThreshold = mgrThreshold !== "" ? mgrThreshold : String(settings?.cashDropManagerThreshold ?? 1000);

  return (
    <div className="adm-page pb-10">
      <section className="adm-hero">
        <div>
          <span className="adm-eyebrow">
            <Banknote className="h-3.5 w-3.5" /> Caja
          </span>
          <h1>Turnos de Caja</h1>
          <p>
            Aperturas, retiros, arqueos, traspasos y cierres Z. Distinto de “Control de Turnos” del
            personal (asistencia).
          </p>
        </div>
        <div className="adm-hero-side">
          <Link href="/reports/audit" className="adm-btn">Cuadre & auditoría</Link>
          <Button variant="secondary" size="sm" onClick={() => utils.cashShifts.history.invalidate()}>
            <RefreshCw className="h-4 w-4" /> Refrescar
          </Button>
        </div>
      </section>

      <section className="adm-card adm-card-pad">
        <div className="adm-card-header">
          <div className="flex items-center gap-3">
            <div className="adm-banner-icon"><Settings2 className="h-4 w-4" /></div>
            <div>
              <h2 className="adm-card-title">Umbral de retiro con PIN de manager</h2>
              <p className="adm-card-sub">
                Retiros mayores a este monto piden PIN de manager/admin además del PIN del cajero.
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-end gap-3 max-w-sm">
          <div className="flex-1">
            <label htmlFor="mgr-threshold" className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
              Monto ($)
            </label>
            <input
              id="mgr-threshold"
              type="number"
              min="0"
              value={effectiveThreshold}
              onChange={(e) => setMgrThreshold(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <Button
            id="save-mgr-threshold"
            disabled={save.isPending || !settings}
            onClick={() =>
              settings &&
              save.mutate({
                cashDropEnabled: settings.cashDropEnabled,
                cashDropThreshold: settings.cashDropThreshold,
                cashDropManagerThreshold: Number(effectiveThreshold),
              })
            }
          >
            Guardar
          </Button>
        </div>
      </section>

      <section className="adm-card overflow-hidden">
        <div className="adm-card-header" style={{ padding: "16px 18px 12px", marginBottom: 0 }}>
          <div>
            <h2 className="adm-card-title">Historial de turnos</h2>
            <p className="adm-card-sub">Estados, diferencias y bitácora inmutable por turno.</p>
          </div>
          <span className="adm-chip">{shifts?.length ?? 0} turnos</span>
        </div>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                {["", "Apertura", "Caja", "Cajero", "Fondo", "Esperado", "Contado", "Diferencia", "Cierre", "Autorizó", "Estado", "Acciones"].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shifts?.map((s: any) => (
                <Fragment key={s.id}>
                  <tr
                    className="hover:bg-white/5 transition-all cursor-pointer"
                    onClick={() => setExpanded(expanded === s.id ? null : s.id)}
                    style={{ cursor: "pointer" }}
                  >
                    <td className="px-4 py-3 text-gray-500">{expanded === s.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-300">{dt(s.openedAt)}</td>
                    <td className="px-4 py-3">
                      <span className="adm-chip" data-tone="blue">
                        {s.registerId ?? "MAIN"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-white">{s.openedByName ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-300">{fmt(s.openingFloat)}</td>
                    <td className="px-4 py-3 text-gray-300">{s.status === "CLOSED" ? fmt(s.expectedCash) : "—"}</td>
                    <td className="px-4 py-3 text-gray-300">{s.status === "CLOSED" ? fmt(s.countedCash) : "—"}</td>
                    <td className={`px-4 py-3 font-bold ${s.difference == null ? "text-gray-500" : Math.abs(s.difference) < 0.01 ? "text-emerald-400" : s.difference > 0 ? "text-cyan-300" : "text-red-400"}`}>
                      {s.difference == null ? "—" : `${s.difference > 0 ? "+" : ""}${fmt(s.difference)}`}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-300">{dt(s.closedAt)}</td>
                    <td className="px-4 py-3 text-gray-300">{s.authorizedByName ?? "—"}</td>
                    <td className="px-4 py-3">
                      <Badge variant={s.status === "OPEN" ? "success" : "default"}>{s.status === "OPEN" ? "Abierto" : "Cerrado"}</Badge>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <Link
                        href={`/reports/audit?shiftId=${s.id}`}
                        target="_blank"
                        className="adm-btn no-underline"
                        style={{ height: 30, padding: "0 9px", fontSize: 11 }}
                        title="Ver y descargar reporte PDF del turno"
                      >
                        <FileText className="h-3 w-3" />
                        <span>PDF</span>
                      </Link>
                    </td>
                  </tr>
                  {expanded === s.id && (
                    <tr>
                      <td colSpan={12} className="p-0"><ShiftEvents shiftId={s.id} /></td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {!isLoading && !shifts?.length && (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-sm text-gray-500">
                    Aún no hay turnos de caja. Se abren desde el POS con el botón “Caja cerrada · Abrir”.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
