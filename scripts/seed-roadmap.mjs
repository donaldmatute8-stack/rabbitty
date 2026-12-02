#!/usr/bin/env node
/**
 * ── seed-roadmap.mjs ── contenido inicial del Roadmap 2027 ───────────────────
 *
 * Inserta frentes, hitos, tareas, notas y métricas SOLO si `roadmap_items`
 * está vacío. Después de la primera corrida, el tablero privado es la fuente
 * de verdad: este script no sobreescribe ediciones.
 *
 * Uso:
 *   railway run -s rabbitty-admin -e production -- node scripts/seed-roadmap.mjs
 */
import pg from "pg";

const dbUrl = process.env.CORE_DATABASE_URL || process.env.DATABASE_URL;
if (!dbUrl) {
  console.error("✗ Falta CORE_DATABASE_URL");
  process.exit(1);
}

const client = new pg.Client({
  connectionString: dbUrl,
  ssl: dbUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
});

const workstreams = [
  {
    slug: "growth-network",
    title: "Local Growth Network",
    summary:
      "Adquisición, onboarding, activación y expansión territorial. La unidad de crecimiento es la localidad, no el registro.",
    detail:
      "Tres niveles (Presence, Commerce, Operations), cinco canales y un journey de 60 días. Bucerías es el primer mercado.",
    owner: "Growth",
    sortOrder: 10,
  },
  {
    slug: "commerce-admin",
    title: "Commerce + Admin",
    summary:
      "Convertir presencia en pedidos y pedidos en hábito: catálogo, clientes, inventario, reportes y operación.",
    detail:
      "Incluye Admin móvil, pedidos, KDS, inventario, CRM y la capa de pedidos externos cuando exista integración autorizada.",
    owner: "Producto",
    sortOrder: 20,
  },
  {
    slug: "exchange",
    title: "Rabbitty Exchange",
    summary:
      "Inventario comercial no vendido convertido en distribución, alianzas y adquisición. REC separado de fiat y Bunz.",
    detail:
      "Exchange + Media Network. Primero se valida a mano con una red fundadora; después se construye el ledger y el matching.",
    owner: "Founder",
    sortOrder: 30,
  },
  {
    slug: "plus-merch",
    title: "Rabbitty Plus + Merch Intelligence",
    summary:
      "Membresía de beneficios, experiencias y ahorro real. Merch Intelligence monetiza afinidad sin comprar estatus.",
    detail:
      "Pass, Choice, Insider, Smart y Recognition. Lanzamiento con tres beneficios; Top Fans se gana por afinidad.",
    owner: "Producto",
    sortOrder: 40,
  },
  {
    slug: "platform-data",
    title: "Plataforma y datos",
    summary:
      "Onboarding, CRM, atribución, métricas y la infraestructura que hace repetible el crecimiento.",
    detail:
      "Sin P0 de onboarding, CRM y atribución no se puede escalar el equipo comercial ni medir CAC.",
    owner: "Producto + Datos",
    sortOrder: 50,
  },
];

