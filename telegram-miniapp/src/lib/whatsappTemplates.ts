/**
 * ── Catálogo de plantillas WhatsApp (fuera de la ventana de 24 h) ────────────
 *
 * Meta solo permite texto libre dentro de las 24 h posteriores al último
 * mensaje del usuario. Fuera de esa ventana se necesita una plantilla aprobada:
 *   AUTHENTICATION → códigos de acceso (OTP/2FA)
 *   UTILITY        → transaccional de una conversación iniciada por el usuario
 *                    (pedido, reserva, saldo Bunz, soporte, membresía)
 *   MARKETING      → promoción, reactivación, referidos, novedades (requiere
 *                    opt-in previo y puede cobrarse distinto)
 *
 * El script `scripts/whatsapp-templates.ts` crea estas plantillas en Meta
 * cuando existan WHATSAPP_ACCESS_TOKEN + WHATSAPP_BUSINESS_ACCOUNT_ID.
 */

export type WhatsAppTemplateCategory = 'AUTHENTICATION' | 'UTILITY' | 'MARKETING';

export interface WhatsAppTemplateDef {
  key: string;
  name: string;
  language: string;
  category: WhatsAppTemplateCategory;
  purpose: string;
  /** Nombres de las variables del cuerpo, en orden: {{1}} = bodyParams[0]… */
  bodyParams: string[];
  /** Si la plantilla lleva botón URL con sufijo dinámico (p. ej. link de pago). */
  buttonUrl?: boolean;
  /** Componentes listos para POST /{WABA_ID}/message_templates. */
  components: Array<Record<string, unknown>>;
}

