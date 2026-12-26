"use client";

import { useState } from "react";
import Link from "next/link";
import { trpc } from "../../../lib/trpc-client";
import { Card, Badge } from "@rabbitty/ui";
import {
  CreditCard,
  Wallet,
  Banknote,
  Coins,
  Check,
  X,
  Smartphone,
  MonitorSmartphone,
  Link2,
  ReceiptText,
  ShieldCheck,
  ArrowUpRight,
} from "lucide-react";

/**
 * ── Rieles de cobro ─────────────────────────────────────────────────────────
 *
 * Vista de solo lectura. Responde:
 *   1. ¿Cuánto de un cobro real va a Rabbitty y cuánto al procesador (Stripe)?
 *   2. ¿Qué puede hacer cada riel hoy y cuál está apagado?
 *   3. ¿Qué cuenta/lectores hay configurados en la sucursal?
 *
 * El desglose usa los datos reales de la base: platformFeePercent del riel,
 * la comisión de marketplace del restaurante y provider_fees (tarifa del PSP).
 */

const CAP_ICONS: Record<string, { icon: typeof CreditCard; label: string }> = {
  cardTerminal: { icon: CreditCard, label: "Lector físico" },
  tapToPhone: { icon: Smartphone, label: "Tap to Phone" },
  hostedCheckout: { icon: Link2, label: "Link / QR" },
  mposSdk: { icon: MonitorSmartphone, label: "SDK MPOS" },
  inAppPayment: { icon: Wallet, label: "App" },
  refunds: { icon: ReceiptText, label: "Reembolsos" },
  partialRefunds: { icon: ReceiptText, label: "Parciales" },
  splitPayments: { icon: Coins, label: "División" },
  requiresKyc: { icon: ShieldCheck, label: "KYC" },
};

const RAIL_ICON: Record<string, typeof CreditCard> = {
  CASH: Banknote,
  BUNZ: Coins,
  STRIPE: CreditCard,
  MERCADO_PAGO: Wallet,
  RABBITTY_PAY: CreditCard,
};

const money = (n: number) =>
  Number(n || 0).toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pctStr = (n: number) => `${(Number(n || 0) * 100).toFixed(2)} %`;