const milestones = [
  // Growth
  {
    parent: "growth-network",
    slug: "2026-12-maquina-adquisicion",
    title: "Máquina de adquisición lista",
    summary: "Onboarding, CRM, atribución, material comercial y pipeline de Bucerías.",
    dueDate: "2026-12-31",
    status: "IN_PROGRESS",
    owner: "Growth",
    sortOrder: 10,
  },
  {
    parent: "growth-network",
    slug: "2027-01-bucerias-lanzamiento",
    title: "Lanzamiento de Bucerías",
    summary: "20–30 comercios prospectados, primeros 10 publicados y QR activos.",
    dueDate: "2027-01-31",
    status: "PLANNED",
    owner: "Growth",
    sortOrder: 20,
  },
  {
    parent: "growth-network",
    slug: "2027-02-densidad",
    title: "Densidad comercial",
    summary: "40–60 comercios acumulados y 25–35 realmente activos.",
    dueDate: "2027-02-28",
    status: "PLANNED",
    owner: "Growth",
    sortOrder: 30,
  },
  {
    parent: "growth-network",
    slug: "2027-03-operacion",
    title: "Pedidos y operación",
    summary: "Pasar de presencia a transacciones; identificar candidatos a Admin.",
    dueDate: "2027-03-31",
    status: "PLANNED",
    owner: "Growth + Producto",
    sortOrder: 40,
  },
  {
    parent: "growth-network",
    slug: "2027-04-expansion-cercana",
    title: "Expansión cercana",
    summary: "Mezcales, Nuevo Nayarit y La Cruz de Huanacaxtle.",
    dueDate: "2027-04-30",
    status: "PLANNED",
    owner: "Growth",
    sortOrder: 50,
  },
  {
    parent: "growth-network",
    slug: "2027-05-puerto-vallarta",
    title: "Puerto Vallarta",
    summary: "Abrir un mercado mayor sin abandonar Bucerías; afiliados ancla y medios.",
    dueDate: "2027-05-31",
    status: "PLANNED",
    owner: "Growth",
    sortOrder: 60,
  },
  {
    parent: "growth-network",
    slug: "2027-06-consolidacion",
    title: "Consolidación regional",
    summary: "Optimizar onboarding, CAC, retención y rentabilidad por afiliado.",
    dueDate: "2027-06-30",
    status: "PLANNED",
    owner: "Growth + Datos",
    sortOrder: 70,
  },
  {
    parent: "growth-network",
    slug: "2027-07-turismo",
    title: "Sayulita y San Pancho",
    summary: "Expansión turística selectiva: hoteles, restaurantes y experiencias.",
    dueDate: "2027-07-31",
    status: "PLANNED",
    owner: "Growth",
    sortOrder: 80,
  },
  {
    parent: "growth-network",
    slug: "2027-08-admin-adoption",
    title: "Admin Adoption",
    summary: "Campaña de conversión de afiliados a POS, inventario, reportes y CRM.",
    dueDate: "2027-08-31",
    status: "PLANNED",
    owner: "Producto + Growth",
    sortOrder: 90,
  },
  {
    parent: "growth-network",
    slug: "2027-09-estatal",
    title: "Expansión estatal",
    summary: "Tepic y evaluación de Guadalajara con responsables territoriales.",
    dueDate: "2027-09-30",
    status: "PLANNED",
    owner: "Founder",
    sortOrder: 100,
  },
  {
    parent: "growth-network",
    slug: "2027-10-red",
    title: "Growth Network multiregional",
    summary: "Campañas entre localidades, Exchange multilateral y alianzas regionales.",
    dueDate: "2027-10-31",
    status: "PLANNED",
    owner: "Founder",
    sortOrder: 110,
  },
  {
    parent: "growth-network",
    slug: "2027-11-optimizacion",
    title: "Optimización y escalamiento",
    summary: "Cohortes, CAC, conversión a Admin y ciudades con mejor potencial.",
    dueDate: "2027-11-30",
    status: "PLANNED",
    owner: "Datos",
    sortOrder: 120,
  },
  {
    parent: "growth-network",
    slug: "2027-12-cierre",
    title: "Cierre y siguiente ciclo",
    summary: "Rentabilidad, retención, Exchange y selección de nuevas ciudades.",
    dueDate: "2027-12-31",
    status: "PLANNED",
    owner: "Founder",
    sortOrder: 130,
  },

  // Commerce + Admin
  {
    parent: "commerce-admin",
    slug: "2026-12-admin-movil",
    title: "Admin móvil en producción",
    summary: "Dueños y gerentes operan desde /m; 11 rutas y selector de sucursal.",
    dueDate: "2026-12-15",
    status: "DONE",
    owner: "Producto",
    sortOrder: 10,
  },
  {
    parent: "commerce-admin",
    slug: "2027-03-primer-adaptador",
    title: "Primer adaptador externo",
    summary: "Evaluar y conectar un proveedor de pedidos con mejores condiciones técnicas.",
    dueDate: "2027-03-31",
    status: "PLANNED",
    owner: "Producto",
    sortOrder: 20,
  },
  {
    parent: "commerce-admin",
    slug: "2027-08-campana-admin",
    title: "Campaña Admin Adoption",
    summary: "Capacitación, casos de éxito y migración ordenada a POS/inventario.",
    dueDate: "2027-08-31",
    status: "PLANNED",
    owner: "Growth + Soporte",
    sortOrder: 30,
  },

  // Exchange
  {
    parent: "exchange",
    slug: "2026-12-red-fundadora",
    title: "Red fundadora validada a mano",
    summary: "3–5 aliados con inventario real y reglas de intercambio claras.",
    dueDate: "2026-12-31",
    status: "IN_PROGRESS",
    owner: "Founder",
    sortOrder: 10,
  },
  {
    parent: "exchange",
    slug: "2027-02-primera-campana",
    title: "Primera campaña financiada por Exchange",
    summary: "Medios, QR y códigos de atribución; medir registros y primeras compras.",
    dueDate: "2027-02-28",
    status: "PLANNED",
    owner: "Founder + Growth",
    sortOrder: 20,
  },
  {
    parent: "exchange",
    slug: "2027-06-exchange-operativo",
    title: "Exchange operativo",
    summary: "Ledger REC, valoración, ofertas, aprobaciones y redenciones.",
    dueDate: "2027-06-30",
    status: "PLANNED",
    owner: "Producto + Finanzas",
    sortOrder: 30,
  },
  {
    parent: "exchange",
    slug: "2027-10-exchange-multilateral",
    title: "Exchange multilateral",
    summary: "Matching, campañas cruzadas y expansión regional.",
    dueDate: "2027-10-31",
    status: "PLANNED",
    owner: "Producto",
    sortOrder: 40,
  },

  // Plus + Merch
  {
    parent: "plus-merch",
    slug: "2026-12-catalogo-plus",
    title: "Catálogo mínimo Plus",
    summary: "Tres beneficios piloto y precio validado con valor real medible.",
    dueDate: "2026-12-31",
    status: "PLANNED",
    owner: "Producto + Founder",
    sortOrder: 10,
  },
  {
    parent: "plus-merch",
    slug: "2027-03-piloto-plus",
    title: "Piloto Plus",
    summary: "Pass, Choice e Insider con 626 y comercios fundadores.",
    dueDate: "2027-03-31",
    status: "PLANNED",
    owner: "Producto",
    sortOrder: 20,
  },
  {
    parent: "plus-merch",
    slug: "2027-08-smart-recognition",
    title: "Smart + Recognition",
    summary: "Recomendaciones contextuales e insignias con datos reales.",
    dueDate: "2027-08-31",
    status: "PLANNED",
    owner: "Producto",
    sortOrder: 30,
  },
  {
    parent: "plus-merch",
    slug: "2027-10-merch-intelligence",
    title: "Merch Intelligence selectivo",
    summary: "Top Fans, colecciones y POD solo donde tráfico y economía lo justifiquen.",
    dueDate: "2027-10-31",
    status: "PLANNED",
    owner: "Producto",
    sortOrder: 40,
  },

  // Platform/Data
  {
    parent: "platform-data",
    slug: "2026-12-p0",
    title: "P0 de adquisición y datos",
    summary: "Onboarding, CSV, plantillas, CRM, atribución y panel de activación.",
    dueDate: "2026-12-31",
    status: "IN_PROGRESS",
    owner: "Producto",
    sortOrder: 10,
  },
  {
    parent: "platform-data",
    slug: "2027-03-gating-cohortes",
    title: "Gating por plan y cohortes",
    summary: "Paquetes, límites y analítica de activación/retención.",
    dueDate: "2027-03-31",
    status: "PLANNED",
    owner: "Producto + Datos",
    sortOrder: 20,
  },
];

