import React from "react";
import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import { PDFDocument } from "pdf-lib";
import QRCode from "qrcode";
import type { NicheTemplate } from "./impresosTemplates";
import type { PrintBusiness, PrintPlan } from "./impresosPrintData";

/**
 * ── PDFs de imprenta ─────────────────────────────────────────────────────────
 *
 * Cada pieza se genera server-side con:
 * - medidas en milímetros y sangrado de 3 mm,
 * - marcas de corte y área segura,
 * - TrimBox/BleedBox/ArtBox reales en el PDF,
 * - QR vectorial rasterizado a 1200 px (nítido a 300 dpi),
 * - una página por cara o una imposición de carpa doblada.
 *
 * No usa `window.print()` ni el tamaño de papel del navegador.
 */

const MM = 2.834645669;
const BLEED = 3;
const DEFAULT_SAFE = 8;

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
};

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
  },
];

export type PrintPdfInput = {
  business: PrintBusiness;
  template: NicheTemplate;
  rewardPct: number;
  welcomeBunz: number;
  membershipMode: "discover" | "acquire";
  logoData: string | null;
  rabbitLogo: string | null;
  rabbitBlackLogo: string | null;
  qrRewards: string;
  qrMembership: string;
  qrRewardsPng: string;
  qrMembershipPng: string;
  generatedAt: Date;
};

const C = {
  black: "#09090B",
  nearBlack: "#111113",
  white: "#FFFFFF",
  zinc50: "#FAFAFA",
  zinc100: "#F4F4F5",
  zinc200: "#E4E4E7",
  zinc300: "#D4D4D8",
  zinc400: "#A1A1AA",
  zinc500: "#71717A",
  zinc600: "#52525B",
  zinc700: "#3F3F46",
  zinc800: "#27272A",
  pink: "#E91E63",
  pinkLight: "#F472B6",
  amber: "#F59E0B",
  emerald: "#10B981",
};

const s = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    color: C.black,
  },
  mark: { position: "absolute" },
  content: { position: "absolute" },
  row: { flexDirection: "row" },
  col: { flexDirection: "column" },
  between: { justifyContent: "space-between" },
  center: { alignItems: "center", justifyContent: "center" },
  brandRow: { flexDirection: "row", alignItems: "center" },
  logo: { objectFit: "contain" },
  pill: {
    borderRadius: 999,
    borderWidth: 0.8,
    paddingHorizontal: 3.2 * MM,
    paddingVertical: 1.2 * MM,
  },
  mono: { fontFamily: "Courier" },
  small: { fontSize: 6.5, lineHeight: 1.35 },
  tiny: { fontSize: 5.5, lineHeight: 1.3 },
  h1: { fontSize: 34, lineHeight: 1.03, fontWeight: "bold" },
  h2: { fontSize: 20, lineHeight: 1.08, fontWeight: "bold" },
  h3: { fontSize: 13, lineHeight: 1.15, fontWeight: "bold" },
  body: { fontSize: 8.5, lineHeight: 1.45 },
  bodySmall: { fontSize: 7, lineHeight: 1.4 },
});

function mm(value: number): number {
  return value * MM;
}

function Mark({
  left,
  top,
  width,
  height,
  color,
}: {
  left: number;
  top: number;
  width: number;
  height: number;
  color: string;
}) {
  return (
    <View
      style={[
        s.mark,
        {
          left: mm(left),
          top: mm(top),
          width: mm(width),
          height: mm(height),
          backgroundColor: color,
        },
      ]}
    />
  );
}

function CropMarks({
  trimW,
  trimH,
  color,
}: {
  trimW: number;
  trimH: number;
  color: string;
}) {
  const b = BLEED;
  return (
    <>
      <Mark left={0} top={b} width={b} height={0.25} color={color} />
      <Mark left={b} top={0} width={0.25} height={b} color={color} />
      <Mark left={b + trimW} top={b} width={b} height={0.25} color={color} />
      <Mark left={b + trimW} top={0} width={0.25} height={b} color={color} />
      <Mark left={0} top={b + trimH} width={b} height={0.25} color={color} />
      <Mark left={b} top={b + trimH} width={0.25} height={b} color={color} />
      <Mark left={b + trimW} top={b + trimH} width={b} height={0.25} color={color} />
      <Mark left={b + trimW} top={b + trimH} width={0.25} height={b} color={color} />
    </>
  );
}

function FoldMarks({ foldMm, color }: { foldMm: number; color: string }) {
  const b = BLEED;
  return (
    <>
      <Mark left={0} top={b + foldMm} width={b} height={0.25} color={color} />
      <Mark left={b + 148} top={b + foldMm} width={b} height={0.25} color={color} />
      <Text
        style={[
          s.mono,
          {
            position: "absolute",
            left: mm(1),
            top: mm(b + foldMm - 4),
            fontSize: 4.5,
            color,
            transform: "rotate(-90deg)",
          },
        ]}
      >
        DOBLAR
      </Text>
    </>
  );
}

function PrintablePage({
  trimW,
  trimH,
  background,
  markColor,
  safe = DEFAULT_SAFE,
  foldAt,
  children,
}: {
  trimW: number;
  trimH: number;
  background: string;
  markColor: string;
  safe?: number;
  foldAt?: number;
  children: React.ReactNode;
}) {
  const pageW = mm(trimW + BLEED * 2);
  const pageH = mm(trimH + BLEED * 2);
  return (
    <Page size={[pageW, pageH]} style={[s.page, { backgroundColor: background }]}>
      <CropMarks trimW={trimW} trimH={trimH} color={markColor} />
      {foldAt !== undefined && <FoldMarks foldMm={foldAt} color={markColor} />}
      <View
        style={[
          s.content,
          {
            left: mm(BLEED + safe),
            top: mm(BLEED + safe),
            width: mm(trimW - safe * 2),
            height: mm(trimH - safe * 2),
          },
        ]}
      >
        {children}
      </View>
    </Page>
  );
}