export const WHATSAPP_TEMPLATES: WhatsAppTemplateDef[] = [
  {
    key: 'otp',
    name: 'rabbitty_otp',
    language: 'es_MX',
    category: 'AUTHENTICATION',
    purpose: 'Código de acceso Rabbitty (login / 2FA). El código va en body y botón copy_code.',
    bodyParams: ['codigo'],
    components: [
      { type: 'body', add_security_recommendation: true },
      { type: 'footer', code_expiration_minutes: 10 },
      { type: 'buttons', buttons: [{ type: 'otp', otp_type: 'copy_code', text: 'Copiar código' }] },
    ],
  },
  {
    key: 'order_status',
    name: 'rabbitty_pedido_estado',
    language: 'es_MX',
    category: 'UTILITY',
    purpose: 'Aviso del estado de un pedido (POS, app o agregador).',
    bodyParams: ['nombre', 'folio', 'negocio', 'estado'],
    components: [
      {
        type: 'body',
        text: 'Hola {{1}}, tu pedido {{2}} en {{3}} está ahora: {{4}}. Abre Rabbitty para ver el detalle: https://app.rabbitty.me',
        example: { body_text: [['Juan', 'RBBTY-1042', '626 Café', 'En camino']] },
      },
      { type: 'footer', text: 'Rabbitty' },
    ],
  },
  {
    key: 'reservation_confirmed',
    name: 'rabbitty_reserva_confirmada',
    language: 'es_MX',
    category: 'UTILITY',
    purpose: 'Confirmación o recordatorio de reserva en un negocio afiliado.',
    bodyParams: ['nombre', 'negocio', 'personas', 'fecha_hora'],
    components: [
      {
        type: 'body',
        text: 'Hola {{1}}, tu reserva en {{2}} para {{3}} el {{4}} quedó confirmada. Te esperamos. — Rabbitty',
        example: { body_text: [['Juan', '626 Café', '2 personas', 'sábado 27 de diciembre a las 20:00']] },
      },
      { type: 'footer', text: 'Rabbitty' },
    ],
  },
  {
    key: 'bunz_credited',
    name: 'rabbitty_bunz_acreditados',
    language: 'es_MX',
    category: 'UTILITY',
    purpose: 'Aviso de Bunz acreditados o canjeados (recibo corto).',
    bodyParams: ['nombre', 'monto_bunz', 'negocio', 'saldo_bunz'],
    components: [
      {
        type: 'body',
        text: 'Hola {{1}}, recibiste {{2}} Bunz en {{3}}. Tu saldo disponible es {{4}} Bunz. Abre Rabbitty para usarlos: https://app.rabbitty.me',
        example: { body_text: [['Juan', '25', '626 Café', '125']] },
      },
      { type: 'footer', text: 'Rabbitty' },
    ],
  },
  {
    key: 'business_status',
    name: 'rabbitty_negocio_estado',
    language: 'es_MX',
    category: 'UTILITY',
    purpose: 'Estado de la solicitud de alta o verificación de un negocio.',
    bodyParams: ['nombre', 'negocio', 'estado', 'url_siguiente'],
    components: [
      {
        type: 'body',
        text: 'Hola {{1}}, tu solicitud de {{2}} en Rabbitty fue {{3}}. Continúa aquí: {{4}}. Gracias por confiar en Rabbitty.',
        example: { body_text: [['Juan', '626 Café', 'aprobada', 'https://app.rabbitty.me/business']] },
      },
      { type: 'footer', text: 'Rabbitty' },
    ],
  },
  {
    key: 'support_update',
    name: 'rabbitty_soporte_actualizado',
    language: 'es_MX',
    category: 'UTILITY',
    purpose: 'Actualización de un caso de soporte abierto por el usuario.',
    bodyParams: ['nombre', 'resumen'],
    components: [
      {
        type: 'body',
        text: 'Hola {{1}}, tu caso en Rabbitty tiene una actualización: {{2}}. Puedes responder en https://rabbitty.me/support',
        example: { body_text: [['Juan', 'Ya revisamos tu aclaración de Bunz y quedó resuelta']] },
      },
      { type: 'footer', text: 'Rabbitty' },
    ],
  },
  {
    key: 'membership_expiry',
    name: 'rabbitty_membresia_por_vencer',
    language: 'es_MX',
    category: 'UTILITY',
    purpose: 'Recordatorio de vencimiento de membresía del negocio.',
    bodyParams: ['nombre', 'membresia', 'negocio', 'fecha'],
    components: [
      {
        type: 'body',
        text: 'Hola {{1}}, tu membresía {{2}} en {{3}} vence el {{4}}. Renueva o revisa tu pase desde Rabbitty: https://app.rabbitty.me',
        example: { body_text: [['Juan', 'Plan Café Mensual', '626 Café', '31 de diciembre de 2026']] },
      },
      { type: 'footer', text: 'Rabbitty' },
    ],
  },
  {
    key: 'offer_nearby',
    name: 'rabbitty_oferta_cerca',
    language: 'es_MX',
    category: 'MARKETING',
    purpose: 'Oferta/recompensa de un negocio afiliado (requiere opt-in).',
    bodyParams: ['nombre', 'negocio', 'oferta', 'vigencia'],
    components: [
      {
        type: 'body',
        text: 'Hola {{1}}, {{2}} tiene una oferta para ti: {{3}}. Válida {{4}}. Mírala en Rabbitty: https://app.rabbitty.me',
        example: { body_text: [['Juan', '626 Café', '2x1 en flat white', 'hoy de 16:00 a 18:00']] },
      },
      { type: 'footer', text: 'Rabbitty' },
    ],
  },
  {
    key: 'winback',
    name: 'rabbitty_reactivacion',
    language: 'es_MX',
    category: 'MARKETING',
    purpose: 'Reactivación de Rabbitter inactivo (requiere opt-in).',
    bodyParams: ['nombre', 'saldo_bunz'],
    components: [
      {
        type: 'body',
        text: 'Hola {{1}}, te extrañamos en Rabbitty. Tienes {{2}} Bunz esperando y novedades cerca de ti. Abre la app: https://app.rabbitty.me',
        example: { body_text: [['Juan', '40']] },
      },
      { type: 'footer', text: 'Rabbitty' },
    ],
  },
  {
    key: 'referral_invite',
    name: 'rabbitty_invita_amigos',
    language: 'es_MX',
    category: 'MARKETING',
    purpose: 'Invitación a referidos con enlace personal (requiere opt-in).',
    bodyParams: ['nombre', 'enlace'],
    components: [
      {
        type: 'body',
        text: 'Hola {{1}}, comparte Rabbitty con tus amigos y gana Bunz extra. Tu enlace: {{2}}. Abre https://app.rabbitty.me para ver tus referidos.',
        example: { body_text: [['Juan', 'https://rabbitty.me/download?ref=juan']] },
      },
      { type: 'footer', text: 'Rabbitty' },
    ],
  },
  {
    key: 'product_news',
    name: 'rabbitty_novedades',
    language: 'es_MX',
    category: 'MARKETING',
    purpose: 'Novedades y actualizaciones del producto (requiere opt-in).',
    bodyParams: ['nombre', 'resumen'],
    components: [
      {
        type: 'body',
        text: 'Hola {{1}}, novedades de Rabbitty: {{2}}. Conoce más en https://rabbitty.me/updates',
        example: { body_text: [['Juan', 'Nuevas recompensas y negocios cerca de ti']] },
      },
      { type: 'footer', text: 'Rabbitty' },
    ],
  },
  {
    key: 'lead_business',
    name: 'rabbitty_lead_negocios',
    language: 'es_MX',
    category: 'MARKETING',
    purpose: 'Seguimiento a lead de negocio que pidió información por WhatsApp (opt-in).',
    bodyParams: ['nombre', 'negocio'],
    components: [
      {
        type: 'body',
        text: 'Hola {{1}}, soy Bunzy de Rabbitty. Para afiliar {{2}} te acompaño por aquí. Completa tu alta en https://rabbitty.me/negocios y te ayudo con el siguiente paso.',
        example: { body_text: [['Juan', 'tu negocio']] },
      },
      { type: 'footer', text: 'Rabbitty' },
    ],
  },
  {
    key: 'lead_consumer',
    name: 'rabbitty_lead_consumidor',
    language: 'es_MX',
    category: 'MARKETING',
    purpose: 'Seguimiento a lead consumidor que preguntó por Rabbitty por WhatsApp (opt-in).',
    bodyParams: ['nombre'],
    components: [
      {
        type: 'body',
        text: 'Hola {{1}}, gracias por escribir a Bunzy. Descarga Rabbitty y empieza a ganar Bunz con tus consumos: https://rabbitty.me/download',
        example: { body_text: [['Juan']] },
      },
      { type: 'footer', text: 'Rabbitty' },
    ],
  },
];

export function getWhatsAppTemplate(key: string): WhatsAppTemplateDef | undefined {
  const normalized = key.trim();
  return WHATSAPP_TEMPLATES.find((t) => t.key === normalized || t.name === normalized);
}
