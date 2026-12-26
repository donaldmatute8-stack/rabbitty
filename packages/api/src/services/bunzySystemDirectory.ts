/**
 * ── Directorio del sistema para Bunzy (Admin) ───────────────────────────────
 *
 * Fuente canónica y compacta de módulos, rutas, guías y documentación que Bunzy
 * Co-Pilot inyecta en su system prompt para responder "dónde está / cómo hago"
 * con enlaces reales dentro del Admin, sin cargar el contenido completo de las
 * 37 guías en cada request.
 *
 * Sincronización verificada por `scripts/guides-check.mjs`:
 *  - Los IDs de `ADMIN_GUIDE_INDEX` deben coincidir con las guías de
 *    `apps/admin/src/app/(dashboard)/academy/page.tsx`.
 *  - Cada `path` debe existir como ruta real del admin (o ruta conocida).
 */

export type BunzyDirectoryGroup = {
  id: string;
  title: string;
  items: { label: string; path: string; description: string }[];
};

export const ADMIN_SYSTEM_DIRECTORY: BunzyDirectoryGroup[] = [
  {
    id: "operation",
    title: "Operación En Vivo",
    items: [
      { label: "Dashboard", path: "/", description: "Resumen operativo: ventas de hoy, órdenes activas, mesas, Bunz y readiness." },
      { label: "POS", path: "/pos", description: "Punto de venta: mesas, órdenes, cobro, turnos de caja y escaneo de Rabbitter." },
      { label: "Kiosko de autoservicio", path: "/kiosk", description: "Pantalla táctil para que el cliente ordene y pague." },
      { label: "Comandero", path: "/comandero", description: "Toma de pedidos desde celular/tablet con QR de checado + PIN." },
      { label: "Cocina / KDS", path: "/kitchen", description: "Pantalla de comandas de cocina/barra con tiempos y alergias." },
      { label: "Turnos y Reloj", path: "/staff/shifts", description: "Horarios y asistencia del personal." },
      { label: "Mapa de Mesas", path: "/table-layout", description: "Distribución del salón y mesas." },
      { label: "Reservaciones", path: "/reservations", description: "Citas y reservas de clientes." },
      { label: "Reputación de Servicio", path: "/ratings", description: "Ratings y evaluación del servicio." },
      { label: "Terminales POS", path: "/settings/terminals", description: "Dispositivos autorizados, tipo (Caja/Comandero/KDS), gaveta y estación." },
      { label: "Reloj checador", path: "/settings/checkin", description: "QR rotatorio para checar entrada/salida del equipo." },
      { label: "Modo Sandbox", path: "/sandbox", description: "Entorno de entrenamiento con datos de prueba." },
      { label: "Recorrido Virtual", path: "/demo", description: "Tour guiado del panel." },
      { label: "Estrategia Bunzy", path: "/strategy", description: "Recomendaciones y estrategia comercial con IA." },
    ],
  },
  {
    id: "money",
    title: "Dinero & Contabilidad",
    items: [
      { label: "Resumen de dinero", path: "/money", description: "Vista consolidada de caja, ingresos y egresos." },
      { label: "Turnos de Caja", path: "/cash-shifts", description: "Apertura, retiros, cortes X/Z y arqueos." },
      { label: "Reportes & Ingresos", path: "/reports", description: "Ventas, ticket promedio, IVA y exportación CSV." },
      { label: "Cuadre & Auditoría", path: "/reports/audit", description: "Auditoría de cortes, diferencias y PDF." },
      { label: "Reembolsos & Ajustes", path: "/refunds", description: "Devoluciones y cancelaciones." },
      { label: "Gastos Operativos", path: "/expenses", description: "Registro de gastos y P&L." },
      { label: "Conciliaciones", path: "/conciliaciones", description: "Conciliaciones de Bunz y diferencias entre lo cobrado y lo acreditado." },
      { label: "Rieles de cobro", path: "/payments", description: "Métodos y estado de los rieles de pago (tarjeta, Rabbitty Pay, etc.)." },
      { label: "Facturación CFDI", path: "/settings/billing", description: "Conexión de tu PAC propio y facturación." },
      { label: "Facturas", path: "/invoices", description: "Comprobantes y solicitudes de facturación." },
    ],
  },
  {
    id: "menu_stock",
    title: "Carta & Productos",
    items: [
      { label: "Platillos & Menú", path: "/menu", description: "Categorías, platillos, precios, fotos y modificadores." },
      { label: "Tienda & Envíos", path: "/store", description: "Catálogo de tienda y pedidos con envío." },
      { label: "Recetas & Costos", path: "/recipes", description: "Recetas, ingredientes y costeo." },
      { label: "Inventario & Stock", path: "/inventory", description: "Insumos, existencias y movimientos." },
      { label: "Órdenes de compra", path: "/purchases", description: "Compras a proveedores." },
      { label: "Proveedores", path: "/suppliers", description: "Directorio y condiciones de proveedores." },
      { label: "Precios Dinámicos", path: "/pricing", description: "Reglas de precio por hora, día o demanda." },
      { label: "Menú Digital TV", path: "/menu-boards", description: "Pantallas del menú en tiempo real." },
    ],
  },
  {
    id: "growth",
    title: "Lealtad & Membresías",
    items: [
      { label: "Cashback Bunz", path: "/loyalty", description: "Porcentaje de recompensa y lealtad." },
      { label: "Membresías & Planes", path: "/memberships", description: "Planes, versiones, beneficios y canjes." },
      { label: "Expansión a nichos", path: "/niches", description: "Configuración por giro del negocio." },
      { label: "Eventos & Catering", path: "/catering", description: "Menús y contratos de eventos." },
      { label: "Guías & Academy", path: "/academy", description: "Centro de aprendizaje con guías buscables y deep links /academy?guide=<id>." },
      { label: "Manual Operativo & Caja", path: "/operations-manual", description: "Guía visual imprimible de caja, POS, kiosko, comandero, KDS y Bunz." },
      { label: "Ayuda & Soporte", path: "/?chat=support", description: "Hilo de soporte 1:1 del negocio dentro del admin." },
    ],
  },
  {
    id: "settings",
    title: "Configuración",
    items: [
      { label: "Mi restaurante & POS", path: "/restaurants", description: "Sucursales y configuración del negocio." },
      { label: "Mi negocio (perfil · POS · Bunz)", path: "/perfil-negocio", description: "Perfil público, sucursal, operación POS, Bunz y equipo." },
      { label: "Pasarela & Stripe Connect", path: "/settings?tab=payments", description: "Conexión de cuenta bancaria para cobros con tarjeta y pagos en mesa." },
      { label: "Personal & Roles", path: "/staff", description: "Alta de empleados, PIN, roles y permisos." },
      { label: "Impresoras & estaciones", path: "/printers", description: "Impresoras, tickets y estaciones." },
      { label: "Impresoras & Hardware", path: "/hardware", description: "Hardware compatible y guías de conexión." },
      { label: "Sincronización POS", path: "/restaurant-sync", description: "Integraciones y sincronización." },
      { label: "Ajustes & Seguridad", path: "/settings", description: "Configuración general, 2FA, biometría y seguridad." },
      { label: "Facturación", path: "/settings/billing", description: "Facturación CFDI con PAC." },
      { label: "Recuperación de capacidad", path: "/settings/recovery", description: "Propuestas de recuperación de capacidad Bunz." },
    ],
  },
  {
    id: "marketing",
    title: "Marketing Studio",
    items: [
      { label: "Overview de Marketing", path: "/marketing", description: "Hub de crecimiento." },
      { label: "Campañas & Promociones", path: "/marketing/campaigns", description: "Campañas con presupuesto y topes de Bunz." },
      { label: "Red de Referidos & Hops", path: "/marketing/referrals", description: "Programa de referidos." },
      { label: "Rabbitty Mood & Telemetría", path: "/marketing/mood", description: "Estados de ánimo y campañas por mood." },
      { label: "Atmósfera & PoA", path: "/marketing/atmosphere", description: "Proof of Atmosphere." },
      { label: "Audiencias & Rabbitters", path: "/marketing/audiences", description: "CRM y segmentos de clientes." },
      { label: "Cumpleaños Automáticos", path: "/marketing/automations/birthdays", description: "Automatización de cumpleaños." },
      { label: "Reglas de Comportamiento", path: "/marketing/behavior", description: "Reglas de automatización." },
      { label: "Códigos QR & Mesas", path: "/marketing/qr", description: "QR de mesas y presencia digital." },
      { label: "Rabbit Chair", path: "/marketing/rabbit-chair", description: "Activación secreta de la silla." },
    ],
  },
  {
    id: "god",
    title: "God Mode (solo God Admin con 2FA)",
    items: [
      { label: "Centro de Mando God", path: "/god", description: "Hub de plataforma." },
      { label: "Ruta & Historial", path: "/god/ruta", description: "Historial y ruta de plataforma." },
      { label: "Validación económica", path: "/god/validacion", description: "Validación económica." },
      { label: "Tenants & Vista Prueba", path: "/god/tenants", description: "Negocios y vista de prueba." },
      { label: "Comisión de plataforma", path: "/god/comisiones", description: "Comisiones." },
      { label: "Soporte", path: "/god/soporte", description: "Bandeja de soporte." },
      { label: "Conciliaciones", path: "/god/conciliaciones", description: "Conciliaciones de plataforma." },
      { label: "Centro económico", path: "/god/economia", description: "Tesorería y economía." },
      { label: "Métricas Investor", path: "/god/ecosistema", description: "Métricas del ecosistema." },
      { label: "Pagos & Seguridad & Crecimiento", path: "/god/insights", description: "Insights." },
      { label: "Estado de Escalado", path: "/god/escalado", description: "Escalado." },
      { label: "Gamificación Global", path: "/god/gamificacion", description: "Gamificación." },
      { label: "Ciclo de vida & avisos", path: "/god/lifecycle", description: "Lifecycle." },
      { label: "Rabbit Chair", path: "/god/rabbit-chair", description: "Rabbit Chair global." },
      { label: "Bunzy Connect", path: "/god/bunzy-connect", description: "Mensajería Bunzy." },
    ],
  },
];