const tasks = [
  // P0
  {
    parent: "2026-12-p0",
    slug: "p0-01-onboarding-asistido",
    title: "Onboarding asistido de comercios",
    summary: "Alta completa sin SQL manual: tenant, sucursal, owner, catálogo y publicación.",
    status: "IN_PROGRESS",
    priority: "P0",
    owner: "Producto",
    dueDate: "2026-12-20",
    isPublic: true,
  },
  {
    parent: "2026-12-p0",
    slug: "p0-02-csv",
    title: "Importación CSV de catálogo",
    summary: "Preview, errores por fila e idempotencia.",
    status: "PLANNED",
    priority: "P0",
    owner: "Producto",
    dueDate: "2026-12-22",
    isPublic: true,
  },
  {
    parent: "2026-12-p0",
    slug: "p0-03-plantillas",
    title: "Plantillas por vertical",
    summary: "Restaurante, café, gym, hotel, tienda y servicios.",
    status: "PLANNED",
    priority: "P0",
    owner: "Producto",
    dueDate: "2026-12-22",
    isPublic: true,
  },
  {
    parent: "2026-12-p0",
    slug: "p0-04-checklist",
    title: "Publicación con checklist",
    summary: "No publicar fichas incompletas; validar datos, horarios, fotos y QR.",
    status: "PLANNED",
    priority: "P0",
    owner: "Producto",
    dueDate: "2026-12-23",
    isPublic: true,
  },
  {
    parent: "2026-12-p0",
    slug: "p0-05-crm",
    title: "Merchant Acquisition CRM",
    summary: "Pipeline, zona, canal, responsable, seguimiento y motivo de pérdida.",
    status: "PLANNED",
    priority: "P0",
    owner: "Producto + Growth",
    dueDate: "2026-12-27",
    isPublic: true,
  },
  {
    parent: "2026-12-p0",
    slug: "p0-06-atribucion",
    title: "Atribución QR y enlaces",
    summary: "Origen de comercio/campaña, CAC y primera operación.",
    status: "PLANNED",
    priority: "P0",
    owner: "Producto",
    dueDate: "2026-12-27",
    isPublic: true,
  },
  {
    parent: "2026-12-p0",
    slug: "p0-07-activacion",
    title: "Panel de activación",
    summary: "Publicado → primera operación → recurrente.",
    status: "PLANNED",
    priority: "P0",
    owner: "Datos",
    dueDate: "2026-12-29",
    isPublic: true,
  },
  {
    parent: "2026-12-p0",
    slug: "p0-08-referidos",
    title: "Referidos de comercios",
    summary: "Recompensa solo después de onboarding + publicación + primera operación.",
    status: "PLANNED",
    priority: "P0",
    owner: "Producto",
    dueDate: "2026-12-29",
    isPublic: true,
  },
  {
    parent: "2026-12-p0",
    slug: "p0-09-plus",
    title: "Catálogo mínimo Plus",
    summary: "Tres beneficios con reglas, cupos y economía validada.",
    status: "PLANNED",
    priority: "P0",
    owner: "Producto + Founder",
    dueDate: "2026-12-30",
    isPublic: true,
  },
  {
    parent: "2026-12-p0",
    slug: "p0-10-exchange",
    title: "Validación manual de Exchange",
    summary: "3–5 aliados, inventario real y reglas de redención.",
    status: "IN_PROGRESS",
    priority: "P0",
    owner: "Founder",
    dueDate: "2026-12-30",
    isPublic: true,
  },

  // Bucerías
  {
    parent: "2027-01-bucerias-lanzamiento",
    slug: "bucerias-prospectos",
    title: "40–60 prospectos en Bucerías",
    summary: "Prioridad: restaurantes, cafés, taquerías y neverías; agregadores primero.",
    status: "PLANNED",
    priority: "P0",
    owner: "Growth",
    dueDate: "2027-01-15",
    isPublic: true,
  },
  {
    parent: "2027-01-bucerias-lanzamiento",
    slug: "bucerias-publicados",
    title: "Primeros 10 comercios publicados",
    summary: "Con QR colocado y checklist completo.",
    status: "PLANNED",
    priority: "P0",
    owner: "Growth",
    dueDate: "2027-01-31",
    isPublic: true,
  },
  {
    parent: "2027-02-densidad",
    slug: "bucerias-activos",
    title: "25–35 comercios activos",
    summary: "Activo = primera operación válida, no ficha publicada.",
    status: "PLANNED",
    priority: "P0",
    owner: "Growth",
    dueDate: "2027-02-28",
    isPublic: true,
  },
  {
    parent: "2027-03-operacion",
    slug: "bucerias-operando",
    title: "10 comercios operando en Rabbitty",
    summary: "Pedidos, canjes o ventas dentro de la plataforma.",
    status: "PLANNED",
    priority: "P1",
    owner: "Growth + Producto",
    dueDate: "2027-03-31",
    isPublic: true,
  },

  // Exchange
  {
    parent: "2026-12-red-fundadora",
    slug: "exchange-contratos",
    title: "Contratos y límites de REC",
    summary: "Respaldo, vencimientos, cupos y tratamiento fiscal. No emitir sin obligación verificable.",
    status: "PLANNED",
    priority: "P0",
    owner: "Finanzas + Legal",
    dueDate: "2026-12-20",
    isPublic: false,
  },
  {
    parent: "2026-12-red-fundadora",
    slug: "exchange-aliados",
    title: "10 empresas fundadoras en Puerto Vallarta",
    summary: "2 medios, 1 exterior, 1 imprenta, 2 hoteles y restaurantes.",
    status: "IN_PROGRESS",
    priority: "P0",
    owner: "Founder",
    dueDate: "2027-01-31",
    isPublic: true,
  },
  {
    parent: "2027-02-primera-campana",
    slug: "exchange-campana",
    title: "Campaña con QR y atribución",
    summary: "Medir registros, activaciones y primeras compras por aliado.",
    status: "PLANNED",
    priority: "P1",
    owner: "Founder + Growth",
    dueDate: "2027-02-28",
    isPublic: true,
  },

  // Plus
  {
    parent: "2026-12-catalogo-plus",
    slug: "plus-tres-beneficios",
    title: "Definir Pass, Choice e Insider",
    summary: "Reglas, cupos, horarios y valor real por beneficio.",
    status: "PLANNED",
    priority: "P0",
    owner: "Producto",
    dueDate: "2026-12-27",
    isPublic: true,
  },
  {
    parent: "2026-12-catalogo-plus",
    slug: "plus-economia",
    title: "Validar precio y economía",
    summary: "Costo real, patrocinio de comercios y ahorro realizado.",
    status: "PLANNED",
    priority: "P0",
    owner: "Founder + Finanzas",
    dueDate: "2026-12-30",
    isPublic: false,
  },

  // Platform
  {
    parent: "2026-12-p0",
    slug: "admin-movil-hecho",
    title: "Admin móvil /m en producción",
    summary: "Dueños, gerentes y admins; 11 rutas, sucursal y PWA.",
    status: "DONE",
    priority: "P1",
    owner: "Producto",
    dueDate: "2026-12-01",
    isPublic: true,
  },
  {
    parent: "2026-12-p0",
    slug: "roadmap-vivo",
    title: "Roadmap vivo público + privado",
    summary: "Landing /roadmap y tablero privado con agenda y bitácora.",
    status: "DONE",
    priority: "P1",
    owner: "Producto",
    dueDate: "2026-12-02",
    isPublic: true,
  },
];

