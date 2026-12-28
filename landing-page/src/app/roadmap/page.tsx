import type { Metadata } from "next";
import { loadRoadmapData } from "@/lib/roadmap";
import { RoadmapExperience } from "./RoadmapExperience";

export const dynamic = "force-dynamic";

/**
 * Landing pública del roadmap en rabbitty.me/roadmap.
 *
 * Comparte solo lo marcado como público en el tablero privado. Se deja
 * `noindex` para que el enlace se comparta a inversionistas/aliados sin
 * publicarlo como una página de marketing permanente.
 */
export const metadata: Metadata = {
  title: "Roadmap 2027",
  description:
    "La ruta de Rabbitty para construir una red comercial local: adquisición, operación, membresías e intercambio.",
  alternates: { canonical: "https://www.rabbitty.me/roadmap" },
  robots: {
    index: false,
    follow: false,
  },
};

export default async function RoadmapPage() {
  const data = await loadRoadmapData();
  return <RoadmapExperience data={data} />;
}