export type AdminGuideRef = {
  id: string;
  label: string;
  desc: string;
  role: "all" | "admin" | "pos" | "marketing" | "phygital";
  path: string;
};

export const ADMIN_GUIDE_INDEX: AdminGuideRef[] = [
  { id: "memberships-wishlist", label: "Membresías, lista de deseos y avisos", desc: "Crea planes que se venden solos, regalos entre clientes y avisos que sí convierten", role: "all", path: "/academy?guide=memberships-wishlist" },
  { id: "comandero", label: "Comandero digital y reloj checador", desc: "Toma pedidos desde el celular o tablet, sin comprar hardware nuevo", role: "pos", path: "/academy?guide=comandero" },
  { id: "poa", label: "Proof of Atmosphere (PoA)", desc: "Mide el retorno empírico de tus intervenciones acústicas y ambientales", role: "phygital", path: "/academy?guide=poa" },
  { id: "vibe-passport", label: "Rabbitty Vibe Passport", desc: "Rutas urbanas colaborativas para atraer nuevos clientes sin gasto en pauta", role: "phygital", path: "/academy?guide=vibe-passport" },
  { id: "sonic-room", label: "The Collective Sonic Room", desc: "Identidad sonora respetuosa con derechos de autor y preferencias colectivas", role: "phygital", path: "/academy?guide=sonic-room" },
  { id: "vibe-graph", label: "Rabbitty Vibe Graph", desc: "Inteligencia de red descentralizada y colaboraciones entre afiliados", role: "phygital", path: "/academy?guide=vibe-graph" },
  { id: "catering", label: "Eventos & Catering", desc: "Gestión de eventos, menús personalizados y contratos de catering", role: "admin", path: "/academy?guide=catering" },
  { id: "dynamic-pricing", label: "Precios Dinámicos", desc: "Configura reglas de precios inteligentes por hora, día y demanda", role: "admin", path: "/academy?guide=dynamic-pricing" },
  { id: "menu-boards", label: "Menú Digital TV", desc: "Configura pantallas digitales con el menú actualizado en tiempo real", role: "admin", path: "/academy?guide=menu-boards" },
  { id: "multi-store", label: "Dashboard Multi-Sucursal", desc: "Gestiona todas tus sucursales desde un solo panel", role: "admin", path: "/academy?guide=multi-store" },
  { id: "rabbit-chair", label: "Rabbit Chair · La Silla", desc: "La experiencia de bar oscuro: cupo secreto, aporte libre y diez minutos", role: "admin", path: "/academy?guide=rabbit-chair" },
  { id: "empleados-roles", label: "Empleados, roles y terminales", desc: "Cómo dar de alta a tu equipo, qué puede hacer cada rol y cómo se abre la caja", role: "admin", path: "/academy?guide=empleados-roles" },
  { id: "terminales-cajas", label: "Terminales, cajas y asignaciones", desc: "Vincular el iPad o la Mac, asignar gaveta y estación, y revocar sin perder historial", role: "pos", path: "/academy?guide=terminales-cajas" },
  { id: "accesos-admin", label: "Accesos del panel (sin contraseñas)", desc: "Quién entra, cómo se entra y cómo se retira un acceso sin romper la operación", role: "admin", path: "/academy?guide=accesos-admin" },
  { id: "pos-basics", label: "POS Básico", desc: "Guía rápida del punto de venta: mesas, órdenes y cobro", role: "pos", path: "/academy?guide=pos-basics" },
  { id: "inventory", label: "Inventario y Recetas", desc: "Gestiona ingredientes, recetas y calcula costos reales", role: "admin", path: "/academy?guide=inventory" },
  { id: "suppliers", label: "Proveedores y Compras", desc: "Gestiona proveedores y crea órdenes de compra", role: "admin", path: "/academy?guide=suppliers" },
  { id: "expenses", label: "Gastos y P&L", desc: "Registra gastos y visualiza el estado de resultados", role: "admin", path: "/academy?guide=expenses" },
  { id: "staff-shifts", label: "Control de Turnos", desc: "Registra entrada/salida del personal", role: "pos", path: "/academy?guide=staff-shifts" },
  { id: "qr-payments", label: "Pagos QR", desc: "Configura el pago en mesa, split de cuenta y propinas digitales", role: "pos", path: "/academy?guide=qr-payments" },
  { id: "loyalty", label: "Programa de Lealtad", desc: "Configura el sistema de recompensas y niveles para tus clientes", role: "marketing", path: "/academy?guide=loyalty" },
  { id: "capacity-recovery", label: "Capacidad y recuperación", desc: "Cómo se calcula tu capacidad, qué es la capacidad adelantada y cómo aceptar o rechazar una propuesta", role: "admin", path: "/academy?guide=capacity-recovery" },
  { id: "memberships", label: "Rabbitty Memberships", desc: "Crea, publica y vende membresías con beneficios recurrentes; canjea con el QR dorado", role: "marketing", path: "/academy?guide=memberships" },
  { id: "campaigns", label: "Campañas de Marketing", desc: "Crea y envía campañas segmentadas a tus clientes", role: "marketing", path: "/academy?guide=campaigns" },
  { id: "birthdays", label: "Cumpleaños", desc: "Automatiza recompensas de cumpleaños para tus clientes", role: "marketing", path: "/academy?guide=birthdays" },
  { id: "referrals", label: "Programa de Referidos", desc: "Gestiona el programa de referidos y analiza su rendimiento", role: "marketing", path: "/academy?guide=referrals" },
  { id: "cash-cut", label: "Corte de Caja (Cierre de Turno)", desc: "Apertura, retiros de gastos operativos (agua/insumos), cuadre de terminal bancaria y Ticket Z", role: "pos", path: "/academy?guide=cash-cut" },
  { id: "financial-reports", label: "Reportes de Ventas, Métodos y CSV", desc: "Análisis de tendencias de ventas, ticket promedio, IVA desglosado y exportación contable", role: "admin", path: "/academy?guide=financial-reports" },
  { id: "kiosk-guide", label: "Kiosko Autoservicio en iPad / Stand", desc: "Configuración de pantalla táctil autónoma para que los comensales ordenen y paguen sin filas", role: "pos", path: "/academy?guide=kiosk-guide" },
  { id: "kds-kitchen", label: "KDS (Pantalla Digital de Cocina / Bar)", desc: "Flujo de comandas en tiempo real con alertas térmicas por tiempo de espera", role: "pos", path: "/academy?guide=kds-kitchen" },
  { id: "pagos-con-bunz", label: "Pagos con Bunz", desc: "Configura disponibilidad, límites y catálogo de productos para que tus clientes paguen con Bunz sin QR", role: "pos", path: "/academy?guide=pagos-con-bunz" },
  { id: "customers", label: "Gestión de Clientes", desc: "Administra tus clientes, su segmentación e historial", role: "marketing", path: "/academy?guide=customers" },
  { id: "mapa-admin", label: "Mapa del Admin y Portal de Negocio", desc: "Dónde está cada cosa: Admin completo, portal /business en el celular, Command Menu (⌘K) y Bunzy", role: "all", path: "/academy?guide=mapa-admin" },
  { id: "primeros-pasos", label: "Primeros pasos de un negocio", desc: "De cero a la primera venta y el primer corte de caja en 8 pasos, con enlaces directos", role: "admin", path: "/academy?guide=primeros-pasos" },
  { id: "cobros-rabbitty-pay", label: "Cobros, Rabbitty Pay y Stripe Connect", desc: "Conecta tu cuenta bancaria, cobra con tarjeta o QR en mesa y entiende tus depósitos", role: "pos", path: "/academy?guide=cobros-rabbitty-pay" },
  { id: "facturacion-cfdi", label: "Facturación CFDI con tu PAC", desc: "Conecta tu propio PAC, timbra desde el POS y entiende qué cubre (y qué no) Rabbitty", role: "admin", path: "/academy?guide=facturacion-cfdi" },
  { id: "conciliaciones-bunz", label: "Conciliaciones y libro Bunz", desc: "Revisa Bunz otorgados y canjeados, corrige diferencias y entiende tu libro contable", role: "admin", path: "/academy?guide=conciliaciones-bunz" },
  { id: "bunzy-copilot", label: "Bunzy Co-Pilot y ayuda", desc: "Pregúntale a Bunzy con datos vivos, recibe enlaces a módulos, guías y docs, y llega a soporte", role: "all", path: "/academy?guide=bunzy-copilot" },
];