const metrics = [
  {
    key: "merchant-leads",
    label: "Leads de comercios",
    value: "0",
    target: "60",
    unit: "leads",
    period: "Q1 2027",
    isPublic: true,
    sortOrder: 10,
  },
  {
    key: "published-merchants",
    label: "Comercios publicados",
    value: "0",
    target: "50",
    unit: "comercios",
    period: "2027",
    isPublic: true,
    sortOrder: 20,
  },
  {
    key: "active-merchants",
    label: "Comercios activos",
    value: "0",
    target: "30",
    unit: "comercios",
    period: "2027",
    isPublic: true,
    sortOrder: 30,
  },
  {
    key: "commerce-activation",
    label: "Operando en Rabbitty",
    value: "0",
    target: "10",
    unit: "comercios",
    period: "2027",
    isPublic: true,
    sortOrder: 40,
  },
  {
    key: "rabbiters",
    label: "Rabbiters registrados",
    value: "0",
    target: "1,000",
    unit: "usuarios",
    period: "Bucerías",
    isPublic: true,
    sortOrder: 50,
  },
  {
    key: "admin-adoption",
    label: "Comercios con Admin",
    value: "0",
    target: "100–160",
    unit: "comercios",
    period: "2027",
    isPublic: false,
    sortOrder: 60,
  },
  {
    key: "exchange-inventory",
    label: "Inventario Exchange comprometido",
    value: "0",
    target: "10",
    unit: "aliados",
    period: "Q1 2027",
    isPublic: false,
    sortOrder: 70,
  },
  {
    key: "plus-members",
    label: "Miembros Plus",
    value: "0",
    target: "100",
    unit: "miembros",
    period: "2027",
    isPublic: false,
    sortOrder: 80,
  },
];