function Brand({
  dark,
  logoData,
  rabbitLogo,
  rabbitBlackLogo,
  businessName,
  showAffiliate = true,
}: {
  dark: boolean;
  logoData: string | null;
  rabbitLogo: string | null;
  rabbitBlackLogo: string | null;
  businessName: string;
  showAffiliate?: boolean;
}) {
  const logo = dark ? rabbitLogo : rabbitBlackLogo;
  const affiliateLogo = logoData ?? logo;
  return (
    <View style={[s.row, { alignItems: "center", justifyContent: "space-between" }]}>
      <View style={[s.brandRow, { gap: 2.5 * MM }]}>
        {logo ? <Image src={logo} style={[s.logo, { width: mm(11), height: mm(11) }]} /> : null}
        <View>
          <Text
            style={{
              fontSize: 14,
              fontWeight: "bold",
              letterSpacing: 1.4,
              color: dark ? C.white : C.black,
            }}
          >
            RABBITTY
          </Text>
          <Text
            style={[
              s.mono,
              {
                fontSize: 4.8,
                letterSpacing: 1.3,
                color: dark ? C.pinkLight : C.pink,
                marginTop: 0.7 * MM,
              },
            ]}
          >
            THE REAL-WORLD LOYALTY NETWORK
          </Text>
        </View>
      </View>
      {showAffiliate ? (
        <View
          style={[
            s.row,
            {
              alignItems: "center",
              gap: 2 * MM,
              borderRadius: 2.2 * MM,
              borderWidth: 0.7,
              borderColor: dark ? C.zinc700 : C.zinc200,
              backgroundColor: dark ? C.zinc800 : C.white,
              paddingHorizontal: 2.6 * MM,
              paddingVertical: 1.5 * MM,
            },
          ]}
        >
          {affiliateLogo ? (
            <Image
              src={affiliateLogo}
              style={[s.logo, { width: mm(6.5), height: mm(6.5), borderRadius: 1.2 * MM }]}
            />
          ) : null}
          <Text
            style={{
              fontSize: 7.5,
              fontWeight: "bold",
              color: dark ? C.white : C.black,
              maxWidth: mm(46),
            }}
          >
            {businessName}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Qr({
  dataUri,
  sizeMm,
  caption,
  dark,
}: {
  dataUri: string;
  sizeMm: number;
  caption?: string;
  dark: boolean;
}) {
  return (
    <View style={{ alignItems: "center" }}>
      <View
        style={{
          backgroundColor: C.white,
          padding: mm(1.2),
          borderRadius: mm(1.5),
        }}
      >
        <Image src={dataUri} style={{ width: mm(sizeMm), height: mm(sizeMm) }} />
      </View>
      {caption ? (
        <Text
          style={[
            s.mono,
            {
              fontSize: 5,
              letterSpacing: 0.8,
              color: dark ? C.zinc400 : C.zinc600,
              marginTop: 1.4 * MM,
              textAlign: "center",
            },
          ]}
        >
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

function Footer({
  dark,
  left,
  right,
}: {
  dark: boolean;
  left: string;
  right: string;
}) {
  return (
    <View
      style={[
        s.row,
        {
          borderTopWidth: 0.5,
          borderTopColor: dark ? C.zinc800 : C.zinc200,
          paddingTop: 2 * MM,
          justifyContent: "space-between",
          alignItems: "center",
        },
      ]}
    >
      <Text style={[s.tiny, { color: dark ? C.zinc400 : C.zinc500, maxWidth: "62%" }]}>
        {left}
      </Text>
      <Text style={[s.tiny, { color: dark ? C.zinc500 : C.zinc500 }]}>{right}</Text>
    </View>
  );
}

function poster(input: PrintPdfInput): React.ReactElement {
  const { business, template, rewardPct, logoData, rabbitLogo } = input;
  const dark = true;
  return (
    <PrintablePage
      trimW={297}
      trimH={420}
      background={C.black}
      markColor={C.white}
      safe={10}
    >
      <View style={{ flex: 1, justifyContent: "space-between" }}>
        <Brand
          dark={dark}
          logoData={logoData}
          rabbitLogo={rabbitLogo}
          rabbitBlackLogo={input.rabbitBlackLogo}
          businessName={business.name}
        />

        <View style={{ marginTop: 9 * MM }}>
          <View
            style={[
              s.row,
              s.pill,
              {
                alignSelf: "flex-start",
                alignItems: "center",
                gap: 2 * MM,
                borderColor: "rgba(233,30,99,0.45)",
                backgroundColor: "rgba(233,30,99,0.12)",
              },
            ]}
          >
            <Text style={[s.mono, { fontSize: 5.5, color: C.pinkLight, letterSpacing: 1 }]}>
              {template.posterTag.toUpperCase()} · {business.name.toUpperCase()}
            </Text>
          </View>

          <Text style={[s.h1, { color: C.white, marginTop: 6 * MM, fontSize: 46 }]}>
            {template.posterHeadlinePrefix}
          </Text>
          <Text style={[s.h1, { color: C.pink, marginTop: 1.5 * MM, fontSize: 46 }]}>
            {template.posterHeadlineHighlight}
          </Text>
          <Text
            style={[
              s.body,
              { color: C.zinc400, marginTop: 5 * MM, maxWidth: mm(150), fontSize: 10 },
            ]}
          >
            {template.posterDescription}
          </Text>

          <View style={[s.row, { gap: 5 * MM, marginTop: 9 * MM }]}>
            {[
              ["1", "Escanea", "Abre la cámara y apunta al QR."],
              ["2", "Actívate", "Regístrate en 30 segundos."],
              ["3", "Disfruta", "Acumula y canjea Bunz aquí."],
            ].map(([n, title, text]) => (
              <View key={n} style={{ flex: 1, flexDirection: "row", gap: 2.5 * MM }}>
                <View
                  style={{
                    width: mm(8),
                    height: mm(8),
                    borderRadius: mm(4),
                    backgroundColor: C.pink,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: C.white, fontSize: 8, fontWeight: "bold" }}>{n}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.white, fontSize: 8, fontWeight: "bold" }}>{title}</Text>
                  <Text style={[s.tiny, { color: C.zinc400, marginTop: 0.8 * MM }]}>{text}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        <View
          style={[
            s.row,
            {
              alignItems: "center",
              justifyContent: "space-between",
              borderWidth: 0.8,
              borderColor: C.zinc800,
              backgroundColor: C.nearBlack,
              borderRadius: 4 * MM,
              padding: 7 * MM,
              marginTop: 8 * MM,
            },
          ]}
        >
          <View style={{ maxWidth: mm(145) }}>
            <Text style={[s.mono, { fontSize: 5.5, color: C.zinc400, letterSpacing: 1 }]}>
              {input.welcomeBunz >= 5 ? "BENEFICIO PERMANENTE" : "ÚNETE A LA RED"}
            </Text>
            <Text style={[s.h1, { color: C.white, fontSize: 54, marginTop: 2 * MM }]}>
              {input.welcomeBunz >= 5 ? `+${Math.round(rewardPct)}% BUNZ` : "GANA BUNZ"}
            </Text>
            <Text style={[s.body, { color: C.zinc300, marginTop: 3 * MM, fontSize: 9 }]}>
              En cada consumo en {business.name}. Acumula y canjea cuando quieras.
            </Text>
            <Text style={[s.tiny, { color: C.zinc400, marginTop: 3 * MM }]}>
              Sin trámites engorrosos · Registro en 30 segundos
            </Text>
          </View>
          <Qr
            dataUri={input.qrRewardsPng}
            sizeMm={80}
            caption="ESCANEA CON TU CÁMARA"
            dark={true}
          />
        </View>

        <View style={[s.row, { gap: 4 * MM, marginTop: 6 * MM }]}>
          {[
            ["Sin plástico", "Tu saldo y beneficios viven en la app."],
            ["Saldo real", "1 Bunz = $1 MXN para canjear aquí."],
            ["Más lugares", "Descubre otros negocios de la red local."],
          ].map(([title, text]) => (
            <View
              key={title}
              style={{
                flex: 1,
                borderTopWidth: 0.7,
                borderTopColor: C.zinc800,
                paddingTop: 2.5 * MM,
              }}
            >
              <Text style={{ color: C.white, fontSize: 9, fontWeight: "bold" }}>{title}</Text>
              <Text style={[s.tiny, { color: C.zinc400, marginTop: 1 * MM }]}>{text}</Text>
            </View>
          ))}
        </View>

        <Footer
          dark={true}
          left={`Disponible para iOS & Android · Rabbitty Network · Punto oficial verificado en ${business.name}`}
          right={`1 BUNZ = $1 MXN${business.address ? ` · ${business.address}` : ""}`}
        />
      </View>
    </PrintablePage>
  );
}

function tableFront(input: PrintPdfInput): React.ReactElement {
  const { business, template, welcomeBunz, logoData, rabbitLogo } = input;
  return (
    <PrintablePage trimW={148} trimH={210} background={C.white} markColor={C.black}>
      <View style={{ flex: 1, justifyContent: "space-between" }}>
        <Brand dark={false} logoData={logoData} rabbitLogo={rabbitLogo}
          rabbitBlackLogo={input.rabbitBlackLogo} businessName={business.name} />
        <View style={{ alignItems: "center", marginTop: 8 * MM }}>
          <Text style={[s.mono, { fontSize: 5.8, color: C.pink, letterSpacing: 1.1 }]}>
            {template.tableWaitingCallout.toUpperCase()}
          </Text>
          <Text style={[s.h2, { color: C.black, textAlign: "center", marginTop: 2.5 * MM, fontSize: 22 }]}>
            {template.tableHeadline}
          </Text>
          <Text style={[s.h2, { color: C.pink, textAlign: "center", marginTop: 1 * MM, fontSize: 19 }]}>
            {welcomeBunz >= 5
              ? `DE $${welcomeBunz} BUNZ DE BIENVENIDA`
              : `GANA BUNZ EN CADA VISITA`}
          </Text>
          <Text style={[s.bodySmall, { color: C.zinc600, textAlign: "center", marginTop: 3.5 * MM }]}>
            1. Escanea el código con tu celular.{"\n"}
            2. Instala y regístrate en 30 segundos.{"\n"}
            3. Descubre tu saldo disponible al instante.
          </Text>
        </View>
        <View style={{ alignItems: "center" }}>
          <Qr dataUri={input.qrRewardsPng} sizeMm={46} caption="CÁMARA DEL CELULAR · IOS & ANDROID" dark={false} />
        </View>
        <View
          style={[
            s.row,
            {
              borderTopWidth: 0.5,
              borderTopColor: C.zinc200,
              paddingTop: 2.2 * MM,
              justifyContent: "space-between",
            },
          ]}
        >
          <Text style={[s.tiny, { color: C.zinc500 }]}>1 BUNZ = $1 MXN</Text>
          <Text style={[s.tiny, { color: C.zinc700, fontWeight: "bold" }]}>{business.name}</Text>
        </View>
      </View>
    </PrintablePage>
  );
}

function tableBack(input: PrintPdfInput): React.ReactElement {
  const { business, template, qrRewardsPng, logoData, rabbitLogo } = input;
  return (
    <PrintablePage trimW={148} trimH={210} background={C.black} markColor={C.white}>
      <View style={{ flex: 1, justifyContent: "space-between" }}>
        <Brand dark={true} logoData={logoData} rabbitLogo={rabbitLogo}
          rabbitBlackLogo={input.rabbitBlackLogo} businessName={business.name} />
        <View style={{ marginTop: 10 * MM }}>
          {[
            ["1", "Acumula en cada visita", template.tableStep1],
            ["2", "Sin tarjetas de plástico", "Todo vive en tu app de Rabbitty, siempre accesible y seguro."],
            ["3", "Canjea en tus compras", template.tableStep3],
          ].map(([n, title, text]) => (
            <View key={n} style={[s.row, { gap: 3 * MM, marginBottom: 5.5 * MM }]}>
              <View
                style={{
                  width: mm(7),
                  height: mm(7),
                  borderRadius: mm(3.5),
                  backgroundColor: C.pink,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: C.white, fontSize: 8, fontWeight: "bold" }}>{n}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.white, fontSize: 8, fontWeight: "bold" }}>{title}</Text>
                <Text style={[s.bodySmall, { color: C.zinc400, marginTop: 1 * MM }]}>{text}</Text>
              </View>
            </View>
          ))}
        </View>
        <View style={{ alignItems: "center" }}>
          <Qr dataUri={qrRewardsPng} sizeMm={34} caption="ESCANÉAME PARA REGISTRARTE" dark={true} />
        </View>
        <Footer dark={true} left={template.tableFooterHint} right="Powered by Rabbitty" />
      </View>
    </PrintablePage>
  );
}

function cashierA6(input: PrintPdfInput): React.ReactElement {
  const { business, template, welcomeBunz, qrRewardsPng, logoData, rabbitLogo } = input;
  return (
    <PrintablePage trimW={105} trimH={148} background={C.black} markColor={C.white} safe={6}>
      <View style={{ flex: 1, justifyContent: "space-between" }}>
        <Brand dark={true} logoData={logoData} rabbitLogo={rabbitLogo}
          rabbitBlackLogo={input.rabbitBlackLogo} businessName={business.name} />
        <View style={{ alignItems: "center" }}>
          <View
            style={[
              s.pill,
              {
                borderColor: "rgba(233,30,99,0.35)",
                backgroundColor: "rgba(233,30,99,0.12)",
              },
            ]}
          >
            <Text style={[s.mono, { fontSize: 4.8, color: C.pinkLight, letterSpacing: 0.8 }]}>
              {template.cashierTag.toUpperCase()}
            </Text>
          </View>
          <Text style={[s.h3, { color: C.white, textAlign: "center", marginTop: 2.5 * MM }]}>
            ¿YA TIENES TU CUENTA?
          </Text>
          <Text
            style={[
              s.bodySmall,
              { color: C.zinc300, textAlign: "center", marginTop: 2 * MM, maxWidth: mm(80) },
            ]}
          >
            {welcomeBunz >= 5
              ? `${template.cashierCallout} (${welcomeBunz} Bunz de bienvenida para nuevos Rabbitters).`
              : `${template.cashierCallout} — presenta tu Mi Código y acumula Bunz en cada visita.`}
          </Text>
        </View>
        <View style={{ alignItems: "center" }}>
          <Qr dataUri={qrRewardsPng} sizeMm={34} caption="ESCANEA Y ACTIVA TU CUENTA" dark={true} />
        </View>
        <Footer dark={true} left={business.name} right="1 BUNZ = $1 MXN" />
      </View>
    </PrintablePage>
  );
}

function guideA4(input: PrintPdfInput): React.ReactElement {
  const { business, template, welcomeBunz, rewardPct, logoData, rabbitLogo, generatedAt } = input;
  const month = generatedAt.toLocaleDateString("es-MX", { month: "long", year: "numeric" });
  return (
    <PrintablePage trimW={210} trimH={297} background={C.white} markColor={C.black} safe={10}>
      <View style={{ flex: 1, justifyContent: "space-between" }}>
        <View>
          <Brand dark={false} logoData={logoData} rabbitLogo={rabbitLogo}
          rabbitBlackLogo={input.rabbitBlackLogo} businessName={business.name} />
          <View
            style={[
              s.row,
              {
                marginTop: 6 * MM,
                alignItems: "flex-end",
                justifyContent: "space-between",
              },
            ]}
          >
            <View>
              <Text style={{ fontSize: 17, fontWeight: "bold", color: C.black }}>
                Guía de lanzamiento del negocio
              </Text>
              <Text style={[s.bodySmall, { color: C.zinc500, marginTop: 1.5 * MM }]}>
                {business.name} · {month}
              </Text>
            </View>
            <View style={[s.pill, { borderColor: C.zinc200, backgroundColor: C.zinc50 }]}>
              <Text style={[s.mono, { fontSize: 5.5, color: C.zinc600 }]}>
                PILOTO RABBITTY
              </Text>
            </View>
          </View>

          <View style={{ marginTop: 7 * MM }}>
            <Text style={[s.mono, { fontSize: 6, color: C.pink, letterSpacing: 0.9 }]}>
              {template.guideStaffTitle.toUpperCase()}
            </Text>
            <View
              style={{
                marginTop: 2.5 * MM,
                padding: 4.5 * MM,
                borderRadius: 3 * MM,
                backgroundColor: C.zinc50,
                borderWidth: 0.5,
                borderColor: C.zinc200,
              }}
            >
              <Text style={[s.bodySmall, { color: C.zinc800 }]}>
                <Text style={{ fontWeight: "bold" }}>Al cobrar o entregar:</Text>{"\n"}
                {template.guideScriptGreeting}
              </Text>
              <Text style={[s.bodySmall, { color: C.zinc800, marginTop: 3 * MM }]}>
                <Text style={{ fontWeight: "bold" }}>Si pregunta cómo funciona:</Text>{"\n"}
                {template.guideScriptExplain}
              </Text>
            </View>
          </View>

          <View style={{ marginTop: 6 * MM }}>
            <Text style={[s.mono, { fontSize: 6, color: C.zinc600, letterSpacing: 0.9 }]}>
              PARÁMETROS DEL PILOTO
            </Text>
            <View style={[s.row, { gap: 3 * MM, marginTop: 2.5 * MM }]}>
              {[
                ["Bono de bienvenida", welcomeBunz >= 5 ? `$${welcomeBunz} Bunz` : "—", welcomeBunz >= 5 ? `$${welcomeBunz} MXN` : "Promoción inactiva"],
                ["Recompensa", `+${Math.round(rewardPct)}% Bunz`, "Sobre consumo elegible"],
                ["Modelo", business.category, "Identidad protegida"],
              ].map(([label, value, hint]) => (
                <View
                  key={label}
                  style={{
                    flex: 1,
                    padding: 3.2 * MM,
                    borderRadius: 2.5 * MM,
                    borderWidth: 0.5,
                    borderColor: C.zinc200,
                    backgroundColor: C.zinc50,
                  }}
                >
                  <Text style={[s.mono, { fontSize: 4.8, color: C.zinc500 }]}>{label.toUpperCase()}</Text>
                  <Text style={{ fontSize: 9.5, fontWeight: "bold", color: C.black, marginTop: 1 * MM }}>
                    {value}
                  </Text>
                  <Text style={[s.tiny, { color: C.zinc500, marginTop: 0.5 * MM }]}>{hint}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={{ marginTop: 6 * MM }}>
            <Text style={[s.mono, { fontSize: 6, color: C.zinc600, letterSpacing: 0.9 }]}>
              MÉTRICAS QUE RECIBIRÁ EL NEGOCIO
            </Text>
            <View style={[s.row, { gap: 3 * MM, marginTop: 2.5 * MM }]}>
              {[
                "Escaneos únicos en mesa y caja",
                "Clientes nuevos registrados",
                "Bunz emitidos vs canjeados",
                "Tasa de retorno de clientes",
              ].map((item) => (
                <View
                  key={item}
                  style={{
                    flex: 1,
                    padding: 2.6 * MM,
                    borderRadius: 2.2 * MM,
                    backgroundColor: C.zinc50,
                    borderWidth: 0.5,
                    borderColor: C.zinc100,
                  }}
                >
                  <Text style={[s.tiny, { color: C.zinc700 }]}>• {item}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={{ marginTop: 6 * MM }}>
            <Text style={[s.mono, { fontSize: 6, color: C.zinc600, letterSpacing: 0.9 }]}>
              PREGUNTAS FRECUENTES DEL CLIENTE
            </Text>
            <View style={[s.row, { gap: 3 * MM, marginTop: 2.5 * MM }]}>
              {[
                ["¿Es gratis?", "Descargar, acumular y canjear no tiene costo para el cliente."],
                ["¿Cómo acumulo?", "Escanea el QR antes de pagar y recibe Bunz en tu wallet."],
                ["¿Dónde veo mi saldo?", "En Perfil → Wallet, siempre actualizado."],
              ].map(([q, a]) => (
                <View
                  key={q}
                  style={{
                    flex: 1,
                    padding: 2.6 * MM,
                    borderRadius: 2 * MM,
                    backgroundColor: C.zinc50,
                    borderWidth: 0.5,
                    borderColor: C.zinc200,
                  }}
                >
                  <Text style={{ fontSize: 7, fontWeight: "bold", color: C.black }}>{q}</Text>
                  <Text style={[s.tiny, { color: C.zinc600, marginTop: 0.8 * MM }]}>{a}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={{ marginTop: 6 * MM }}>
            <Text style={[s.mono, { fontSize: 6, color: C.zinc600, letterSpacing: 0.9 }]}>
              CHECKLIST DE LANZAMIENTO
            </Text>
            <View style={[s.row, { gap: 3 * MM, marginTop: 2.5 * MM }]}>
              {[
                "QR colocado en mesa y caja",
                "Personal capacitado con el guion",
                "Bono de bienvenida activo",
                "Primer reporte revisado a los 7 días",
              ].map((item) => (
                <View
                  key={item}
                  style={{
                    flex: 1,
                    padding: 2.4 * MM,
                    borderRadius: 2 * MM,
                    backgroundColor: C.zinc50,
                    borderWidth: 0.5,
                    borderColor: C.zinc200,
                  }}
                >
                  <Text style={[s.tiny, { color: C.zinc700 }]}>□ {item}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={{ marginTop: 5 * MM, alignItems: "center" }}>
            <Qr
              dataUri={input.qrRewardsPng}
              sizeMm={30}
              caption="ESCANEA PARA CONSULTAR EL KIT O ACTIVAR LA PROMOCIÓN"
              dark={false}
            />
          </View>
        </View>

        <Footer
          dark={false}
          left={`Rabbitty Network · Soporte: contacto@rabbitty.me · ${business.name}`}
          right="Powered by Rabbitty"
        />
      </View>
    </PrintablePage>
  );
}

function membershipTent(input: PrintPdfInput): React.ReactElement {
  const { business, logoData, rabbitLogo, qrMembershipPng } = input;
  const trimW = 148;
  const trimH = 210;
  const fold = 105;
  const pageW = mm(trimW + BLEED * 2);
  const pageH = mm(trimH + BLEED * 2);

  return (
    <Page size={[pageW, pageH]} style={[s.page, { backgroundColor: C.white }]}>
      <CropMarks trimW={trimW} trimH={trimH} color={C.black} />
      <FoldMarks foldMm={fold} color={C.pink} />

      <View
        style={{
          position: "absolute",
          left: mm(BLEED),
          top: mm(BLEED),
          width: mm(trimW),
          height: mm(fold),
          backgroundColor: C.black,
          padding: mm(7),
          justifyContent: "space-between",
        }}
      >
        <Brand dark={true} logoData={logoData} rabbitLogo={rabbitLogo}
          rabbitBlackLogo={input.rabbitBlackLogo} businessName={business.name} />
        <View>
          <Text style={[s.mono, { fontSize: 5, color: C.amber, letterSpacing: 0.8 }]}>
            CLUB DE MIEMBROS
          </Text>
          <Text style={[s.h2, { color: C.white, marginTop: 1.5 * MM, fontSize: 17 }]}>
            {input.membershipMode === "acquire"
              ? `HAZTE MIEMBRO DE ${business.name.toUpperCase()}`
              : "CONOCE NUESTRAS MEMBRESÍAS"}
          </Text>
          <Text style={[s.tiny, { color: C.zinc300, marginTop: 1.5 * MM }]}>
            Productos incluidos, beneficios recurrentes y experiencias para clientes favoritos.
          </Text>
        </View>
        <Qr dataUri={qrMembershipPng} sizeMm={27} caption="ESCANEA Y DESCUBRE TU MEMBRESÍA" dark={true} />
      </View>

      <View
        style={{
          position: "absolute",
          left: mm(BLEED),
          top: mm(BLEED + fold),
          width: mm(trimW),
          height: mm(fold),
          backgroundColor: C.white,
          padding: mm(7),
          justifyContent: "space-between",
          transform: "rotate(180deg)",
        }}
      >
        <View>
          <Text style={[s.mono, { fontSize: 5, color: C.pink, letterSpacing: 0.8 }]}>
            ¿CÓMO FUNCIONA?
          </Text>
          <Text style={[s.h3, { color: C.black, marginTop: 1.5 * MM }]}>
            Tus beneficios siempre contigo, sin tarjetas de plástico
          </Text>
          {[
            ["1", "Elige tu plan ideal", `Escanea el código y consulta los planes vigentes de ${business.name}.`],
            ["2", "Activa tu Membership Pass", "Tu credencial vive en tu celular con tus usos disponibles en tiempo real."],
            ["3", "Muestra tu QR en cada visita", "El equipo lo escanea para aplicar productos, descuentos o accesos incluidos."],
          ].map(([n, title, text]) => (
            <View key={n} style={[s.row, { gap: 2.5 * MM, marginTop: 3 * MM }]}>
              <View
                style={{
                  width: mm(6),
                  height: mm(6),
                  borderRadius: mm(3),
                  backgroundColor: C.black,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: C.white, fontSize: 7, fontWeight: "bold" }}>{n}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.black, fontSize: 7.5, fontWeight: "bold" }}>{title}</Text>
                <Text style={[s.tiny, { color: C.zinc600, marginTop: 0.7 * MM }]}>{text}</Text>
              </View>
            </View>
          ))}
        </View>
        <View style={{ alignItems: "center" }}>
          <Qr dataUri={qrMembershipPng} sizeMm={24} caption="VER PLANES VIGENTES" dark={false} />
          <Text style={[s.tiny, { color: C.zinc500, marginTop: 1 * MM }]}>
            {business.name} · Powered by Rabbitty
          </Text>
        </View>
      </View>
    </Page>
  );
}

function membershipA6(input: PrintPdfInput): React.ReactElement {
  const { business, logoData, rabbitLogo, qrMembershipPng } = input;
  return (
    <PrintablePage trimW={105} trimH={148} background={C.black} markColor={C.white} safe={6}>
      <View style={{ flex: 1, justifyContent: "space-between" }}>
        <Brand dark={true} logoData={logoData} rabbitLogo={rabbitLogo}
          rabbitBlackLogo={input.rabbitBlackLogo} businessName={business.name} />
        <View style={{ alignItems: "center" }}>
          <Text style={[s.mono, { fontSize: 4.8, color: C.amber, letterSpacing: 0.8 }]}>
            MEMBERSHIP CLUB
          </Text>
          <Text style={[s.h3, { color: C.white, textAlign: "center", marginTop: 2.5 * MM }]}>
            ¿YA ERES MIEMBRO?
          </Text>
          <Text
            style={[
              s.bodySmall,
              { color: C.zinc300, textAlign: "center", marginTop: 2 * MM, maxWidth: mm(78) },
            ]}
          >
            Únete al club de {business.name} y disfruta productos incluidos, descuentos y
            beneficios exclusivos en cada visita.
          </Text>
        </View>
        <View style={{ alignItems: "center" }}>
          <Qr
            dataUri={qrMembershipPng}
            sizeMm={34}
            caption={input.membershipMode === "acquire" ? "ESCANEA PARA UNIRTE HOY" : "ESCANEA Y CONOCE LOS PLANES"}
            dark={true}
          />
        </View>
        <Footer dark={true} left={`Membresías de ${business.name}`} right="Powered by Rabbitty" />
      </View>
    </PrintablePage>
  );
}

const CYCLE_LABEL: Record<string, string> = {
  DAILY: "por día",
  WEEKLY: "por semana",
  MONTHLY: "al mes",
  FIXED: "en tu vigencia",
};

const INTERVAL_LABEL: Record<string, string> = {
  MONTHLY: "/ mes",
  QUARTERLY: "/ trimestre",
  SEMIANNUAL: "/ semestre",
  ANNUAL: "/ año",
  ONE_TIME: "pago único",
};

function planBenefits(plan: PrintPlan): string[] {
  return (plan.benefitRules || []).slice(0, 5).map((rule) => {
    const cycle = CYCLE_LABEL[rule.cycleResetType] ?? "por ciclo";
    if (rule.type === "INCLUDED_PRODUCT") {
      return `${rule.quotaPerCycle} producto${rule.quotaPerCycle > 1 ? "s" : ""} incluido${rule.quotaPerCycle > 1 ? "s" : ""} ${cycle}`;
    }
    if (rule.type === "DISCOUNT_PCT") return `${rule.discountPct ?? 15}% de descuento en consumos elegibles`;
    if (rule.type === "CREDIT_BALANCE") return `$${rule.creditBalance ?? rule.quotaPerCycle} MXN de saldo promocional ${cycle}`;
    if (rule.type === "EVENT_ACCESS") return `${rule.quotaPerCycle} acceso${rule.quotaPerCycle > 1 ? "s" : ""} a experiencias`;
    if (rule.type === "BULK_PACK") return `Bolsa de ${rule.quotaPerCycle} consumos ${cycle}`;
    if (rule.type === "MEMBER_CONSUMPTION") return `${rule.quotaPerCycle} consumo${rule.quotaPerCycle > 1 ? "s" : ""} de miembro ${cycle}`;
    return `Beneficio de miembro (${rule.quotaPerCycle})`;
  });
}

function membershipA4(input: PrintPdfInput): React.ReactElement {
  const { business, logoData, rabbitLogo, qrMembershipPng } = input;
  const preview = business.plans.slice(0, 3);
  return (
    <PrintablePage trimW={210} trimH={297} background={C.black} markColor={C.white} safe={10}>
      <View style={{ flex: 1, justifyContent: "space-between" }}>
        <View>
          <Brand dark={true} logoData={logoData} rabbitLogo={rabbitLogo}
          rabbitBlackLogo={input.rabbitBlackLogo} businessName={business.name} />
          <View style={{ marginTop: 8 * MM }}>
            <Text style={[s.mono, { fontSize: 6, color: C.amber, letterSpacing: 1 }]}>
              PROGRAMA OFICIAL DE MEMBRESÍAS
            </Text>
            <Text style={[s.h2, { color: C.white, marginTop: 2 * MM, fontSize: 24 }]}>
              Elige tu membresía en {business.name}
            </Text>
            <Text style={[s.bodySmall, { color: C.zinc400, marginTop: 2 * MM, maxWidth: mm(150) }]}>
              Convierte tus visitas habituales en beneficios garantizados, productos incluidos y
              experiencias exclusivas directo en tu celular.
            </Text>
          </View>

          {preview.length > 0 ? (
            <View style={[s.row, { gap: 3.5 * MM, marginTop: 7 * MM }]}>
              {preview.map((plan, index) => (
                <View
                  key={plan.planId}
                  style={{
                    flex: 1,
                    borderRadius: 3 * MM,
                    borderWidth: index === 1 ? 1 : 0.5,
                    borderColor: index === 1 ? C.amber : C.zinc800,
                    backgroundColor: index === 1 ? "#241A08" : C.nearBlack,
                    padding: 4 * MM,
                    justifyContent: "space-between",
                  }}
                >
                  <View>
                    <Text style={[s.mono, { fontSize: 5.2, color: index === 1 ? C.amber : C.zinc400 }]}>
                      PLAN 0{index + 1}
                    </Text>
                    <Text style={{ color: C.white, fontSize: 11, fontWeight: "bold", marginTop: 1.5 * MM }}>
                      {plan.name}
                    </Text>
                    {plan.description ? (
                      <Text style={[s.tiny, { color: C.zinc400, marginTop: 1 * MM }]}>
                        {plan.description}
                      </Text>
                    ) : null}
                    <Text style={{ color: C.white, fontSize: 17, fontWeight: "bold", marginTop: 3 * MM }}>
                      ${plan.priceFiat.toLocaleString("es-MX")}
                    </Text>
                    <Text style={[s.tiny, { color: C.zinc400 }]}>
                      {plan.currency} {INTERVAL_LABEL[plan.billingInterval] ?? plan.billingInterval}
                    </Text>
                  </View>
                  <View style={{ marginTop: 3 * MM }}>
                    {planBenefits(plan).map((benefit) => (
                      <Text key={benefit} style={[s.tiny, { color: C.zinc200, marginTop: 1.2 * MM }]}>
                        • {benefit}
                      </Text>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View
              style={{
                marginTop: 8 * MM,
                padding: 7 * MM,
                borderRadius: 3 * MM,
                borderWidth: 0.5,
                borderColor: C.zinc800,
                backgroundColor: C.nearBlack,
                alignItems: "center",
              }}
            >
              <Text style={[s.h3, { color: C.white }]}>Planes vigentes en el admin</Text>
              <Text style={[s.bodySmall, { color: C.zinc400, marginTop: 2 * MM, textAlign: "center" }]}>
                Escanea el código para consultar los planes y beneficios activos de {business.name}.
              </Text>
            </View>
          )}
        </View>

        <View style={[s.row, { gap: 3 * MM, marginTop: 7 * MM }]}>
          {[
            ["Beneficios", "En comercios participantes de la red."],
            ["Choice", "Un beneficio especial cada mes."],
            ["Insider", "Acceso anticipado y experiencias."],
          ].map(([title, text]) => (
            <View
              key={title}
              style={{
                flex: 1,
                padding: 3.2 * MM,
                borderRadius: 2.2 * MM,
                borderWidth: 0.5,
                borderColor: C.zinc800,
                backgroundColor: C.nearBlack,
              }}
            >
              <Text style={{ color: C.amber, fontSize: 7.5, fontWeight: "bold" }}>{title}</Text>
              <Text style={[s.tiny, { color: C.zinc300, marginTop: 1 * MM }]}>{text}</Text>
            </View>
          ))}
        </View>

        <View style={[s.row, { gap: 3 * MM, marginTop: 6 * MM }]}>
          {[
            ["1", "Escanea el QR"],
            ["2", "Elige tu plan"],
            ["3", "Activa tu Pass"],
          ].map(([n, text]) => (
            <View
              key={n}
              style={{
                flex: 1,
                flexDirection: "row",
                alignItems: "center",
                gap: 2 * MM,
                padding: 2.6 * MM,
                borderRadius: 2 * MM,
                borderWidth: 0.5,
                borderColor: C.zinc800,
                backgroundColor: C.nearBlack,
              }}
            >
              <Text style={{ color: C.amber, fontSize: 9, fontWeight: "bold" }}>{n}</Text>
              <Text style={[s.tiny, { color: C.zinc200 }]}>{text}</Text>
            </View>
          ))}
        </View>

        <View
          style={[
            s.row,
            {
              alignItems: "center",
              justifyContent: "space-between",
              borderWidth: 0.5,
              borderColor: C.zinc800,
              backgroundColor: C.nearBlack,
              borderRadius: 3 * MM,
              padding: 5 * MM,
            },
          ]}
        >
          <View style={{ maxWidth: mm(120) }}>
            <Text style={[s.mono, { fontSize: 5.5, color: C.amber, letterSpacing: 0.8 }]}>
              ACTIVACIÓN DIGITAL INMEDIATA
            </Text>
            <Text style={[s.h3, { color: C.white, marginTop: 1.5 * MM }]}>
              Escanea para consultar condiciones o adquirir tu membresía
            </Text>
            <Text style={[s.bodySmall, { color: C.zinc400, marginTop: 1.5 * MM }]}>
              Tu Membership Pass se activa al instante en tu teléfono. Muéstralo en caja en cada visita.
            </Text>
          </View>
          <Qr dataUri={qrMembershipPng} sizeMm={30} caption="MEMBRESÍAS EN VIVO" dark={true} />
        </View>

        <Footer
          dark={true}
          left={`Membresías sujetas a disponibilidad y términos vigentes de ${business.name}.`}
          right="Powered by Rabbitty"
        />
      </View>
    </PrintablePage>
  );
}

function sticker(input: PrintPdfInput): React.ReactElement {
  const { business, logoData, rabbitLogo, qrMembershipPng } = input;
  return (
    <PrintablePage trimW={90} trimH={90} background={C.white} markColor={C.zinc400} safe={0}>
      <View
        style={{
          position: "absolute",
          left: mm(-BLEED),
          top: mm(-BLEED),
          width: mm(96),
          height: mm(96),
          borderRadius: mm(48),
          backgroundColor: C.black,
          borderWidth: 1.2,
          borderColor: C.pink,
          alignItems: "center",
          justifyContent: "center",
          padding: mm(9),
        }}
      >
        <Brand dark={true} logoData={logoData} rabbitLogo={rabbitLogo}
          rabbitBlackLogo={input.rabbitBlackLogo} businessName={business.name} showAffiliate={false} />
        <Text
          style={[
            s.mono,
            { fontSize: 4.8, color: C.amber, letterSpacing: 0.8, textAlign: "center", marginTop: 4 * MM },
          ]}
        >
          ESTABLECIMIENTO OFICIAL
        </Text>
        <Text
          style={[
            s.h3,
            { color: C.white, textAlign: "center", marginTop: 1.5 * MM, fontSize: 11 },
          ]}
        >
          AQUÍ HAY BENEFICIOS PARA MIEMBROS
        </Text>
        <Text style={[s.tiny, { color: C.zinc400, textAlign: "center", marginTop: 1.5 * MM }]}>
          Escanea y conoce tu lugar especial en {business.name}
        </Text>
        <View style={{ marginTop: 3 * MM }}>
          <Qr dataUri={qrMembershipPng} sizeMm={25} dark={true} />
        </View>
        <Text style={[s.mono, { fontSize: 4.2, color: C.zinc500, marginTop: 2 * MM }]}>
          POWERED BY RABBITTY
        </Text>
      </View>
    </PrintablePage>
  );
}

function cr80(input: PrintPdfInput): React.ReactElement {
  const { business, logoData, rabbitLogo, qrMembershipPng } = input;
  return (
    <PrintablePage trimW={85.6} trimH={54} background={C.white} markColor={C.zinc400} safe={0}>
      <View
        style={{
          position: "absolute",
          left: mm(-BLEED),
          top: mm(-BLEED),
          width: mm(91.6),
          height: mm(60),
          borderRadius: mm(3),
          backgroundColor: C.black,
          borderWidth: 0.8,
          borderColor: C.amber,
          padding: mm(5),
          justifyContent: "space-between",
        }}
      >
        <View style={[s.row, { alignItems: "center", justifyContent: "space-between" }]}>
          <Brand dark={true} logoData={logoData} rabbitLogo={rabbitLogo}
          rabbitBlackLogo={input.rabbitBlackLogo} businessName={business.name} showAffiliate={false} />
          <Text style={[s.mono, { fontSize: 4.8, color: C.amber, letterSpacing: 0.6 }]}>
            MEMBER PASS
          </Text>
        </View>
        <View style={[s.row, { alignItems: "center", justifyContent: "space-between" }]}>
          <View style={{ maxWidth: mm(45) }}>
            <Text style={[s.mono, { fontSize: 4.2, color: C.zinc400, letterSpacing: 0.5 }]}>
              CREDENCIAL DE ACCESO
            </Text>
            <Text style={{ color: C.white, fontSize: 9, fontWeight: "bold", marginTop: 1 * MM }}>
              {business.name}
            </Text>
            <Text style={[s.tiny, { color: C.zinc400, marginTop: 1 * MM }]}>
              Escanea para abrir o activar tu membresía digital.
            </Text>
          </View>
          <Qr dataUri={qrMembershipPng} sizeMm={19} dark={true} />
        </View>
        <Text style={[s.mono, { fontSize: 4.2, color: C.zinc500 }]}>
          {business.name} · POWERED BY RABBITTY
        </Text>
      </View>
    </PrintablePage>
  );
}

function printGuide(business: PrintBusiness): React.ReactElement[] {
  const pieces = PRINT_PIECES.filter((piece) => piece.id !== "guia_imprenta");
  return [
    <PrintablePage key="guide-1" trimW={210} trimH={297} background={C.white} markColor={C.black} safe={10}>
      <View style={{ flex: 1, justifyContent: "space-between" }}>
        <View>
          <Text style={{ fontSize: 18, fontWeight: "bold", color: C.black }}>
            Guía de imprenta · Kit Rabbitty
          </Text>
          <Text style={[s.bodySmall, { color: C.zinc500, marginTop: 1.5 * MM }]}>
            {business.name} · Generado {new Date().toLocaleDateString("es-MX")} · Todos los PDFs incluyen 3 mm de sangrado.
          </Text>
          <View style={{ marginTop: 6 * MM, borderTopWidth: 1, borderTopColor: C.zinc200 }}>
            {pieces.map((piece) => (
              <View
                key={piece.id}
                style={[
                  s.row,
                  {
                    borderBottomWidth: 0.5,
                    borderBottomColor: C.zinc200,
                    paddingVertical: 2.4 * MM,
                    alignItems: "flex-start",
                  },
                ]}
              >
                <View style={{ width: mm(55) }}>
                  <Text style={{ fontSize: 7.5, fontWeight: "bold", color: C.black }}>
                    {piece.label}
                  </Text>
                  <Text style={[s.tiny, { color: C.zinc500, marginTop: 0.5 * MM }]}>
                    {piece.id}.pdf
                  </Text>
                </View>
                <View style={{ width: mm(33) }}>
                  <Text style={[s.tiny, { color: C.zinc600 }]}>
                    {piece.trimW} × {piece.trimH} mm
                  </Text>
                  <Text style={[s.tiny, { color: C.zinc500 }]}>
                    {piece.pages} pág. · {piece.sides}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.tiny, { color: C.zinc600 }]}>{piece.paper}</Text>
                  <Text style={[s.tiny, { color: C.zinc500, marginTop: 0.5 * MM }]}>
                    {piece.notes}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
        <Footer
          dark={false}
          left="Imprimir desde los PDFs descargados, nunca desde el navegador."
          right="Rabbitty · Guía de imprenta"
        />
      </View>
    </PrintablePage>,
    <PrintablePage key="guide-2" trimW={210} trimH={297} background={C.white} markColor={C.black} safe={10}>
      <View style={{ flex: 1, justifyContent: "space-between" }}>
        <View>
          <Text style={{ fontSize: 16, fontWeight: "bold", color: C.black }}>
            Instrucciones para el impresor
          </Text>
          <View style={{ marginTop: 5 * MM }}>
            {[
              ["Sangrado", "3 mm en los cuatro lados. No recortar el fondo antes de las marcas."],
              ["Marcas de corte", "Cada página trae marcas fuera del área de corte."],
              ["Área segura", "Texto y QR a ≥ 8 mm del corte (10 mm en A3/A4)."],
              ["Color", "PDF en RGB. Convertir a CMYK según el perfil de la imprenta; avisar si hay cambio de color."],
              ["Fondos", "Los PDFs ya incluyen fondos. No imprimir desde el navegador; usar el archivo."],
              ["QR", "Vector/ráster a 1200 px, ECC H, zona de silencio de 4 módulos. Probar escaneo a 20–30 cm."],
              ["A5 Rewards", "Una cara; doblar en montaña por la línea de 105 mm. La mitad inferior (vuelta negra) está rotada 180°."],
              ["Carpa Membership", "Una cara; doblar en montaña por la línea de 105 mm. La mitad inferior está rotada 180°."],
              ["Sticker", "Corte circular Ø90 mm; el arte sangra 3 mm."],
              ["CR80", "85.6 × 54 mm, esquinas 3 mm, una cara; PVC 0.76 mm."],
            ].map(([title, text]) => (
              <View key={title} style={{ marginTop: 3.2 * MM }}>
                <Text style={{ fontSize: 8, fontWeight: "bold", color: C.black }}>{title}</Text>
                <Text style={[s.bodySmall, { color: C.zinc600, marginTop: 0.7 * MM }]}>{text}</Text>
              </View>
            ))}
          </View>

          <View
            style={{
              marginTop: 7 * MM,
              padding: 4 * MM,
              borderRadius: 2.5 * MM,
              backgroundColor: C.zinc50,
              borderWidth: 0.5,
              borderColor: C.zinc200,
            }}
          >
            <Text style={{ fontSize: 8, fontWeight: "bold", color: C.black }}>
              Prueba de aceptación
            </Text>
            <Text style={[s.bodySmall, { color: C.zinc600, marginTop: 1 * MM }]}>
              1. Medir el corte con regla.{"\n"}
              2. Escanear cada QR con teléfono a 20–30 cm.{"\n"}
              3. Revisar registro frente/vuelta a contraluz.{"\n"}
              4. Confirmar que el negro no tenga filos blancos.
            </Text>
          </View>
        </View>
        <Footer
          dark={false}
          left="Ante cualquier duda, no escalar el arte: pedir el PDF original."
          right="Rabbitty · Guía de imprenta"
        />
      </View>
    </PrintablePage>,
  ];
}

function DocumentForPiece(input: PrintPdfInput, piece: PrintPieceId): React.ReactElement<React.ComponentProps<typeof Document>> {
  let pages: React.ReactElement | React.ReactElement[];
  switch (piece) {
    case "rewards_a3":
      pages = poster(input);
      break;
    case "rewards_a5":
      pages = [tableFront(input), tableBack(input)];
      break;
    case "rewards_a6":
      pages = cashierA6(input);
      break;
    case "rewards_a4":
      pages = guideA4(input);
      break;
    case "membership_tent":
      pages = membershipTent(input);
      break;
    case "membership_a6":
      pages = membershipA6(input);
      break;
    case "membership_a4":
      pages = membershipA4(input);
      break;
    case "membership_sticker":
      pages = sticker(input);
      break;
    case "membership_cr80":
      pages = cr80(input);
      break;
    case "guia_imprenta":
      pages = printGuide(input.business);
      break;
    default:
      pages = poster(input);
  }
  return <Document>{pages}</Document>;
}

async function qrDataUri(value: string): Promise<string> {
  const buffer = await QRCode.toBuffer(value, {
    type: "png",
    width: 1200,
    margin: 4,
    errorCorrectionLevel: "H",
    color: { dark: "#000000", light: "#FFFFFF" },
  });
  return `data:image/png;base64,${buffer.toString("base64")}`;
}

export async function buildPrintPdf(
  input: Omit<PrintPdfInput, "qrRewardsPng" | "qrMembershipPng">,
  piece: PrintPieceId,
): Promise<Buffer> {
  const [qrRewardsPng, qrMembershipPng] = await Promise.all([
    qrDataUri(input.qrRewards),
    qrDataUri(input.qrMembership),
  ]);

  const buffer = await renderToBuffer(
    DocumentForPiece({ ...input, qrRewardsPng, qrMembershipPng }, piece),
  );

  const specs = PRINT_PIECES.filter((item) => item.id === piece);
  const spec = specs[0];
  if (!spec) return buffer;

  const pdf = await PDFDocument.load(buffer);
  const pageW = (spec.trimW + BLEED * 2) * MM;
  const pageH = (spec.trimH + BLEED * 2) * MM;
  const safe = spec.id.startsWith("rewards_a3") || spec.id.startsWith("rewards_a4") || spec.id.startsWith("membership_a4") || spec.id === "guia_imprenta" ? 10 : DEFAULT_SAFE;

  for (const page of pdf.getPages()) {
    page.setMediaBox(0, 0, pageW, pageH);
    page.setBleedBox(0, 0, pageW, pageH);
    page.setTrimBox(BLEED * MM, BLEED * MM, spec.trimW * MM, spec.trimH * MM);
    page.setArtBox((BLEED + safe) * MM, (BLEED + safe) * MM, (spec.trimW - safe * 2) * MM, (spec.trimH - safe * 2) * MM);
  }

  pdf.setTitle(`${spec.label} · ${input.business.name}`);
  pdf.setAuthor("Rabbitty");
  pdf.setSubject("Kit de materiales físicos Rabbitty");
  pdf.setCreator("Rabbitty Impresos");
  pdf.setProducer("Rabbitty Impresos");
  pdf.setKeywords(["Rabbitty", input.business.name, "imprenta", "print-ready"]);
  pdf.setCreationDate(input.generatedAt);
  pdf.setModificationDate(input.generatedAt);

  return Buffer.from(await pdf.save());
}

export function pieceById(id: string): PieceSpec | null {
  return PRINT_PIECES.find((piece) => piece.id === id) ?? null;
}