export const BUNZY_DOCS_LINKS = [
  { label: "Academy (guías del panel)", url: "/academy" },
  { label: "Manual Operativo & Caja", url: "/operations-manual" },
  { label: "Directorio del portal /business", url: "/academy?guide=mapa-admin" },
  { label: "Docs de la app (clientes)", url: "https://app.rabbitty.me/support/docs" },
  { label: "Preguntas frecuentes", url: "https://app.rabbitty.me/support/faq" },
  { label: "Portal de Negocio (/business)", url: "https://app.rabbitty.me/business" },
  { label: "Material impreso / QR", url: "https://www.rabbitty.me/impresos" },
];

/**
 * Texto compacto listo para el system prompt de Bunzy. Incluye módulos, rutas,
 * guías con deep link y documentación. No incluye el contenido completo de las
 * guías (se consultan al abrirlas) para no inflar el prompt.
 */
export const BUNZY_SYSTEM_DIRECTORY = [
  "ÍNDICE MAESTRO DEL SISTEMA RABBITTY (USÚSALO PARA DAR ENLACES EXACTOS):",
  "Reglas de enlaces: cuando te pregunten DÓNDE está algo o CÓMO se hace, responde primero con la ruta exacta (ej. /staff, /academy?guide=empleados-roles, /?chat=support) y luego los pasos; si citas documentación usa la URL completa. No inventes rutas que no estén en este índice.",
  "El Admin completo es para operación/configuración avanzada; el dueño también tiene el Portal de Negocio móvil /business (https://app.rabbitty.me/business) para lo sencillo, y el botón 'Panel avanzado (Admin)' para entrar aquí.",
  "Atajos: Command Menu con ⌘K / Ctrl+K para buscar módulos, guías y acciones; botón Bunzy en la barra superior (drawer con Co-Pilot, Bunzy oficial, Clientes, Soporte y Avisos).",
  "",
  "MÓDULOS DEL ADMIN (ruta → para qué sirve):",
  ...ADMIN_SYSTEM_DIRECTORY.flatMap((group) => [
    `· ${group.title}:`,
    ...group.items.map((item) => `  - ${item.label} (${item.path}): ${item.description}`),
  ]),
  "",
  "GUÍAS DEL ADMIN (cada una se abre en /academy?guide=<id>; también existen /academy con búsqueda y filtros, y /operations-manual imprimible):",
  ...ADMIN_GUIDE_INDEX.map((g) => `· [${g.role}] ${g.label} → ${g.path} — ${g.desc}`),
  "",
  "DOCUMENTACIÓN Y AYUDA:",
  ...BUNZY_DOCS_LINKS.map((d) => `· ${d.label}: ${d.url}`),
  "",
  "SOPORTE: el negocio tiene hilo 1:1 en /?chat=support (pestaña Soporte del drawer). Si el problema requiere revisión humana (cobros, accesos, inventario, un error repetido), indícale abrir Soporte con negocio, sucursal, pantalla y mensaje de error. No ofrezcas Telegram/WhatsApp/grupos externos.",
].join("\n");
