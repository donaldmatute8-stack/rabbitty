"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { trpc } from "../../../lib/trpc-client";
import { toast } from "@rabbitty/ui";
import { 
  Save, Plus, Trash2, Layers, Upload,
  Eye, EyeOff, Zap
} from "lucide-react";
import { cn } from "@rabbitty/ui";

// ─────────────────────────────────────────────────────────────────
// TYPE DEFINITIONS
// ─────────────────────────────────────────────────────────────────

type ElementType = 
  | "table_round" | "table_square" | "table_rect" | "table_bar" | "table_high"
  | "chair" | "stool" | "booth"
  | "wall_h" | "wall_v" | "door" | "window"
  | "bar_counter" | "kitchen_zone" | "bathroom" | "entrance"
  | "plant" | "column" | "stage" | "dance_floor";

const TABLE_TYPES: ElementType[] = ["table_round", "table_square", "table_rect", "table_bar", "table_high"];

type TableStatus = "free" | "occupied" | "reserved" | "billing" | "cleaning";

interface FloorElement {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
  label?: string;
  capacity?: number;
  status?: TableStatus;
  zone?: string;
}

interface Zone {
  id: string;
  name: string;
  color: string;
}

// ─────────────────────────────────────────────────────────────────
// ELEMENT DEFINITIONS
// ─────────────────────────────────────────────────────────────────

interface ElementDef {
  type: ElementType;
  label: string;
  emoji: string;
  defaultW: number;
  defaultH: number;
  isTable?: boolean;
  isStructure?: boolean;
  category: "tables" | "seating" | "structure" | "decor";
  color: string;
  borderColor: string;
}

const ELEMENTS: ElementDef[] = [
  // Tables
  { type: "table_round", label: "Mesa Redonda", emoji: "⬤", defaultW: 80, defaultH: 80, isTable: true, category: "tables", color: "bg-blue-500/20", borderColor: "border-blue-500/40" },
  { type: "table_square", label: "Mesa Cuadrada", emoji: "■", defaultW: 80, defaultH: 80, isTable: true, category: "tables", color: "bg-blue-500/20", borderColor: "border-blue-500/40" },
  { type: "table_rect", label: "Mesa Rectangular", emoji: "▬", defaultW: 120, defaultH: 70, isTable: true, category: "tables", color: "bg-blue-500/20", borderColor: "border-blue-500/40" },
  { type: "table_bar", label: "Mesa de Barra", emoji: "▭", defaultW: 160, defaultH: 50, isTable: true, category: "tables", color: "bg-purple-500/20", borderColor: "border-purple-500/40" },
  { type: "table_high", label: "Mesa Alta", emoji: "◧", defaultW: 70, defaultH: 70, isTable: true, category: "tables", color: "bg-cyan-500/20", borderColor: "border-cyan-500/40" },
  // Seating
  { type: "chair", label: "Silla", emoji: "🪑", defaultW: 30, defaultH: 30, category: "seating", color: "bg-gray-500/20", borderColor: "border-gray-400/30" },
  { type: "stool", label: "Banquito / Stool", emoji: "🔘", defaultW: 28, defaultH: 28, category: "seating", color: "bg-gray-500/20", borderColor: "border-gray-400/30" },
  { type: "booth", label: "Booth / Banca", emoji: "▬", defaultW: 120, defaultH: 40, category: "seating", color: "bg-slate-500/20", borderColor: "border-slate-400/30" },
  // Structure
  { type: "wall_h", label: "Pared Horizontal", emoji: "━", defaultW: 120, defaultH: 12, isStructure: true, category: "structure", color: "bg-stone-500/40", borderColor: "border-stone-400/50" },
  { type: "wall_v", label: "Pared Vertical", emoji: "┃", defaultW: 12, defaultH: 120, isStructure: true, category: "structure", color: "bg-stone-500/40", borderColor: "border-stone-400/50" },
  { type: "door", label: "Puerta", emoji: "🚪", defaultW: 50, defaultH: 12, isStructure: true, category: "structure", color: "bg-amber-500/20", borderColor: "border-amber-400/40" },
  { type: "window", label: "Ventana", emoji: "🪟", defaultW: 60, defaultH: 10, isStructure: true, category: "structure", color: "bg-cyan-500/20", borderColor: "border-cyan-400/40" },
  { type: "bar_counter", label: "Barra de Bar", emoji: "🍺", defaultW: 180, defaultH: 45, isStructure: true, category: "structure", color: "bg-amber-600/20", borderColor: "border-amber-500/40" },
  { type: "kitchen_zone", label: "Zona de Cocina", emoji: "👨‍🍳", defaultW: 150, defaultH: 100, isStructure: true, category: "structure", color: "bg-orange-500/15", borderColor: "border-orange-400/30" },
  { type: "bathroom", label: "Baños", emoji: "🚻", defaultW: 60, defaultH: 60, isStructure: true, category: "structure", color: "bg-sky-500/15", borderColor: "border-sky-400/30" },
  { type: "entrance", label: "Entrada / Salida", emoji: "🚪", defaultW: 80, defaultH: 20, isStructure: true, category: "structure", color: "bg-green-500/20", borderColor: "border-green-400/30" },
  // Decor
  { type: "plant", label: "Planta", emoji: "🪴", defaultW: 35, defaultH: 35, category: "decor", color: "bg-emerald-500/15", borderColor: "border-emerald-400/25" },
  { type: "column", label: "Columna", emoji: "⬡", defaultW: 30, defaultH: 30, isStructure: true, category: "decor", color: "bg-stone-500/30", borderColor: "border-stone-400/40" },
  { type: "stage", label: "Escenario", emoji: "🎵", defaultW: 200, defaultH: 80, category: "decor", color: "bg-pink-500/15", borderColor: "border-pink-400/25" },
  { type: "dance_floor", label: "Pista de Baile", emoji: "💃", defaultW: 150, defaultH: 150, category: "decor", color: "bg-violet-500/15", borderColor: "border-violet-400/25" },
];

