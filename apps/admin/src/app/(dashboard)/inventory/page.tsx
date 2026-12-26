"use client";

import { useState } from "react";
import { trpc } from "../../../lib/trpc-client";
import { Card, Badge, Button, Dialog, Input, Select, toast } from "@rabbitty/ui";
import { Plus, Package, TrendingUp, TrendingDown, AlertTriangle, Search } from "lucide-react";
import { cn } from "@rabbitty/ui";

type ItemForm = { name: string; sku: string; unit: string; stock: number; minStock: number; costPerUnit: number };
const defaultItemForm: ItemForm = { name: "", sku: "", unit: "pz", stock: 0, minStock: 5, costPerUnit: 0 };

const inventoryUnits = [
  { value: "pz", label: "Pieza (pz)" }, { value: "kg", label: "Kilogramo (kg)" },
  { value: "gr", label: "Gramo (gr)" }, { value: "L", label: "Litro (L)" },
  { value: "ml", label: "Mililitro (ml)" }, { value: "caja", label: "Caja" },
  { value: "lata", label: "Lata" }, { value: "frasco", label: "Frasco" },
  { value: "costal", label: "Costal" }, { value: "cucharada", label: "Cucharada (15ml)" },
  { value: "cucharadita", label: "Cucharadita (5ml)" }, { value: "puñado", label: "Puñado" },
  { value: "taza", label: "Taza (250ml)" }, { value: "pizca", label: "Pizca" },
];

