import { NextRequest, NextResponse } from "next/server";
import { loadPrintBusiness, printFileSlug, resolveImageDataUri, validatePrintAccess } from "@/lib/impresosPrintData";
import { buildPrintPdf, pieceById } from "@/lib/impresosPrintPdf";
import { NICHE_TEMPLATES } from "@/lib/impresosTemplates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Generador de PDFs print-ready.
 *
 * GET /api/impresos/pdf?piece=rewards_a3&businessId=<id|slug>&access=<admin|temp>
 *   &bunz=25&reward=25&template=coffee&mode=discover
 *
 * El acceso puede ser la clave admin, un código temporal de 24 h o el `ref`
 * público del negocio (el kit ya está asociado a ese negocio). Nunca se acepta
 * un negocio distinto al del scope del código temporal.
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

    const [businessLogo, rabbitLogo, rabbitBlackLogo] = await Promise.all([
      business.logoUrl ? resolveImageDataUri(business.logoUrl) : Promise.resolve(null),
      resolveImageDataUri("/logo_conejo.png"),
      resolveImageDataUri("/logo_conejo_blk.png"),
    ]);
    const logoData = businessLogo;

    const qrRewards = `https://rabbitty.me/download?ref=${encodeURIComponent(
      business.refCode,
    )}&bunz=${welcomeBunz}`;
    const qrMembership = `https://app.rabbitty.me/affiliate/${encodeURIComponent(
      business.id,
    )}?tab=memberships&mode=${mode}`;

    const pdf = await buildPrintPdf(
      {
        business,
        template,
        rewardPct,
        welcomeBunz,
        membershipMode: mode,
        logoData,
        rabbitLogo,
        rabbitBlackLogo,
        qrRewards,
        qrMembership,
        generatedAt: new Date(),
      },
      piece.id,
    );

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
        "X-Print-Bleed": "3mm",
      },
    });
  } catch (error) {
    console.error("[impresos/pdf]", error);
    return NextResponse.json(
      {
        error:
          "No se pudo generar el PDF. Revisa el negocio/acceso o intenta de nuevo.",
      },
      { status: 500 },
    );
  }
}
