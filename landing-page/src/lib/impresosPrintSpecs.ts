export type PrintPieceId =
  | "rewards_a3"
  | "rewards_a5"
  | "rewards_a6"
  | "rewards_a4"
  | "membership_tent"
  | "membership_a6"
  | "membership_a4"
  | "membership_sticker"
  | "membership_cr80"
  | "guia_imprenta";

export type PieceSpec = {
  id: PrintPieceId;
  label: string;
  trimW: number;
  trimH: number;
  pages: number;
  sides: string;
  paper: string;
  notes: string;
  bleed: number;
};

export const BLEED_MM = 3;

export const PRINT_PIECES: PieceSpec[] = [
  {
    id: "rewards_a3",
    label: "Rewards · Cartel A3",
    trimW: 297,
    trimH: 420,
    pages: 1,
    sides: "Una cara",
    paper: "Couché mate 200–300 g",
    notes: "Cartel de entrada/cristalera. Incluye sangrado y marcas.",
    bleed: BLEED_MM,
  },
  {
    id: "rewards_a5",
    label: "Rewards · Hablador A5",
    trimW: 148,
    trimH: 210,
    pages: 1,
    sides: "Una cara · doblar en montaña",
    paper: "Couché mate 300 g o PVC 0.5–0.8 mm",
    notes:
      "Hoja A5; doblar a 105 mm. La mitad inferior (vuelta negra) va rotada 180° para que ambas caras queden upright.",
    bleed: BLEED_MM,
  },
  {
    id: "rewards_a6",
    label: "Rewards · Señal A6",
    trimW: 105,
    trimH: 148,
    pages: 1,
    sides: "Una cara",
    paper: "Couché mate 300 g o PVC 0.5–0.8 mm",
    notes: "Mostrador/caja.",
    bleed: BLEED_MM,
  },
  {
    id: "rewards_a4",
    label: "Rewards · Guía A4",
    trimW: 210,
    trimH: 297,
    pages: 1,
    sides: "Una cara",
    paper: "Bond 120–150 g",
    notes: "Documento interno para el negocio.",
    bleed: BLEED_MM,
  },
  {
    id: "membership_tent",
    label: "Membership · Carpa A5 doblada",
    trimW: 148,
    trimH: 210,
    pages: 1,
    sides: "Una cara · doblar en montaña",
    paper: "Couché mate 300 g o PVC 0.5–0.8 mm",
    notes:
      "Hoja A5; doblar a 105 mm. La mitad inferior va rotada 180° para que ambas caras queden upright.",
    bleed: BLEED_MM,
  },
  {
    id: "membership_a6",
    label: "Membership · Mostrador A6",
    trimW: 105,
    trimH: 148,
    pages: 1,
    sides: "Una cara",
    paper: "Couché mate 300 g o PVC 0.5–0.8 mm",
    notes: "Punto de pago/recepción.",
    bleed: BLEED_MM,
  },
  {
    id: "membership_a4",
    label: "Membership · Flyer A4",
    trimW: 210,
    trimH: 297,
    pages: 1,
    sides: "Una cara",
    paper: "Couché mate 150–200 g",
    notes: "Comparativo de planes.",
    bleed: BLEED_MM,
  },
  {
    id: "membership_sticker",
    label: "Membership · Sticker Ø90 mm",
    trimW: 90,
    trimH: 90,
    pages: 1,
    sides: "Una cara",
    paper: "Vinil adhesivo o PVC",
    notes: "Corte circular Ø90 mm; el arte sangra 3 mm.",
    bleed: BLEED_MM,
  },
  {
    id: "membership_cr80",
    label: "Membership · Tarjeta CR80",
    trimW: 85.6,
    trimH: 54,
    pages: 1,
    sides: "Una cara",
    paper: "PVC 0.76 mm",
    notes: "85.6 × 54 mm, esquinas 3 mm. Una cara.",
    bleed: BLEED_MM,
  },
  {
    id: "guia_imprenta",
    label: "Guía de imprenta",
    trimW: 210,
    trimH: 297,
    pages: 2,
    sides: "Una cara",
    paper: "Bond 120 g",
    notes: "Instrucciones y especificaciones para el impresor.",
    bleed: BLEED_MM,
  },
];

export function pieceById(id: string): PieceSpec | null {
  return PRINT_PIECES.find((piece) => piece.id === id) ?? null;
}

export function pageSizeMm(spec: PieceSpec): { width: number; height: number } {
  return { width: spec.trimW + spec.bleed * 2, height: spec.trimH + spec.bleed * 2 };
}