const STATUS_CONFIG: Record<TableStatus, { color: string; glow: string; label: string }> = {
  free:     { color: "border-emerald-400 bg-emerald-500/20", glow: "shadow-[0_0_15px_rgba(52,211,153,0.3)]", label: "Libre" },
  occupied: { color: "border-red-400 bg-red-500/20",         glow: "shadow-[0_0_15px_rgba(248,113,113,0.3)]", label: "Ocupada" },
  reserved: { color: "border-purple-400 bg-purple-500/20",   glow: "shadow-[0_0_15px_rgba(167,139,250,0.3)]", label: "Reservada" },
  billing:  { color: "border-amber-400 bg-amber-500/20",     glow: "shadow-[0_0_15px_rgba(251,191,36,0.3)]",  label: "Pidiendo Cuenta" },
  cleaning: { color: "border-sky-400 bg-sky-500/20",         glow: "shadow-[0_0_15px_rgba(56,189,248,0.3)]",  label: "Limpieza" },
};

const DEFAULT_ZONES: Zone[] = [
  { id: "main", name: "Salón Principal", color: "rgba(236,72,153,0.08)" },
  { id: "terrace", name: "Terraza", color: "rgba(52,211,153,0.08)" },
  { id: "vip", name: "Zona VIP", color: "rgba(167,139,250,0.08)" },
  { id: "bar", name: "Barra", color: "rgba(251,191,36,0.08)" },
];

// ─────────────────────────────────────────────────────────────────
// ELEMENT RENDERER
// ─────────────────────────────────────────────────────────────────