export default function InventoryPage() {
  const utils = trpc.useUtils();
  const { data: items } = trpc.inventory.getItems.useQuery({});
  const updateStock = trpc.inventory.updateStock.useMutation({
    onSuccess: () => { utils.inventory.getItems.invalidate(); toast.success("Stock actualizado"); },
    onError: (e) => toast.error(e.message),
  });
  const createItem = trpc.inventory.createItem.useMutation({
    onSuccess: () => { utils.inventory.getItems.invalidate(); toast.success("Item creado"); setCreateOpen(false); setForm(defaultItemForm); },
    onError: (e) => toast.error(e.message),
  });

  const [adjustments, setAdjustments] = useState<Record<string, number>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<ItemForm>(defaultItemForm);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "low" | "ok">("all");

  const lowStockItems = items?.filter((i) => i.stock <= i.minStock) ?? [];
  const okItems = items?.filter((i) => i.stock > i.minStock) ?? [];

  const filtered = (items ?? []).filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(search.toLowerCase()) || item.sku?.toLowerCase().includes(search.toLowerCase());
    const isLow = item.stock <= item.minStock;
    if (filter === "low") return matchesSearch && isLow;
    if (filter === "ok") return matchesSearch && !isLow;
    return matchesSearch;
  });

  const totalValue = (items ?? []).reduce((sum, i) => sum + i.stock * i.costPerUnit, 0);

  const handleAdjust = (itemId: string) => {
    const qty = adjustments[itemId];
    if (!qty || qty === 0) return;
    updateStock.mutate({ itemId, quantity: qty, type: "ADJUST", notes: "Ajuste manual" });
    setAdjustments((prev) => ({ ...prev, [itemId]: 0 }));
  };

  return (
    <div className="adm-page pb-10">
      <section className="adm-hero">
        <div>
          <span className="adm-eyebrow">
            <Package className="h-3.5 w-3.5" /> Almacén
          </span>
          <h1>Inventario & Stock</h1>
          <p>Control de insumos, costos y alertas de reabastecimiento.</p>
        </div>
        <div className="adm-hero-side">
          <button type="button" className="adm-btn is-primary" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Agregar insumo
          </button>
        </div>
      </section>

      {/* KPIs / filtros */}
      <section className="adm-kpi-grid" aria-label="Resumen de inventario y filtros">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={cn("adm-kpi text-left", filter === "all" && "is-active")}
          aria-pressed={filter === "all"}
        >
          <div className="adm-kpi-top">
            <span className="adm-kpi-label">Total insumos</span>
            <span className="adm-kpi-icon"><Package className="h-4 w-4" /></span>
          </div>
          <p className="adm-kpi-value">{items?.length ?? 0}</p>
          <p className="adm-kpi-hint">Ver todos los insumos</p>
        </button>
        <button
          type="button"
          onClick={() => setFilter("low")}
          className={cn("adm-kpi text-left", filter === "low" && "is-active")}
          data-tone="amber"
          aria-pressed={filter === "low"}
        >
          <div className="adm-kpi-top">
            <span className="adm-kpi-label">Stock crítico</span>
            <span className="adm-kpi-icon"><AlertTriangle className="h-4 w-4" /></span>
          </div>
          <p className={cn("adm-kpi-value", lowStockItems.length > 0 && "text-red-400")}>{lowStockItems.length}</p>
          <p className="adm-kpi-hint">En o por debajo del mínimo</p>
        </button>
        <button
          type="button"
          onClick={() => setFilter("ok")}
          className={cn("adm-kpi text-left", filter === "ok" && "is-active")}
          data-tone="emerald"
          aria-pressed={filter === "ok"}
        >
          <div className="adm-kpi-top">
            <span className="adm-kpi-label">En stock</span>
            <span className="adm-kpi-icon"><TrendingUp className="h-4 w-4" /></span>
          </div>
          <p className="adm-kpi-value text-emerald-400">{okItems.length}</p>
          <p className="adm-kpi-hint">Con existencia suficiente</p>
        </button>
        <div className="adm-kpi" data-tone="blue">
          <div className="adm-kpi-top">
            <span className="adm-kpi-label">Valor total</span>
            <span className="adm-kpi-icon">$</span>
          </div>
          <p className="adm-kpi-value">${totalValue.toFixed(0)}</p>
          <p className="adm-kpi-hint">Insumos × costo unitario</p>
        </div>
      </section>

      {/* Buscador */}
      <section className="adm-card adm-card-pad">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: "var(--adm-text-3)" }} />
            <input
              type="text"
              placeholder="Buscar insumo por nombre o SKU…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-gray-500 focus:border-pink-500/50 focus:outline-none"
              aria-label="Buscar insumo"
            />
          </div>
          {(search.trim() || filter !== "all") && (
            <button
              type="button"
              onClick={() => { setSearch(""); setFilter("all"); }}
              className="adm-btn is-ghost"
            >
              Limpiar filtros
            </button>
          )}
          <span className="adm-chip">{filtered.length} visibles</span>
        </div>
      </section>

      {/* Inventario */}
      {filtered.length === 0 ? (
        <div className="adm-card adm-empty">
          <Package className="h-7 w-7" />
          <p className="m-0 font-bold" style={{ color: "var(--adm-text)" }}>
            {items && items.length > 0 ? "Sin resultados para tu búsqueda" : "Sin insumos aún"}
          </p>
          <p className="m-0">
            {items && items.length > 0
              ? "Prueba con otro nombre o limpia los filtros."
              : "Agrega tu primer insumo con el botón “Agregar insumo”."}
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((item) => {
            const isLow = item.stock <= item.minStock;
            const stockPercent = item.minStock > 0 ? Math.min(100, (item.stock / (item.minStock * 3)) * 100) : 100;
            const adjustValue = adjustments[item.id] ?? 0;
            return (
              <article key={item.id} className={cn("adm-card adm-card-pad relative overflow-hidden", isLow && "border-red-500/30")}>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={cn("adm-kpi-icon shrink-0", isLow ? "text-red-400" : "text-blue-400")}>
                      <Package className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="m-0 text-[14px] font-extrabold truncate" style={{ color: "var(--adm-text)" }}>{item.name}</h3>
                      <p className="m-0 mt-0.5 text-[11px]" style={{ color: "var(--adm-text-3)" }}>
                        {item.sku ? <span className="font-mono">SKU {item.sku} · </span> : null}
                        ${item.costPerUnit.toFixed(2)}/{item.unit}
                      </p>
                    </div>
                  </div>
                  <Badge variant={isLow ? "danger" : "success"}>{isLow ? "Crítico" : "En stock"}</Badge>
                </div>

                <div className="flex items-baseline gap-1.5 mb-3">
                  <span className={cn("text-3xl font-black leading-none", isLow ? "text-red-400" : "text-white")}>{item.stock}</span>
                  <span className="text-sm" style={{ color: "var(--adm-text-2)" }}>{item.unit}</span>
                  <span className="ml-auto text-[11px] font-semibold" style={{ color: "var(--adm-text-3)" }}>mínimo {item.minStock}</span>
                </div>

                <div className="mb-3 h-1.5 w-full rounded-full overflow-hidden" style={{ background: "var(--adm-surface-3)" }}>
                  <div
                    className={cn("h-full rounded-full transition-all duration-500", isLow ? "bg-red-400" : "bg-emerald-400")}
                    style={{ width: `${stockPercent}%` }}
                  />
                </div>

                {/* Ajuste de stock */}
                <div className="flex items-center gap-2 rounded-xl border p-1.5" style={{ borderColor: "var(--adm-border)", background: "var(--adm-surface-2)" }}>
                  <input
                    type="number"
                    placeholder="±0"
                    aria-label={`Ajuste de stock para ${item.name}`}
                    value={adjustments[item.id] ?? ""}
                    onChange={(e) => setAdjustments((prev) => ({ ...prev, [item.id]: Number(e.target.value) }))}
                    className="flex-1 min-w-0 bg-transparent px-2 py-1.5 text-center text-sm font-bold text-white focus:outline-none placeholder:text-gray-600"
                  />
                  <button
                    type="button"
                    onClick={() => handleAdjust(item.id)}
                    disabled={updateStock.isPending || adjustValue === 0}
                    className={cn(
                      "adm-btn shrink-0",
                      adjustValue < 0 ? "is-danger" : "is-primary"
                    )}
                    style={{ height: 34, padding: "0 12px" }}
                  >
                    {adjustValue >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                    Ajustar
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Crear insumo */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="Agregar Item al Inventario">
        <div className="space-y-4">
          <Input label="Nombre del Insumo" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          <Select label="Unidad de Medida" value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))} options={inventoryUnits} />
          <div className="grid grid-cols-3 gap-4">
            <Input label="Stock inicial" type="number" value={form.stock} onChange={(e) => setForm((f) => ({ ...f, stock: Number(e.target.value) }))} />
            <Input label="Stock mínimo" type="number" value={form.minStock} onChange={(e) => setForm((f) => ({ ...f, minStock: Number(e.target.value) }))} />
            <Input label="Costo unitario" type="number" step="0.01" value={form.costPerUnit} onChange={(e) => setForm((f) => ({ ...f, costPerUnit: Number(e.target.value) }))} />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancelar</Button>
            <Button onClick={() => createItem.mutate({ ...form })} disabled={createItem.isPending}>{createItem.isPending ? "Creando..." : "Crear"}</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