export default function PaymentRailsPage() {
  const [amount, setAmount] = useState("100");
  const { data: caps, isLoading } = trpc.payments.getCapabilities.useQuery(undefined, {
    retry: false,
  });
  const { data: stripe } = trpc.payments.getStripeAccountStatus.useQuery(
    { branchId: undefined },
    { retry: false },
  );
  const { data: mp } = trpc.payments.getMercadoPagoStatus.useQuery(
    { branchId: undefined },
    { retry: false },
  );
  const { data: readers } = trpc.payments.listTerminalReaders.useQuery({}, { retry: false });
  const { data: feeBreakdown } = trpc.payments.getFeeBreakdown.useQuery(undefined, { retry: false });

  const amountNum = Math.max(0, Number(amount) || 0);
  const stripeFee = feeBreakdown?.providerFees.find((f) => f.provider === "STRIPE") ?? null;
  const platformPct = Number(feeBreakdown?.platformFeePercent ?? 0.01);
  const marketplace = feeBreakdown?.marketplaceCommission ?? null;
  const marketplaceEnabled = marketplace?.enabled === true;
  const marketplacePct = marketplaceEnabled ? Number(marketplace?.pct ?? 0) : 0;

  const platformFee = Math.round(amountNum * platformPct * 100) / 100;
  const marketplaceFee = Math.round(amountNum * marketplacePct * 100) / 100;
  const stripeVariable = stripeFee ? amountNum * stripeFee.percent : 0;
  const stripeFixed = stripeFee ? stripeFee.fixedMxn : 0;
  const stripeSubtotal = stripeVariable + stripeFixed;
  const stripeIva = stripeFee ? stripeSubtotal * stripeFee.ivaPercent : 0;
  const stripeTotal = stripeSubtotal + stripeIva;
  const rabbittyTotal = platformFee + marketplaceFee;
  const netToBusiness = Math.max(0, amountNum - rabbittyTotal - stripeTotal);

  return (
    <div className="adm-page pb-10">
      <section className="adm-hero">
        <div>
          <span className="adm-eyebrow">
            <CreditCard className="h-3.5 w-3.5" /> Cobros
          </span>
          <h1>Rieles de cobro</h1>
          <p>
            Desglose real de comisiones, capacidades de cada proveedor y estado de tu cuenta de cobro.
          </p>
        </div>
        <div className="adm-hero-side">
          <Link href="/settings?tab=payments" className="adm-btn is-primary">
            Configurar pagos <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
          <Link href="/reports" className="adm-btn">
            Inteligencia Financiera
          </Link>
        </div>
      </section>

      {/* Desglose real del cobro */}
      <section className="adm-grid-2">
        <div className="adm-card adm-card-pad">
          <div className="adm-card-header">
            <div>
              <h2 className="adm-card-title">Desglose de un cobro con tarjeta</h2>
              <p className="adm-card-sub">
                Calculado con tus tarifas reales: retención Rabbitty + tarifa del procesador.
              </p>
            </div>
          </div>
          <label className="tl-field">
            <span>Monto del cobro (MXN)</span>
            <input
              type="number"
              min={0}
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="tl-input"
              aria-label="Monto del cobro"
            />
          </label>
          <div className="mt-4 flex flex-col gap-2">
            <div className="adm-list-row">
              <span style={{ color: "var(--adm-text)" }}>Total cobrado al cliente</span>
              <strong style={{ color: "var(--adm-text)" }}>{money(amountNum)}</strong>
            </div>
            <div className="adm-list-row">
              <span>
                <span className="block" style={{ color: "var(--adm-text)" }}>Rabbitty · uso del riel</span>
                <span className="block text-[11px]" style={{ color: "var(--adm-text-3)" }}>{pctStr(platformPct)} del neto fiat</span>
              </span>
              <strong className="text-pink-300">− {money(platformFee)}</strong>
            </div>
            {marketplaceEnabled && marketplacePct > 0 && (
              <div className="adm-list-row">
                <span>
                  <span className="block" style={{ color: "var(--adm-text)" }}>Rabbitty · comisión de marketplace</span>
                  <span className="block text-[11px]" style={{ color: "var(--adm-text-3)" }}>
                    {pctStr(marketplacePct)} {marketplace?.appliesTo ? `· ${marketplace.appliesTo}` : ""}
                  </span>
                </span>
                <strong className="text-pink-300">− {money(marketplaceFee)}</strong>
              </div>
            )}
            <div className="adm-list-row">
              <span>
                <span className="block" style={{ color: "var(--adm-text)" }}>Stripe · procesador</span>
                <span className="block text-[11px]" style={{ color: "var(--adm-text-3)" }}>
                  {stripeFee
                    ? `${pctStr(stripeFee.percent)} + ${money(stripeFee.fixedMxn)} + IVA ${(stripeFee.ivaPercent * 100).toFixed(0)} %`
                    : "Sin tarifa capturada en provider_fees"}
                </span>
              </span>
              <strong className="text-cyan-300">− {money(stripeTotal)}</strong>
            </div>
            <div className="adm-list-row" style={{ borderColor: "var(--adm-accent-border)", background: "var(--adm-accent-soft)" }}>
              <span style={{ color: "var(--adm-text)" }}>
                <span className="block font-bold">Neto estimado para tu negocio</span>
                <span className="block text-[11px]" style={{ color: "var(--adm-text-3)" }}>
                  Neto = total − Rabbitty ({money(rabbittyTotal)}) − Stripe ({money(stripeTotal)})
                </span>
              </span>
              <strong className="text-emerald-400 text-base">{money(netToBusiness)}</strong>
            </div>
          </div>
          {!marketplaceEnabled && (
            <p className="m-0 mt-3 text-[11.5px]" style={{ color: "var(--adm-text-3)" }}>
              La comisión de marketplace ({pctStr(Number(marketplace?.pct ?? 0))}
              {marketplace?.appliesTo ? ` · ${marketplace.appliesTo}` : ""}) está desactivada; si se activa, se sumaría a la retención de Rabbitty.
            </p>
          )}
          <p className="m-0 mt-2 text-[11px]" style={{ color: "var(--adm-text-3)" }}>
            Efectivo y Bunz no pasan por comisiones de pasarela; Bunz se registra en el libro interno.
          </p>
        </div>

        <div className="adm-card adm-card-pad">
          <div className="adm-card-header">
            <div>
              <h2 className="adm-card-title">Tarifas vigentes por riel</h2>
              <p className="adm-card-sub">Fuente: configuración de la sucursal y tabla de tarifas del proveedor.</p>
            </div>
          </div>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Quién cobra</th>
                  <th>Esquema</th>
                  <th className="text-right">Fijo</th>
                  <th className="text-right">%</th>
                  <th className="text-right">IVA</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ color: "var(--adm-text)", fontWeight: 700 }}>Rabbitty</td>
                  <td>Uso del riel</td>
                  <td className="text-right">$0.00</td>
                  <td className="text-right">{pctStr(platformPct)}</td>
                  <td className="text-right">—</td>
                </tr>
                {marketplaceEnabled && (
                  <tr>
                    <td style={{ color: "var(--adm-text)", fontWeight: 700 }}>Rabbitty</td>
                    <td>Marketplace {marketplace?.appliesTo ? `· ${marketplace.appliesTo}` : ""}</td>
                    <td className="text-right">$0.00</td>
                    <td className="text-right">{pctStr(marketplacePct)}</td>
                    <td className="text-right">—</td>
                  </tr>
                )}
                {feeBreakdown?.providerFees.map((f) => (
                  <tr key={f.id}>
                    <td style={{ color: "var(--adm-text)", fontWeight: 700 }}>{f.provider}</td>
                    <td>{f.scheme}</td>
                    <td className="text-right">{money(f.fixedMxn)}</td>
                    <td className="text-right">{pctStr(f.percent)}</td>
                    <td className="text-right">{(f.ivaPercent * 100).toFixed(0)} %</td>
                  </tr>
                ))}
                {!feeBreakdown?.providerFees.length && (
                  <tr>
                    <td colSpan={5} className="text-center" style={{ color: "var(--adm-text-3)" }}>
                      Sin tarifas de procesador capturadas.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="m-0 mt-3 text-[11.5px] leading-relaxed" style={{ color: "var(--adm-text-3)" }}>
            Rabbitty retiene su comisión como <b style={{ color: "var(--adm-text-2)" }}>application fee</b> de Stripe Connect; el resto se deposita a tu cuenta bancaria. La tarifa del procesador la define Stripe y se descuenta del neto.
          </p>
        </div>
      </section>

      {/* Rieles disponibles */}
      <section className="adm-card adm-card-pad">
        <div className="adm-card-header">
          <div>
            <h2 className="adm-card-title">Rieles disponibles</h2>
            <p className="adm-card-sub">Capacidades reales que declara el servidor para cada proveedor.</p>
          </div>
        </div>
        {isLoading ? (
          <p className="m-0 text-[12px]" style={{ color: "var(--adm-text-3)" }}>Cargando…</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {(caps?.providers ?? []).map((p) => {
              const Icon = RAIL_ICON[p.id] ?? CreditCard;
              return (
                <div key={p.id} className="adm-card adm-card-pad" style={{ background: "var(--adm-surface-2)" }}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-pink-300" />
                      <p className="m-0 text-[13px] font-extrabold" style={{ color: "var(--adm-text)" }}>{p.name}</p>
                    </div>
                    <Badge className="border-emerald-500/30 bg-emerald-500/10 text-emerald-300">activo</Badge>
                  </div>
                  <p className="m-0 mt-1.5 text-[11.5px] leading-relaxed" style={{ color: "var(--adm-text-2)" }}>{p.description}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {Object.entries(p.capabilities as Record<string, boolean>)
                      .filter(([, on]) => on)
                      .map(([key]) => {
                        const meta = CAP_ICONS[key];
                        if (!meta) return null;
                        const CapIcon = meta.icon;
                        return (
                          <span key={key} className="adm-chip">
                            <CapIcon className="h-3 w-3" /> {meta.label}
                          </span>
                        );
                      })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Rieles apagados */}
      {(caps?.disabled ?? []).length > 0 && (
        <section className="adm-card adm-card-pad">
          <div className="adm-card-header">
            <div>
              <h2 className="adm-card-title">Rieles apagados</h2>
              <p className="adm-card-sub">Motivo por el que todavía no están disponibles.</p>
            </div>
          </div>
          <div className="adm-list">
            {(caps?.disabled ?? []).map((p) => (
              <div key={p.id} className="adm-list-row">
                <div className="flex items-start gap-2">
                  <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                  <div>
                    <p className="m-0 text-[12px] font-bold" style={{ color: "var(--adm-text)" }}>{p.name}</p>
                    <p className="m-0 mt-0.5 text-[11px] leading-relaxed" style={{ color: "var(--adm-text-3)" }}>{p.reason}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Cuentas conectadas */}
      <section className="adm-grid-2">
        <div className="adm-card adm-card-pad">
          <div className="adm-card-header">
            <div>
              <h2 className="adm-card-title">Cuenta de cobro · Stripe Connect</h2>
              <p className="adm-card-sub">Cuenta donde se deposita el neto de cobros con tarjeta.</p>
            </div>
            <Link href="/settings?tab=payments" className="adm-btn">Configurar</Link>
          </div>
          {stripe?.stripeAccountId ? (
            <div className="grid gap-2 sm:grid-cols-3 text-[12px]">
              <div className="adm-mini-stat">
                <span>Cuenta</span>
                <strong className="font-mono text-[13px]">{String(stripe.stripeAccountId).slice(0, 12)}…</strong>
              </div>
              <div className="adm-mini-stat">
                <span>Cobros</span>
                <strong className="text-[14px]">{stripe.chargesEnabled ? "Habilitados" : "Pendientes"}</strong>
              </div>
              <div className="adm-mini-stat">
                <span>Liquidaciones</span>
                <strong className="text-[14px]">{stripe.payoutsEnabled ? "Habilitadas" : "Sin configurar"}</strong>
              </div>
            </div>
          ) : (
            <p className="m-0 text-[12px]" style={{ color: "var(--adm-text-2)" }}>
              Esta sucursal no tiene cuenta de cobro conectada. El cobro con tarjeta no liquidará hasta conectarla.
            </p>
          )}
        </div>

        <div className="adm-card adm-card-pad">
          <div className="adm-card-header">
            <div>
              <h2 className="adm-card-title">Cuenta de cobro · Mercado Pago</h2>
              <p className="adm-card-sub">Método alternativo por sucursal.</p>
            </div>
            <Link href="/settings?tab=payments" className="adm-btn">Configurar</Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 text-[12px]">
            <div className="adm-mini-stat">
              <span>Estado</span>
              <strong className="text-[14px]">{mp?.connected ? (mp.available ? "Conectado" : "Pendiente") : "Sin conectar"}</strong>
            </div>
            <div className="adm-mini-stat">
              <span>Modo</span>
              <strong className="text-[14px]">{mp?.connected ? (mp.mode === "live" ? "Producción" : "Prueba") : "—"}</strong>
            </div>
          </div>
          <p className="m-0 mt-2 text-[11px]" style={{ color: "var(--adm-text-3)" }}>
            La tarifa de Mercado Pago la define el proveedor; no hay tarifa capturada en provider_fees.
          </p>
        </div>
      </section>

      {/* Lectores */}
      <section className="adm-card adm-card-pad">
        <div className="adm-card-header">
          <div>
            <h2 className="adm-card-title">Lectores de esta sucursal</h2>
            <p className="adm-card-sub">Hardware registrado para cobro presencial.</p>
          </div>
          <span className="adm-chip">{readers?.length ?? 0} lectores</span>
        </div>
        {(readers ?? []).length === 0 ? (
          <p className="m-0 text-[12px]" style={{ color: "var(--adm-text-2)" }}>
            Aún no hay lectores registrados. Hoy el cobro con tarjeta se hace con la terminal del comercio y se anota la referencia (método “Tarjeta (terminal)”).
          </p>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Lector</th>
                  <th>Proveedor</th>
                  <th>Tipo</th>
                  <th>Llaves / TMS</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {(readers ?? []).map((r) => (
                  <tr key={r.id}>
                    <td style={{ color: "var(--adm-text)", fontWeight: 700 }}>{r.label}</td>
                    <td>{r.provider}</td>
                    <td>{r.kind} · {r.connection}</td>
                    <td>{r.keyInjectionProvider ?? "—"} / {r.tmsProvider ?? "—"}</td>
                    <td>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="m-0 text-[11px] leading-relaxed" style={{ color: "var(--adm-text-3)" }}>
        Rabbitty Pay (riel propio) se habilitará cuando exista un adquirente en México que certifique el hardware. Mientras tanto, la plataforma opera con Stripe Connect y Bunz.
      </p>
    </div>
  );
}
