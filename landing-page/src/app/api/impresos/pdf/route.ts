import { NextRequest, NextResponse } from "next/server";
import {
  loadPrintBusiness,
  printFileSlug,
  validatePrintAccess,
} from "@/lib/impresosPrintData";
import { buildPrintPdfFromPage } from "@/lib/impresosPrintChromium";
import { buildPrintPdf as buildLegacyGuide } from "@/lib/impresosPrintPdf";
import { pieceById } from "@/lib/impresosPrintSpecs";
import { NICHE_TEMPLATES } from "@/lib/impresosTemplates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Genera el PDF imprimiendo el MISMO DOM de `/impresos` con Chromium headless.
 *
 * GET /api/impresos/pdf?piece=rewards_a3&businessId=<id|slug>&access=<admin|temp>
 *   &bunz=25&reward=25&template=coffee&mode=discover
 */
export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams;
    const pieceId = String(params.get("piece") || "");
    const piece = pieceById(pieceId);
    if (!piece) {
      return NextResponse.json({ error: "Pieza inválida." }, { status: 400 });
    }

    const businessKey = String(
      params.get("businessId") || params.get("ref") || params.get("biz") || "",
    ).trim();
    if (!businessKey) {
      return NextResponse.json({ error: "Falta el negocio." }, { status: 400 });
    }

    const business = await loadPrintBusiness(businessKey);
    if (!business) {
      return NextResponse.json({ error: "Negocio no encontrado." }, { status: 404 });
    }

    const access = params.get("access");
    const ref = String(params.get("ref") || "").trim();
    const accessResult = await validatePrintAccess(access, business.id);
    const refAllowed =
      Boolean(ref) &&
      (ref === business.refCode || ref === business.id || ref === businessKey);
    if (!accessResult.ok && !refAllowed) {
      return NextResponse.json(
        { error: accessResult.ok ? "Acceso denegado." : accessResult.error },
        { status: 401 },
      );
    }

    const templateKey = String(params.get("template") || "").trim();
    const template =
      NICHE_TEMPLATES[templateKey] ||
      NICHE_TEMPLATES[business.nicheKey] ||
      NICHE_TEMPLATES.coffee;

    const rewardParam = Number(params.get("reward"));
    const rewardPct = Number.isFinite(rewardParam)
      ? Math.min(100, Math.max(0, rewardParam))
      : business.rewardPercentage;

    const bunzParam = Number(params.get("bunz"));
    const requestedBunz = Number.isFinite(bunzParam)
      ? Math.min(200, Math.max(5, Math.round(bunzParam)))
      : business.welcomeBunz;
    const welcomeBunz = business.welcomeBonusActive ? requestedBunz : 0;

    const mode = params.get("mode") === "acquire" ? "acquire" : "discover";

    const pdf =
      piece.id === "guia_imprenta"
        ? await buildLegacyGuide(
            {
              business,
              template,
              rewardPct,
              welcomeBunz,
              membershipMode: mode,
              logoData: null,
              rabbitLogo: null,
              rabbitBlackLogo: null,
              qrRewards: `https://rabbitty.me/download?ref=${encodeURIComponent(business.refCode)}&bunz=${welcomeBunz}`,
              qrMembership: `https://app.rabbitty.me/affiliate/${encodeURIComponent(business.id)}?tab=memberships&mode=${mode}`,
              generatedAt: new Date(),
            },
            "guia_imprenta",
          )
        : await buildPrintPdfFromPage({
            business,
            piece,
            bunz: welcomeBunz,
            reward: rewardPct,
            template: template.key,
            mode,
          });

    const date = new Date().toISOString().slice(0, 10);
    const filename = `${printFileSlug(business.name)}_${piece.id}_${date}.pdf`;

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Print-Piece": piece.id,
        "X-Print-Trim": `${piece.trimW}x${piece.trimH}mm`,
        "X-Print-Bleed": `${piece.bleed}mm`,
      },
    });
  } catch (error) {
    console.error("[impresos/pdf]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error && error.message.includes("generó")
            ? error.message
            : "No se pudo generar el PDF. Revisa el negocio/acceso o intenta de nuevo.",
      },
      { status: 500 },
    );
  }
}
