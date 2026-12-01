"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, Search, UtensilsCrossed } from "lucide-react";
import { toast } from "@rabbitty/ui";
import { useMobileAdmin } from "@/components/mobile/MobileShell";
import {
  Badge,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  MobileCard,
  ModuleUnavailable,
  inputClass,
  money,
} from "@/components/mobile/ui";
import { trpc } from "@/lib/trpc-client";

/**
 * Catálogo móvil: consulta y disponibilidad.
 *
 * Solo se permite alternar `isAvailable` (reversible, sin tocar precios). El
 * precio, la categoría y la edición completa siguen en el admin de escritorio.
 */
export default function MobileCatalogPage() {
  const data = useMobileAdmin();
  const enabled = data.mobileModules.includes("catalog");
  const utils = trpc.useUtils();

  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const items = trpc.pos.getMenuItems.useQuery({}, { enabled });
  const categories = trpc.pos.getCategories.useQuery(undefined, { enabled });

  const updateItem = trpc.admin.updateMenuItem.useMutation({
    onSuccess: async () => {
      await utils.pos.getMenuItems.invalidate();
      toast.success("Disponibilidad actualizada");
    },
    onError: (error) => toast.error(error.message),
  });

  const categoryName = useMemo(() => {
    const map = new Map<string, string>();
    for (const category of categories.data ?? []) map.set(category.id, category.name);
    return map;
  }, [categories.data]);

  if (!enabled) return <ModuleUnavailable label="Catálogo" />;

  const query = search.trim().toLowerCase();
  const filtered = (items.data ?? [])
    .filter((item) => (categoryId ? item.categoryId === categoryId : true))
    .filter((item) =>
      query
        ? `${item.name} ${item.description ?? ""} ${categoryName.get(item.categoryId) ?? ""}`
            .toLowerCase()
            .includes(query)
        : true,
    );

  const toggle = (id: string, nextAvailable: boolean) => {
    setBusyId(id);
    updateItem.mutate(
      { id, isAvailable: nextAvailable },
      { onSettled: () => setBusyId(null) },
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] text-white/40">Productos y servicios</p>
        <p className="text-lg font-black">{(items.data ?? []).length} en el catálogo</p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar producto o categoría"
          className={`${inputClass} pl-9`}
        />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCategoryId("")}
          className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold ${
            categoryId === ""
              ? "border-pink-500/40 bg-pink-500/15 text-pink-300"
              : "border-white/10 bg-white/5 text-white/60"
          }`}
        >
          Todos
        </button>
        {(categories.data ?? []).map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => setCategoryId(category.id === categoryId ? "" : category.id)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold ${
              categoryId === category.id
                ? "border-pink-500/40 bg-pink-500/15 text-pink-300"
                : "border-white/10 bg-white/5 text-white/60"
            }`}
          >
            {category.name}
          </button>
        ))}
      </div>

      {items.isLoading && <LoadingBlock label="Cargando catálogo…" />}
      {items.error && <ErrorBlock message={items.error.message} onRetry={() => void items.refetch()} />}

      {!items.isLoading && !items.error && filtered.length === 0 && (
        <EmptyState
          title="Sin resultados"
          hint="Prueba con otra búsqueda o categoría."
          icon={<UtensilsCrossed className="h-6 w-6 text-white/30" />}
        />
      )}

      <div className="space-y-2">
        {filtered.map((item) => (
          <MobileCard key={item.id} className="p-3">
            <div className="flex items-start gap-3">
              {item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.imageUrl}
                  alt=""
                  className="h-12 w-12 shrink-0 rounded-xl border border-white/10 object-cover"
                />
              ) : (
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-black/40 text-white/25">
                  <UtensilsCrossed className="h-5 w-5" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-black text-white">{item.name}</p>
                  <p className="shrink-0 text-sm font-black text-white">{money(item.price)}</p>
                </div>
                <p className="mt-0.5 truncate text-[10px] text-white/40">
                  {categoryName.get(item.categoryId) ?? "Sin categoría"}
                  {item.kind === "PRODUCT" ? " · Tienda" : ""}
                </p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <Badge tone={item.isAvailable ? "green" : "amber"}>
                    {item.isAvailable ? "Disponible" : "Agotado"}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => toggle(item.id, !item.isAvailable)}
                    disabled={busyId === item.id}
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[10px] font-black active:scale-95 disabled:opacity-40 ${
                      item.isAvailable
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    }`}
                  >
                    {busyId === item.id && <Loader2 className="h-3 w-3 animate-spin" />}
                    {item.isAvailable ? "Marcar agotado" : "Marcar disponible"}
                  </button>
                </div>
              </div>
            </div>
          </MobileCard>
        ))}
      </div>

      <Link
        href="/menu"
        className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-bold text-white/70"
      >
        Editar precios y categorías en el admin <ExternalLink className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}
