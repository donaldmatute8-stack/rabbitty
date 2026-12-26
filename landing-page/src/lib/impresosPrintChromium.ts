import { existsSync } from "node:fs";
import puppeteer from "puppeteer-core";
import chromium from "@sparticuz/chromium-min";
import { PDFDocument, rgb } from "pdf-lib";
import type { PrintBusiness } from "./impresosPrintData";
import { pageSizeMm, type PieceSpec } from "./impresosPrintSpecs";

/**
 * ── PDF desde el mismo DOM de la web ────────────────────────────────────────
 *
 * Chromium headless abre `/impresos?print=1&piece=...` y hace `page.pdf()` con
 * el tamaño CSS exacto. Así el PDF es el mismo diseño que se ve en la web,
 * no una plantilla paralela.
 *
 * En Vercel usa @sparticuz/chromium-min: el binario se descarga una vez por
 * contenedor desde el release oficial de Chromium (no se empaqueta en la
 * función, que es donde fallaba el tracing del paquete completo).
 * En local puede usar Chrome del sistema con `CHROME_PATH`.
 */

const MM = 2.834645669;

/**
 * Pack oficial de Chromium para @sparticuz/chromium-min.
 * Sobrescribible con `CHROMIUM_PACK_URL` si se aloja en otro CDN.
 */
const CHROMIUM_PACK_VERSION = "v158.0.0";
const CHROMIUM_PACK_URL =
  process.env.CHROMIUM_PACK_URL ||
  `https://github.com/Sparticuz/chromium/releases/download/${CHROMIUM_PACK_VERSION}/chromium-${CHROMIUM_PACK_VERSION}-pack.${
    process.arch === "arm64" ? "arm64" : "x64"
  }.tar`;

function localChromePath(): string | null {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ].filter(Boolean) as string[];
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

