"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, Package, Plus, Search } from "lucide-react";
import { toast } from "@rabbitty/ui";
import { useMobileAdmin } from "@/components/mobile/MobileShell";
import {
  Badge,
  EmptyState,
  ErrorBlock,
  Field,
  LoadingBlock,
  MobileCard,
  ModuleUnavailable,
  Sheet,
  inputClass,
  money,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/mobile/ui";
import { trpc } from "@/lib/trpc-client";

type SelectedItem = { id: string; name: string; unit: string; stock: number };

type AdjustMode = "ADD" | "REMOVE" | "ADJUST";

const MODE_LABEL: Record<AdjustMode, string> = {
  ADD: "Entrada",
  REMOVE: "Salida",
  ADJUST: "Ajustar a",
};

export default function MobileInventoryPage() {
  const data = useMobileAdmin();
  const enabled = data.mobileModules.includes("inventory");
  const utils = trpc.useUtils();

  const [search, setSearch] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const [selected, setSelected] = useState<SelectedItem | null>(null);
  const [mode, setMode] = useState<AdjustMode>("ADD");
  const [quantity, setQuantity] = useState("1");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newItem, setNewItem] = useState({ name: "", unit: "pz", stock: "0", minStock: "0", cost: "0" });

  const items = trpc.inventory.getItems.useQuery({}, { enabled });

  const updateStock = trpc.inventory.updateStock.useMutation({
    onSuccess: async () => {
      await utils.inventory.getItems.invalidate();
      toast.success("Stock actualizado");
      setSelected(null);
    },
    onError: (error) => toast.error(error.message),
  });

  const createItem = trpc.inventory.createItem.useMutation({
    onSuccess: async () => {
      await utils.inventory.getItems.invalidate();
      toast.success("Insumo creado");
      setCreateOpen(false);
      setNewItem({ name: "", unit: "pz", stock: "0", minStock: "0", cost: "0" });
    },
    onError: (error) => toast.error(error.message),
  });

  if (!enabled) return <ModuleUnavailable label="Inventario" />;

  const rows = items.data ?? [];
  const lowCount = rows.filter((item) => item.stock <= item.minStock).length;
  const query = search.trim().toLowerCase();
  const filtered = rows
    .filter((item) => (onlyLow ? item.stock <= item.minStock : true))
    .filter((item) =>
      query ? `${item.name} ${item.sku ?? ""}`.toLowerCase().includes(query) : true,
    );

  const quickAdjust = (item: SelectedItem, type: "ADD" | "REMOVE") => {
    setBusyId(item.id);
    updateStock.mutate(
      { itemId: item.id, quantity: 1, type },
      { onSettled: () => setBusyId(null) },
    );
  };

  const submitAdjust = () => {
    if (!selected) return;
    const value = Number(quantity);
    if (!Number.isFinite(value) || value < 0 || (mode !== "ADJUST" && value === 0)) {
      toast.error("Escribe una cantidad válida");
      return;
    }
    updateStock.mutate({ itemId: selected.id, quantity: value, type: mode });
  };

  const submitCreate = () => {
    const name = newItem.name.trim();
    if (name.length < 2) {
      toast.error("El nombre es obligatorio");
      return;
    }
    createItem.mutate({
      name,
      unit: newItem.unit.trim() || "pz",
      stock: Number(newItem.stock) || 0,
      minStock: Number(newItem.minStock) || 0,
      costPerUnit: Number(newItem.cost) || 0,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] text-white/40">Stock de la sucursal</p>
          <p className="text-lg font-black">{rows.length} insumos</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="flex items-center gap-1.5 rounded-xl border border-pink-500/30 bg-pink-500/10 px-3 py-2 text-[11px] font-black text-pink-300 active:scale-95"
        >
          <Plus className="h-3.5 w-3.5" /> Insumo
        </button>
      </div>

      {lowCount > 0 && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-3 py-2.5 text-[11px] font-bold text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {lowCount} {lowCount === 1 ? "insumo está" : "insumos están"} en o bajo el mínimo
        </div>
      )}

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar insumo o SKU"
          className={`${inputClass} pl-9`}
        />
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setOnlyLow(false)}
          className={`rounded-full border px-3 py-1.5 text-[11px] font-bold ${
            !onlyLow
              ? "border-pink-500/40 bg-pink-500/15 text-pink-300"
              : "border-white/10 bg-white/5 text-white/60"
          }`}
        >
          Todos
        </button>
        <button
          type="button"
          onClick={() => setOnlyLow(true)}
          className={`rounded-full border px-3 py-1.5 text-[11px] font-bold ${
            onlyLow
              ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
              : "border-white/10 bg-white/5 text-white/60"
          }`}
        >
          Bajo stock ({lowCount})
        </button>
      </div>

      {items.isLoading && <LoadingBlock label="Cargando inventario…" />}
      {items.error && <ErrorBlock message={items.error.message} onRetry={() => void items.refetch()} />}

      {!items.isLoading && !items.error && filtered.length === 0 && (
        <EmptyState
          title="Sin insumos"
          hint="Crea el primero con el botón “Insumo”."
          icon={<Package className="h-6 w-6 text-white/30" />}
        />
      )}

      <div className="space-y-2">
        {filtered.map((item) => {
          const low = item.stock <= item.minStock;
          return (
            <MobileCard key={item.id} className="p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-black text-white">{item.name}</p>
                  <p className="mt-0.5 truncate text-[10px] text-white/40">
                    {item.sku ?? "Sin SKU"} · mínimo {item.minStock} {item.unit}
                    {item.costPerUnit ? ` · ${money(item.costPerUnit)}/${item.unit}` : ""}
                  </p>
                </div>
                <Badge tone={low ? "amber" : "green"}>
                  {low ? "Bajo" : "OK"}
                </Badge>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => quickAdjust({ id: item.id, name: item.name, unit: item.unit, stock: item.stock }, "REMOVE")}
                  disabled={busyId === item.id}
                  className="h-9 w-9 rounded-xl border border-white/10 bg-white/5 text-lg font-black text-white/70 active:scale-95 disabled:opacity-40"
                  aria-label={`Quitar uno de ${item.name}`}
                >
                  −
                </button>
                <div className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-center">
                  <p className="text-base font-black leading-tight text-white">
                    {item.stock}
                    <span className="ml-1 text-[10px] font-bold text-white/40">{item.unit}</span>
                  </p>
                  {busyId === item.id && (
                    <p className="flex items-center justify-center gap-1 text-[9px] text-white/40">
                      <Loader2 className="h-2.5 w-2.5 animate-spin" /> guardando
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => quickAdjust({ id: item.id, name: item.name, unit: item.unit, stock: item.stock }, "ADD")}
                  disabled={busyId === item.id}
                  className="h-9 w-9 rounded-xl border border-white/10 bg-white/5 text-lg font-black text-white/70 active:scale-95 disabled:opacity-40"
                  aria-label={`Agregar uno a ${item.name}`}
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelected({ id: item.id, name: item.name, unit: item.unit, stock: item.stock });
                    setMode("ADJUST");
                    setQuantity(String(item.stock));
                  }}
                  className="shrink-0 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[10px] font-bold text-white/60 active:scale-95"
                >
                  Ajustar
                </button>
              </div>
            </MobileCard>
          );
        })}
      </div>

      <Sheet
        open={Boolean(selected)}
        title={selected ? `Ajustar ${selected.name}` : "Ajustar stock"}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="space-y-3">
            <p className="text-[11px] text-white/40">
              Stock actual: <strong className="text-white">{selected.stock} {selected.unit}</strong>
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(MODE_LABEL) as AdjustMode[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setMode(key);
                    setQuantity(key === "ADJUST" ? String(selected.stock) : "1");
                  }}
                  className={`rounded-xl border px-2 py-2 text-[11px] font-bold ${
                    mode === key
                      ? "border-pink-500/40 bg-pink-500/15 text-pink-300"
                      : "border-white/10 bg-white/5 text-white/60"
                  }`}
                >
                  {MODE_LABEL[key]}
                </button>
              ))}
            </div>
            <Field label={mode === "ADJUST" ? "Nuevo stock" : "Cantidad"}>
              <input
                value={quantity}
                onChange={(event) => setQuantity(event.target.value.replace(/[^\d.]/g, ""))}
                inputMode="decimal"
                className={inputClass}
              />
            </Field>
            <button
              type="button"
              onClick={submitAdjust}
              disabled={updateStock.isPending}
              className={primaryButtonClass}
            >
              {updateStock.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Guardar ajuste
            </button>
            <button type="button" onClick={() => setSelected(null)} className={secondaryButtonClass}>
              Cancelar
            </button>
          </div>
        )}
      </Sheet>

      <Sheet open={createOpen} title="Nuevo insumo" onClose={() => setCreateOpen(false)}>
        <div className="space-y-3">
          <Field label="Nombre">
            <input
              value={newItem.name}
              onChange={(event) => setNewItem((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="Ej. Café en grano"
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Unidad">
              <input
                value={newItem.unit}
                onChange={(event) => setNewItem((prev) => ({ ...prev, unit: event.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Costo por unidad">
              <input
                value={newItem.cost}
                onChange={(event) => setNewItem((prev) => ({ ...prev, cost: event.target.value.replace(/[^\d.]/g, "") }))}
                inputMode="decimal"
                className={inputClass}
              />
            </Field>
            <Field label="Stock inicial">
              <input
                value={newItem.stock}
                onChange={(event) => setNewItem((prev) => ({ ...prev, stock: event.target.value.replace(/[^\d.]/g, "") }))}
                inputMode="decimal"
                className={inputClass}
              />
            </Field>
            <Field label="Stock mínimo">
              <input
                value={newItem.minStock}
                onChange={(event) => setNewItem((prev) => ({ ...prev, minStock: event.target.value.replace(/[^\d.]/g, "") }))}
                inputMode="decimal"
                className={inputClass}
              />
            </Field>
          </div>
          <button
            type="button"
            onClick={submitCreate}
            disabled={createItem.isPending}
            className={primaryButtonClass}
          >
            {createItem.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Crear insumo
          </button>
        </div>
      </Sheet>
    </div>
  );
}