const notes = [
  {
    body:
      "Arrancamos el roadmap vivo: /m abierto a dueños y gerentes, 626 como producción y Ka13 como sandbox. El foco de diciembre es onboarding, CRM y atribución antes de abrir Bucerías.",
    visibility: "PUBLIC",
    author: "equipo",
    updateSlug: "2026-12-01-admin-movil-abierto",
  },
  {
    body:
      "Riesgo principal: vender presencia sin activación. La meta de Bucerías se mide por comercios con primera operación, no por fichas publicadas.",
    visibility: "PRIVATE",
    author: "founder",
    updateSlug: null,
  },
  {
    body:
      "Exchange no emite REC sin contrato y respaldo. Antes de software: 3–5 aliados, inventario real y una campaña medible.",
    visibility: "PRIVATE",
    author: "founder",
    updateSlug: null,
  },
];

async function main() {
  await client.connect();
  const count = await client.query(`select count(*)::int as n from "roadmap_items"`);
  if (Number(count.rows[0]?.n ?? 0) > 0) {
    console.log("▸ roadmap_items ya tiene contenido; no se sobreescribe.");
    await client.end();
    return;
  }

  const ids = new Map();

  for (const ws of workstreams) {
    const res = await client.query(
      `insert into "roadmap_items"
        ("type","slug","title","summary","detail","status","owner","isPublic","sortOrder","tags","metadata")
       values ('workstream',$1,$2,$3,$4,'IN_PROGRESS',$5,true,$6,'[]','{}')
       returning id`,
      [ws.slug, ws.title, ws.summary, ws.detail, ws.owner, ws.sortOrder],
    );
    ids.set(ws.slug, res.rows[0].id);
  }

  for (const ms of milestones) {
    const parentId = ids.get(ms.parent);
    if (!parentId) continue;
    const res = await client.query(
      `insert into "roadmap_items"
        ("parentId","type","slug","title","summary","detail","status","priority","owner","dueDate","isPublic","sortOrder","tags","metadata")
       values ($1,'milestone',$2,$3,$4,null,$5,'P1',$6,$7,true,$8,'[]','{}')
       returning id`,
      [
        parentId,
        ms.slug,
        ms.title,
        ms.summary,
        ms.status,
        ms.owner,
        new Date(`${ms.dueDate}T12:00:00Z`).toISOString(),
        ms.sortOrder,
      ],
    );
    ids.set(ms.slug, res.rows[0].id);
  }

  let taskOrder = 0;
  for (const task of tasks) {
    const parentId = ids.get(task.parent);
    if (!parentId) continue;
    taskOrder += 10;
    await client.query(
      `insert into "roadmap_items"
        ("parentId","type","slug","title","summary","detail","status","priority","owner","dueDate","isPublic","sortOrder","tags","metadata")
       values ($1,'task',$2,$3,$4,null,$5,$6,$7,$8,$9,$10,'[]','{}')`,
      [
        parentId,
        task.slug,
        task.title,
        task.summary,
        task.status,
        task.priority,
        task.owner,
        task.dueDate ? new Date(`${task.dueDate}T12:00:00Z`).toISOString() : null,
        task.isPublic,
        taskOrder,
      ],
    );
  }

  for (const note of notes) {
    await client.query(
      `insert into "roadmap_notes" ("body","visibility","author","updateSlug")
       values ($1,$2,$3,$4)`,
      [note.body, note.visibility, note.author, note.updateSlug],
    );
  }

  for (const metric of metrics) {
    await client.query(
      `insert into "roadmap_metrics"
        ("key","label","value","target","unit","period","isPublic","sortOrder")
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        metric.key,
        metric.label,
        metric.value,
        metric.target,
        metric.unit,
        metric.period,
        metric.isPublic,
        metric.sortOrder,
      ],
    );
  }

  console.log(
    `✓ Roadmap sembrado: ${workstreams.length} frentes, ${milestones.length} hitos, ${tasks.length} tareas, ${notes.length} notas, ${metrics.length} métricas.`,
  );
  await client.end();
}

main().catch(async (error) => {
  console.error("✗ Seed falló:", error);
  try {
    await client.end();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
