import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { auth } from "@rabbitty/auth";
import { isRoadmapEditor } from "@rabbitty/api/services/roadmapAccess";
import { RoadmapAdmin } from "@/components/roadmap/RoadmapAdmin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Roadmap privado · Rabbitty",
  robots: { index: false, follow: false },
};

/**
 * Tablero privado del roadmap. No está enlazado en el sidebar.
 *
 * Acceso: sesión de admin (el layout ya la exige) + correo en
 * `ROADMAP_PRIVATE_EMAILS` o God Admin con 2FA. Para el resto, 404.
 */
export default async function PrivateRoadmapPage() {
  const session = await auth();
  const email = session?.user?.email ?? null;
  if (!isRoadmapEditor(email)) notFound();

  return <RoadmapAdmin email={email ?? ""} />;
}