function hexToRgb(hex: string) {
  const clean = hex.replace("#", "");
  const value = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

function printBaseUrl(): string {
  return (
    process.env.IMPRESOS_PRINT_BASE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://www.rabbitty.me"
  ).replace(/\/+$/, "");
}

export async function buildPrintPdfFromPage({
  business,
  piece,
  bunz,
  reward,
  template,
  mode,
}: {
  business: PrintBusiness;
  piece: PieceSpec;
  bunz: number;
  reward: number;
  template: string;
  mode: "discover" | "acquire";
}): Promise<Buffer> {
  const url = new URL("/impresos", printBaseUrl());
  url.searchParams.set("print", "1");
  url.searchParams.set("piece", piece.id);
  url.searchParams.set("businessId", business.id);
  url.searchParams.set("ref", business.refCode);
  url.searchParams.set("bunz", String(bunz));
  url.searchParams.set("reward", String(Math.round(reward)));
  url.searchParams.set("template", template);
  url.searchParams.set("mode", mode);

  const local = localChromePath();
  const executablePath = local || (await chromium.executablePath(CHROMIUM_PACK_URL));
  const browser = await puppeteer.launch({
    args: local
      ? ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"]
      : [...chromium.args, "--font-render-hinting=none", "--disable-dev-shm-usage"],
    defaultViewport: { width: 1440, height: 1200, deviceScaleFactor: 1 },
    executablePath,
    headless: true,
  });

  try {
    const page = await browser.newPage();
    page.on("pageerror", (error) => console.error("[impresos/print pageerror]", error));
    page.on("console", (message) => {
      if (message.type() === "error") console.error("[impresos/print console]", message.text());
    });
    await page.goto(url.toString(), { waitUntil: "networkidle0", timeout: 60_000 });
    // La página marca `data-print-ready` cuando terminó de hidratar y cargar datos.
    await page.waitForSelector('[data-print-ready="1"]', { timeout: 45_000 });
    await page.emulateMediaType("print");
    await new Promise((resolve) => setTimeout(resolve, 400));

    const raw = await page.pdf({
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
      timeout: 60_000,
    });

    const source = await PDFDocument.load(raw);
    if (source.getPageCount() !== piece.pages) {
      throw new Error(
        `La pieza ${piece.id} generó ${source.getPageCount()} páginas; se esperaban ${piece.pages}.`,
      );
    }

    const pageSize = pageSizeMm(piece);
    const trimW = piece.trimW * MM;
    const trimH = piece.trimH * MM;
    const bleed = piece.bleed * MM;
    const pageW = pageSize.width * MM;
    const pageH = pageSize.height * MM;
    const bleedColors =
      piece.id === "rewards_a3" ||
      piece.id === "rewards_a6" ||
      piece.id === "membership_a6" ||
      piece.id === "membership_a4" ||
      piece.id === "membership_sticker" ||
      piece.id === "membership_cr80"
        ? ["#000000"]
        : ["#FFFFFF"];

    // Piezas dobladas: el sangrado debe seguir el color de cada mitad, si no
    // el borde exterior muestra un filo del color equivocado tras el corte.
    const halfBleed =
      piece.id === "rewards_a5"
        ? { top: "#FFFFFF", bottom: "#000000" } // frente blanco arriba, vuelta negra abajo
        : piece.id === "membership_tent"
          ? { top: "#000000", bottom: "#FFFFFF" } // frente negro arriba
          : null;

    const pdf = await PDFDocument.create();
    for (let index = 0; index < source.getPageCount(); index++) {
      const [embedded] = await pdf.embedPdf(source, [index]);
      const page = pdf.addPage([pageW, pageH]);
      const hex = bleedColors[index] ?? bleedColors[0] ?? "#FFFFFF";
      const baseColor = halfBleed ? halfBleed.bottom : hex;
      page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: hexToRgb(baseColor) });
      if (halfBleed) {
        const foldY = bleed + trimH / 2;
        page.drawRectangle({
          x: 0,
          y: foldY,
          width: pageW,
          height: pageH - foldY,
          color: hexToRgb(halfBleed.top),
        });
      }
      page.drawPage(embedded, {
        x: bleed,
        y: bleed,
        width: trimW,
        height: trimH,
      });

      page.setMediaBox(0, 0, pageW, pageH);
      page.setBleedBox(0, 0, pageW, pageH);
      page.setTrimBox(bleed, bleed, trimW, trimH);
      page.setArtBox(bleed, bleed, trimW, trimH);

      const mark = 3 * MM;
      const thickness = 0.4;
      const markColor = rgb(1, 0, 1);
      const lines: Array<[number, number, number, number]> = [
        [0, bleed, mark, bleed],
        [bleed, 0, bleed, mark],
        [bleed + trimW, bleed, pageW, bleed],
        [bleed + trimW, 0, bleed + trimW, mark],
        [0, bleed + trimH, mark, bleed + trimH],
        [bleed, pageH - mark, bleed, pageH],
        [bleed + trimW, bleed + trimH, pageW, bleed + trimH],
        [bleed + trimW, pageH - mark, bleed + trimW, pageH],
      ];
      for (const [x1, y1, x2, y2] of lines) {
        page.drawLine({
          start: { x: x1, y: y1 },
          end: { x: x2, y: y2 },
          thickness,
          color: markColor,
        });
      }

      // Sticker: línea de troquel Ø90 mm (referencia para el corte circular).
      if (piece.id === "membership_sticker") {
        page.drawCircle({
          x: bleed + trimW / 2,
          y: bleed + trimH / 2,
          size: trimW / 2,
          borderColor: markColor,
          borderWidth: thickness,
        });
      }
    }

    pdf.setTitle(`${piece.label} · ${business.name}`);
    pdf.setAuthor("Rabbitty");
    pdf.setSubject("Kit de materiales físicos Rabbitty");
    pdf.setCreator("Rabbitty Impresos");
    pdf.setProducer("Rabbitty Impresos");
    pdf.setKeywords(["Rabbitty", business.name, "imprenta", "print-ready"]);
    pdf.setCreationDate(new Date());
    pdf.setModificationDate(new Date());

    return Buffer.from(await pdf.save());
  } finally {
    await browser.close().catch(() => {});
  }
}