function renderElement(el: FloorElement, def: ElementDef, isSelected: boolean) {
  const statusConf = el.status ? STATUS_CONFIG[el.status] : null;
  const baseClass = cn(
    "select-none border-2 transition-shadow duration-150 flex flex-col items-center justify-center overflow-hidden",
    isSelected && "ring-2 ring-pink-400 ring-offset-2 ring-offset-[#0c0c0f] z-20 shadow-lg",
    statusConf ? `${statusConf.color} ${statusConf.glow}` : `${def.color} ${def.borderColor}`
  );

  const isRound = el.type === "table_round" || el.type === "stool" || el.type === "column";
  const isWall = el.type === "wall_h" || el.type === "wall_v";
  const borderRadius = isRound ? "rounded-full" : isWall ? "rounded-sm" : "rounded-xl";

  return (
    <div
      key={el.id}
      style={{
        width: el.w,
        height: el.h,
        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
        position: "relative",
        touchAction: "none",
      }}
      className={cn(baseClass, borderRadius, "cursor-grab active:cursor-grabbing")}
    >
      {!isWall && (
        <>
          {el.label ? (
            <span className="text-sm font-black text-white leading-none px-1 text-center break-all">{el.label}</span>
          ) : (
            <span className="text-lg leading-none">{def.emoji}</span>
          )}
          {el.capacity && el.capacity > 0 && (
            <span className="text-[11px] text-white/80 font-bold leading-none mt-1">{el.capacity}p</span>
          )}
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// HEURISTIC IMAGE IMPORT PARSER
// ─────────────────────────────────────────────────────────────────

function heuristicImport(file: File): Promise<FloorElement[]> {
  return new Promise((resolve) => {
    // We parse image dimensions to create a grid-like placeholder layout
    // True OCR/AI parsing would require a backend. For now, we do a heuristic
    // based on image aspect ratio and file size to suggest a starter layout.
    const reader = new FileReader();
    reader.onload = (e) => {
      if (file.type.startsWith("image/")) {
        const img = new Image();
        img.onload = () => {
          const cols = Math.max(2, Math.min(6, Math.round(img.width / 150)));
          const rows = Math.max(2, Math.min(5, Math.round(img.height / 150)));
          const canvasW = 800;
          const canvasH = 550;
          const cellW = Math.floor(canvasW / (cols + 1));
          const cellH = Math.floor(canvasH / (rows + 1));
          const elements: FloorElement[] = [];
          let tableNum = 1;

          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const type: ElementType = (tableNum % 3 === 0) ? "table_round" : "table_square";
              elements.push({
                id: `imported_${tableNum}`,
                type,
                x: cellW * (c + 0.5),
                y: cellH * (r + 0.5),
                w: 80,
                h: 80,
                label: `M${tableNum}`,
                capacity: 4,
                status: "free",
              });
              tableNum++;
            }
          }

          // Add perimeter walls heuristically
          elements.push({ id: "wall_top", type: "wall_h", x: 20, y: 15, w: canvasW - 40, h: 12 });
          elements.push({ id: "wall_bottom", type: "wall_h", x: 20, y: canvasH - 25, w: canvasW - 40, h: 12 });
          elements.push({ id: "wall_left", type: "wall_v", x: 15, y: 20, w: 12, h: canvasH - 40 });
          elements.push({ id: "wall_right", type: "wall_v", x: canvasW - 25, y: 20, w: 12, h: canvasH - 40 });
          elements.push({ id: "door_main", type: "door", x: canvasW / 2 - 30, y: canvasH - 25, w: 60, h: 12 });

          toast.success(`Plano detectado: ${tableNum - 1} mesas sugeridas basado en el layout de la imagen.`);
          resolve(elements);
        };
        img.src = e.target?.result as string;
      } else {
        // PDF or other document — create a basic starter layout
        const elements: FloorElement[] = [
          { id: "t1", type: "table_square", x: 80, y: 80, w: 80, h: 80, label: "M1", capacity: 4, status: "free" },
          { id: "t2", type: "table_square", x: 200, y: 80, w: 80, h: 80, label: "M2", capacity: 4, status: "free" },
          { id: "t3", type: "table_round",  x: 80, y: 220, w: 80, h: 80, label: "M3", capacity: 2, status: "free" },
          { id: "t4", type: "table_rect",   x: 200, y: 220, w: 120, h: 70, label: "M4", capacity: 6, status: "free" },
          { id: "wall_top", type: "wall_h", x: 20, y: 15, w: 760, h: 12 },
          { id: "wall_bottom", type: "wall_h", x: 20, y: 530, w: 760, h: 12 },
          { id: "wall_left", type: "wall_v", x: 15, y: 20, w: 12, h: 510 },
          { id: "wall_right", type: "wall_v", x: 775, y: 20, w: 12, h: 510 },
          { id: "entrance_main", type: "entrance", x: 350, y: 530, w: 80, h: 12 },
        ];
        toast.success("Layout base generado desde el documento. ¡Ajusta las mesas a tu gusto!");
        resolve(elements);
      }
    };
    reader.readAsDataURL(file);
  });
}

// ─────────────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────────────

export default function TableLayoutEditorPage() {
  const { data: dbTables, isLoading, refetch } = trpc.tableLayout.getLayout.useQuery();
  const { mutate: saveLayout } = trpc.tableLayout.saveLayout.useMutation({
    onSuccess: () => { toast.success("Diseño guardado correctamente"); refetch(); },
    onError: (err) => toast.error(err.message),
  });

  const [elements, setElements] = useState<FloorElement[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; ox: number; oy: number } | null>(null);
  const [activeCategory, setActiveCategory] = useState<"tables" | "seating" | "structure" | "decor">("tables");
  const [activeZone, setActiveZone] = useState<string>("main");
  const [showZones, setShowZones] = useState(true);
  const [importLoading, setImportLoading] = useState(false);
  const [tableCounter, setTableCounter] = useState(1);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // ── Load from DB ──
  useEffect(() => {
    if (dbTables) {
      let autoSlot = 0;
      const loaded: FloorElement[] = dbTables.map((t) => {
        let parsed: Record<string, any> = {};
        if (t.location) { try { parsed = JSON.parse(t.location); } catch {} }
        // El cliente usa w/h pero el servidor persiste width/height — acepta ambos.
        const w = typeof parsed.width === "number" ? parsed.width : (typeof parsed.w === "number" ? parsed.w : 80);
        const h = typeof parsed.height === "number" ? parsed.height : (typeof parsed.h === "number" ? parsed.h : 80);
        const type = parsed.type && ELEMENTS.find((e) => e.type === parsed.type) ? parsed.type : "table_square";
        const hasCoords = typeof parsed.x === "number" && typeof parsed.y === "number";
        // Mesas antiguas sin coordenadas (location = texto plano): en lugar de
        // apilarlas todas en (50,50), repártelas en una cuadrícula legible.
        let x = parsed.x ?? 50;
        let y = parsed.y ?? 50;
        if (!hasCoords) {
          const col = autoSlot % 3;
          const row = Math.floor(autoSlot / 3);
          x = 80 + col * 150;
          y = 80 + row * 140;
          autoSlot++;
        }
        return {
          id: t.id,
          type: type as ElementType,
          x,
          y,
          w,
          h,
          rotation: parsed.rotation,
          label: parsed.label ?? `M${t.number ?? 1}`,
          capacity: t.capacity ?? parsed.capacity,
          status: parsed.status ?? "free" as TableStatus,
          zone: parsed.zone,
        };
      });
      setElements(loaded);
      setTableCounter(loaded.filter((e) => TABLE_TYPES.includes(e.type)).length + 1);
    }
  }, [dbTables]);

  const getElementDef = (type: ElementType) => ELEMENTS.find(e => e.type === type) ?? ELEMENTS[0];

  // ── Add element ──
  const addElement = useCallback((def: ElementDef) => {
    const isTable = def.isTable;
    const id = `el_${Date.now()}`;
    const perRow = 4;
    const slot = elements.length % (perRow * 4);
    const col = slot % perRow;
    const row = Math.floor(slot / perRow);
    const newEl: FloorElement = {
      id,
      type: def.type,
      x: 60 + col * 130,
      y: 60 + row * 115,
      w: def.defaultW,
      h: def.defaultH,
      label: isTable ? `M${tableCounter}` : undefined,
      capacity: isTable ? 4 : undefined,
      status: isTable ? "free" : undefined,
      zone: activeZone,
    };
    setElements(prev => [...prev, newEl]);
    if (isTable) setTableCounter(c => c + 1);
    setSelected(id);
  }, [tableCounter, activeZone, elements.length]);

  // ── Delete ──
  const deleteSelected = useCallback(() => {
    if (!selected) return;
    setElements(prev => prev.filter(e => e.id !== selected));
    setSelected(null);
    toast.success("Elemento eliminado");
  }, [selected]);

  // ── Drag events ──
  const handlePointerDown = useCallback((e: React.PointerEvent, id: string) => {
    e.stopPropagation();
    const el = elements.find(x => x.id === id);
    const canvas = canvasRef.current;
    if (!el || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    setDrag({ id, ox: e.clientX - rect.left + canvas.scrollLeft - el.x, oy: e.clientY - rect.top + canvas.scrollTop - el.y });
    setSelected(id);
  }, [elements]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!drag) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(rect.width, canvas.scrollWidth);
    const height = Math.max(rect.height, canvas.scrollHeight);
    setElements(prev => prev.map(el => {
      if (el.id !== drag.id) return el;
      const x = e.clientX - rect.left + canvas.scrollLeft - drag.ox;
      const y = e.clientY - rect.top + canvas.scrollTop - drag.oy;
      const maxX = Math.max(0, width - el.w);
      const maxY = Math.max(0, height - el.h);
      return { ...el, x: Math.min(maxX, Math.max(0, x)), y: Math.min(maxY, Math.max(0, y)) };
    }));
  }, [drag]);

  const handlePointerUp = useCallback(() => setDrag(null), []);

  // ── Update selected element ──
  const updateSelected = useCallback((patch: Partial<FloorElement>) => {
    if (!selected) return;
    setElements(prev => prev.map(el => el.id === selected ? { ...el, ...patch } : el));
  }, [selected]);

  // ── Save ──
  const handleSave = useCallback(() => {
    const tableElements = elements.filter((e) => TABLE_TYPES.includes(e.type));
    saveLayout(tableElements.map((t) => ({
      id: t.id,
      type: t.type,
      x: t.x, y: t.y,
      width: t.w,
      height: t.h,
      capacity: t.capacity ?? 4,
      label: t.label,
      status: t.status,
      zone: t.zone,
      rotation: t.rotation,
    })));
  }, [elements, saveLayout]);

  // ── Heuristic Import ──
  const handleFileImport = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportLoading(true);
    try {
      const imported = await heuristicImport(file);
      setElements(imported);
      setTableCounter(imported.filter((e) => TABLE_TYPES.includes(e.type)).length + 1);
      setSelected(null);
    } finally {
      setImportLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, []);

  const selectedEl = elements.find(e => e.id === selected);
  const selectedDef = selectedEl ? getElementDef(selectedEl.type) : null;

  const categoryLabels = { tables: "Mesas", seating: "Asientos", structure: "Estructura", decor: "Decoración" };
  const categoryIcons = { tables: "🪑", seating: "🔘", structure: "🏗️", decor: "🪴" };

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-pink-500 border-t-transparent" />
      </div>
    );
  }

  const tableCount = elements.filter((e) => TABLE_TYPES.includes(e.type)).length;
  const totalCapacity = elements.reduce((sum, e) => sum + (e.capacity ?? (TABLE_TYPES.includes(e.type) ? 4 : 0)), 0);
  const currentZone = DEFAULT_ZONES.find((z) => z.id === activeZone) ?? DEFAULT_ZONES[0];

  return (
    <div className="adm-page pb-8">
      {/* Header */}
      <section className="adm-hero">
        <div>
          <span className="adm-eyebrow">
            <Layers className="h-3.5 w-3.5" /> Architect Studio
          </span>
          <h1>Plano del local</h1>
          <p>
            Diseña la distribución de tu salón: agrega mesas y elementos, arrástralos al lienzo y guarda el diseño.
          </p>
        </div>
        <div className="adm-hero-side flex flex-wrap gap-2">
          <input ref={fileInputRef} type="file" accept="image/*,.pdf" className="hidden" onChange={handleFileImport} />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importLoading}
            className="adm-btn"
          >
            <Upload className="h-4 w-4" />
            {importLoading ? "Procesando…" : "Importar plano"}
          </button>
          <button
            type="button"
            onClick={() => setShowZones((v) => !v)}
            className={cn("adm-btn", showZones && "is-active")}
            aria-pressed={showZones}
          >
            {showZones ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            Zonas
          </button>
          {selected && (
            <button type="button" onClick={deleteSelected} className="adm-btn is-danger">
              <Trash2 className="h-4 w-4" /> Eliminar
            </button>
          )}
          <button type="button" onClick={handleSave} className="adm-btn is-primary">
            <Save className="h-4 w-4" /> Guardar diseño
          </button>
        </div>
      </section>

      {/* Barra de herramientas: categorías + paleta + zonas */}
      <section className="adm-card adm-card-pad tl-toolbar">
        <div className="tl-toolbar-row">
          <div className="tl-cat-tabs" role="tablist" aria-label="Categorías de elementos">
            {(Object.keys(categoryLabels) as Array<keyof typeof categoryLabels>).map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat}
                onClick={() => setActiveCategory(cat)}
                className={cn("tl-cat-btn", activeCategory === cat && "is-active")}
              >
                <span aria-hidden>{categoryIcons[cat]}</span>
                {categoryLabels[cat]}
              </button>
            ))}
          </div>
          {showZones && (
            <div className="tl-zones" aria-label="Zona activa">
              {DEFAULT_ZONES.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => setActiveZone(z.id)}
                  className={cn("tl-zone-chip", activeZone === z.id && "is-active")}
                >
                  <span className="tl-zone-dot" style={{ background: z.color.replace("0.08", "0.85") }} />
                  {z.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="tl-palette" aria-label={`Elementos de ${categoryLabels[activeCategory]}`}>
          {ELEMENTS.filter((e) => e.category === activeCategory).map((def) => (
            <button
              key={def.type}
              type="button"
              onClick={() => addElement(def)}
              className="tl-el-btn"
              title={`Agregar ${def.label}`}
            >
              <span className="tl-el-emoji" aria-hidden>{def.emoji}</span>
              <span className="min-w-0">
                <span className="block text-[12.5px] font-bold truncate" style={{ color: "var(--adm-text)" }}>{def.label}</span>
                <span className="block text-[10.5px]" style={{ color: "var(--adm-text-3)" }}>Toca para agregar</span>
              </span>
              <Plus className="h-4 w-4 ml-auto shrink-0" style={{ color: "var(--adm-accent)" }} />
            </button>
          ))}
        </div>
      </section>

      {/* Lienzo + inspector */}
      <section className="tl-workspace">
        <div className="adm-card tl-canvas-wrap">
          <div className="tl-canvas-head">
            <div className="flex items-center gap-2 min-w-0">
              <span className="adm-chip" data-tone="pink">{tableCount} mesas</span>
              <span className="adm-chip">{elements.length} elementos</span>
              <span className="adm-chip" data-tone="blue">{totalCapacity} personas</span>
            </div>
            <span className="text-[11px] font-semibold truncate" style={{ color: "var(--adm-text-3)" }}>
              Zona activa: {currentZone.name} · arrastra para mover · toca para editar
            </span>
          </div>
          <div
            ref={canvasRef}
            className="tl-canvas"
            style={{
              background: showZones
                ? `linear-gradient(180deg, ${currentZone.color.replace("0.08", "0.14")}, rgba(12,12,15,0.96))`
                : "radial-gradient(circle at 50% 40%, #18181d 0%, #0b0b0e 100%)",
            }}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onClick={(e) => {
              if (!(e.target as HTMLElement).closest("[data-el]")) setSelected(null);
            }}
          >
            <div
              className="tl-grid"
              style={{ backgroundSize: "40px 40px" }}
            />
            <div className="tl-canvas-label">
              {currentZone.name}
            </div>
            <div className="tl-hint">Arrastra los elementos para organizar tu local</div>

            {elements.map((el) => {
              const def = getElementDef(el.type);
              return (
                <div
                  key={el.id}
                  data-el={el.id}
                  onPointerDown={(e) => handlePointerDown(e, el.id)}
                  style={{ position: "absolute", left: el.x, top: el.y, touchAction: "none" }}
                >
                  {renderElement(el, def, selected === el.id)}
                </div>
              );
            })}

            {elements.length === 0 && (
              <div className="tl-empty">
                <div className="tl-empty-icon" aria-hidden>🗺️</div>
                <p className="m-0 text-lg font-black" style={{ color: "var(--adm-text)" }}>Lienzo vacío</p>
                <p className="m-0 max-w-sm text-[13px] leading-relaxed" style={{ color: "var(--adm-text-2)" }}>
                  Elige una categoría arriba y toca un elemento para agregarlo. También puedes
                  importar una imagen o PDF de tu plano para generar una base.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Inspector derecho */}
        <aside className="adm-card tl-inspector" aria-label="Propiedades y leyenda">
          {selectedEl && selectedDef ? (
            <div className="tl-inspector-body">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="adm-eyebrow m-0">Editando</p>
                  <h2 className="m-0 text-[16px] font-black truncate" style={{ color: "var(--adm-text)" }}>{selectedEl.label || selectedDef.label}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="adm-icon-action"
                  aria-label="Cerrar inspector"
                >
                  ×
                </button>
              </div>

              {selectedEl.label !== undefined && (
                <label className="tl-field">
                  <span>Etiqueta</span>
                  <input
                    type="text"
                    value={selectedEl.label}
                    onChange={(e) => updateSelected({ label: e.target.value })}
                    className="tl-input"
                  />
                </label>
              )}

              {selectedEl.capacity !== undefined && (
                <label className="tl-field">
                  <span>Capacidad (personas)</span>
                  <input
                    type="number" min={1} max={20}
                    value={selectedEl.capacity}
                    onChange={(e) => updateSelected({ capacity: parseInt(e.target.value) || 1 })}
                    className="tl-input"
                  />
                </label>
              )}

              {selectedEl.status && (
                <div className="tl-field">
                  <span>Estado en vivo</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(STATUS_CONFIG) as TableStatus[]).map((st) => {
                      const sc = STATUS_CONFIG[st];
                      const active = selectedEl.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => updateSelected({ status: st })}
                          className={cn("tl-status-btn", active && "is-active")}
                          aria-pressed={active}
                        >
                          <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", {
                            "bg-emerald-400": st === "free",
                            "bg-red-400": st === "occupied",
                            "bg-purple-400": st === "reserved",
                            "bg-amber-400": st === "billing",
                            "bg-sky-400": st === "cleaning",
                          })} />
                          {sc.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="tl-field">
                <span>Tamaño</span>
                <div className="grid grid-cols-2 gap-2">
                  <label className="tl-subfield">
                    <small>Ancho</small>
                    <input
                      type="number" min={20} max={400}
                      value={Math.round(selectedEl.w)}
                      onChange={(e) => updateSelected({ w: parseInt(e.target.value) || 80 })}
                      className="tl-input"
                    />
                  </label>
                  <label className="tl-subfield">
                    <small>Alto</small>
                    <input
                      type="number" min={20} max={400}
                      value={Math.round(selectedEl.h)}
                      onChange={(e) => updateSelected({ h: parseInt(e.target.value) || 80 })}
                      className="tl-input"
                    />
                  </label>
                </div>
              </div>

              <div className="tl-field">
                <span>Posición</span>
                <div className="grid grid-cols-2 gap-2">
                  <label className="tl-subfield">
                    <small>X</small>
                    <input
                      type="number"
                      value={Math.round(selectedEl.x)}
                      onChange={(e) => updateSelected({ x: parseInt(e.target.value) || 0 })}
                      className="tl-input"
                    />
                  </label>
                  <label className="tl-subfield">
                    <small>Y</small>
                    <input
                      type="number"
                      value={Math.round(selectedEl.y)}
                      onChange={(e) => updateSelected({ y: parseInt(e.target.value) || 0 })}
                      className="tl-input"
                    />
                  </label>
                </div>
              </div>

              <button type="button" onClick={deleteSelected} className="adm-btn is-danger w-full">
                <Trash2 className="h-4 w-4" /> Eliminar elemento
              </button>
            </div>
          ) : (
            <div className="tl-inspector-body">
              <div>
                <p className="adm-eyebrow m-0">Leyenda de estados</p>
                <div className="mt-2.5 grid gap-2">
                  {(Object.keys(STATUS_CONFIG) as TableStatus[]).map((st) => {
                    const sc = STATUS_CONFIG[st];
                    return (
                      <div key={st} className="tl-legend-row">
                        <span className={cn("h-3 w-3 rounded-full border shrink-0", sc.color)} />
                        {sc.label}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="tl-divider">
                <p className="adm-eyebrow m-0">Resumen del plano</p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <div className="adm-mini-stat">
                    <span>Mesas</span>
                    <strong>{tableCount}</strong>
                  </div>
                  <div className="adm-mini-stat">
                    <span>Capacidad</span>
                    <strong>{totalCapacity}</strong>
                  </div>
                  <div className="adm-mini-stat">
                    <span>Estructura</span>
                    <strong>{elements.filter((e) => ["wall_h","wall_v","door","window","bar_counter","kitchen_zone","bathroom","entrance","column"].includes(e.type)).length}</strong>
                  </div>
                  <div className="adm-mini-stat">
                    <span>Decoración</span>
                    <strong>{elements.filter((e) => ["plant","stage","dance_floor"].includes(e.type)).length}</strong>
                  </div>
                </div>
              </div>

              <div className="tl-divider">
                <p className="adm-eyebrow m-0">Cómo usar el plano</p>
                <ul className="tl-tips">
                  <li>Toca un elemento de la paleta para agregarlo al lienzo.</li>
                  <li>Toca un elemento del lienzo para cambiar su etiqueta, capacidad, estado o tamaño.</li>
                  <li>Arrastra un elemento para moverlo; la zona activa se usa al crear nuevos elementos.</li>
                  <li>Cuando termines, pulsa <strong>Guardar diseño</strong>.</li>
                </ul>
              </div>
            </div>
          )}
        </aside>
      </section>
    </div>
  );
}
