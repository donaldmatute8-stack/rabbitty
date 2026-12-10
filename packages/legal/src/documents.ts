/**
 * ── Documentos legales publicados (fuente ÚNICA) ────────────────────────────
 *
 * Vive en `@rabbitty/legal` para que la app del cliente, el admin y la landing
 * rendericen **exactamente el mismo texto**. Antes la landing tenía su propia
 * política de privacidad con otra fecha.
 *
 * Reglas:
 * - Cada documento lleva `version` (AAAA-MM-DD) y `updated`.
 * - Si cambia cualquier texto, sube `LEGAL_VERSION` y actualiza
 *   `LEGAL_CONTENT_HASH` (una prueba en CI falla si no coincide).
 * - Estos textos están alineados con lo que el sistema HACE.
 *
 * `[REVISAR-ABOGADO]` Requieren revisión de abogado y, cuando aplique, registro
 * ante PROFECO antes de considerarse definitivos. Hay tres dictámenes
 * pendientes: clasificación regulatoria de Bunz (art. 22 LFITF), delimitación
 * de fondos/liquidaciones y roles de datos (responsable vs encargado).
 */

export type LegalSection = { heading: string; body: string[] };
export type LegalDoc = {
  slug: string;
  title: string;
  audience: string;
  version: string;
  updated: string;
  summary: string;
  sections: LegalSection[];
  /**
   * `false` = documento listo pero NO publicado: existe para cuando el producto
   * lo justifique (p. ej. comodato de equipos antes de tener hardware).
   */
  published?: boolean;
};

export const LEGAL_VERSION = "2026-12-10.1";

/**
 * Huella del TEXTO de los documentos.
 *
 * Existe para que no se pueda cambiar un documento y olvidar subir la versión:
 * una prueba compara esta huella con el contenido real y falla si no coincide.
 * Si editas cualquier texto: sube `LEGAL_VERSION`, actualiza esta huella y
 * commitea las dos cosas juntas.
 */
export const LEGAL_CONTENT_HASH = "527671c31d91d71e";

/** Identificación del responsable legal (fuente: expediente corporativo). */
const ENTIDAD =
  "MXHUB ECOSISTEMA BLOCKCHAIN, S.A. DE C.V. (en adelante «Rabbitty»), RFC MEB2402087Z3";
const DOMICILIO = "Lázaro Cárdenas 74, Col. Dorada, C.P. 63732, Bucerías, Nayarit, México";
const CONTACTO = "hola@rabbitty.me";
const PRIVACIDAD = "privacidad@rabbitty.me";

export const LEGAL_DOCS: LegalDoc[] = [
  {
    slug: "terminos",
    title: "Términos y Condiciones de la Plataforma",
    audience: "Afiliados (negocios)",
    version: LEGAL_VERSION,
    updated: "19 de noviembre de 2026 (rev. 1)",
    summary:
      "Reglas del servicio para el comercio: quién presta el servicio, qué hace Rabbitty y qué no, qué se espera de ti, cómo se suspende y cómo se limita la responsabilidad.",
    sections: [
      {
        heading: "1. Partes, entidad y documentos que rigen",
        body: [
          `Quien presta el servicio es ${ENTIDAD}, con domicilio en ${DOMICILIO}. Contacto contractual: ${CONTACTO}.`,
          "Al aceptar estos Términos celebras un contrato de prestación de servicios tecnológicos con Rabbitty, por tiempo indefinido y sin exclusividad. No hay relación laboral, sociedad ni representación entre las partes.",
          "Documentos que rigen la relación, en este orden: (1) estos Términos; (2) el Anexo de Pagos; (3) el Anexo de Contracargos y Reembolsos; (4) el Acuerdo de Tratamiento de Datos (DPA) cuando Rabbitty trate datos por tu cuenta; (5) el Reglamento de la Economía Bunz; (6) el Contrato de Comodato y su acta, si hay equipos. En caso de conflicto prevalece el documento específico sobre el general, y los Términos sobre cualquier comunicación comercial.",
          "La aceptación es electrónica y queda registrada con fecha, usuario, correo, versión e identificadores técnicos de la conexión. Puedes pedir copia escribiendo a " + CONTACTO + ".",
          "Rabbitty puede actualizar los documentos con 30 días naturales de aviso por correo al contacto registrado y aviso en el panel, indicando la fecha efectiva. La aceptación de una versión nueva es requisito para seguir operando.",
        ],
      },
      {
        heading: "2. Qué es y qué no es Rabbitty",
        body: [
          "Rabbitty presta servicios de punto de venta, comandas, cocina, lealtad, membresías y herramientas de cobro. El Afiliado es el comercio que se da de alta y opera el sistema.",
          "Rabbitty no es institución financiera, no capta recursos del público y no es adquiriente de tarjetas. Los cobros con tarjeta se procesan con proveedores autorizados bajo sus propias reglas; su disponibilidad y sus tiempos de abono dependen de esos proveedores.",
          "Rabbitty no emite el CFDI del cobro presencial: la facturación del consumo es responsabilidad del Afiliado con su PAC. La comisión de plataforma se factura por separado conforme al Anexo de Pagos.",
          "Los Bunz son un programa de lealtad, no dinero, y se rigen por el Reglamento de la Economía Bunz.",
          "El Afiliado es el único responsable del producto o servicio que vende, de sus precios, de su higiene, de sus permisos y de sus obligaciones laborales y fiscales.",
        ],
      },
      {
        heading: "3. Cuenta, accesos y responsabilidad",
        body: [
          "El Afiliado responde por la veracidad de sus datos, por el uso de sus usuarios y terminales, y por custodiar sus credenciales y PIN. Cada persona debe tener su propio usuario: las credenciales compartidas son responsabilidad del Afiliado.",
          "Las operaciones registradas con una credencial o dispositivo del Afiliado se presumen realizadas por personal autorizado. Es una presunción que admite prueba en contrario: la bitácora, los controles de acceso y el análisis del sistema pueden desvirtuarla.",
          "Si el Afiliado detecta un acceso no autorizado debe reportarlo a " + CONTACTO + ". Rabbitty revisa la bitácora y las sesiones involucradas y responde por escrito con su determinación. El reporte oportuno es requisito para reclamar por operaciones no reconocidas.",
          "El Afiliado mantiene la titularidad de su información operativa (menú, precios, ventas). Rabbitty la usa para prestar el servicio y para analítica agregada, conforme al Aviso de Privacidad.",
        ],
      },
      {
        heading: "4. Uso aceptable",
        body: [
          "No se permite registrar productos o precios falsos, simular ventas, inflar recompensas, alterar totales para evadir comisiones, emitir Bunz sin operación real, revender el servicio ni usar datos de comensales para fines distintos.",
          "El incumplimiento faculta a suspender el servicio y a retener liquidaciones conforme al punto 9, con la evidencia correspondiente.",
        ],
      },
      {
        heading: "5. Comisiones y pagos",
        body: [
          "Las comisiones vigentes son las que muestra el panel y las del Anexo de Pagos aceptado al alta.",
          "Rabbitty puede modificar comisiones con 30 días naturales de aviso por correo y en el panel, indicando la fecha efectiva. Si no estás de acuerdo, puedes dar de baja sin penalidad antes de esa fecha.",
          "Las operaciones realizadas antes de la fecha efectiva conservan la tarifa con la que fueron calculadas.",
        ],
      },
      {
        heading: "6. Disponibilidad y soporte",
        body: [
          "Rabbitty procura disponibilidad continua pero no garantiza un porcentaje mientras dependa de terceros (hosting, base de datos, proveedores de pago y la red del local).",
          "El objetivo de disponibilidad, el horario de soporte y los canales de atención se acuerdan en la propuesta comercial de cada Afiliado. Las interrupciones por mantenimiento programado, fuerza mayor, red del local o terceros no cuentan como incumplimiento.",
          "El cobro con tarjeta requiere conexión. En contingencia se puede cobrar en efectivo y reconciliar después.",
        ],
      },
      {
        heading: "7. Datos y tarjetas",
        body: [
          "El tratamiento de datos personales se rige por el Aviso de Privacidad y, cuando Rabbitty trate datos por cuenta del Afiliado, por el DPA.",
          "Rabbitty nunca recibe ni almacena el número completo de tarjeta, el CVV ni la banda. El cobro presencial ocurre en terminales certificadas que cifran la información. Solo se guardan metadatos (últimos cuatro dígitos, marca, referencia y folio).",
        ],
      },
      {
        heading: "8. Equipos",
        body: [
          "Si Rabbitty entrega equipos, aplica el Contrato de Comodato junto con su acta de entrega-recepción firmada.",
          "El Afiliado responde por el equipo desde su recepción hasta su devolución, salvo desgaste normal. La pérdida, robo o daño por líquidos o mal uso se cobra conforme al acta.",
        ],
      },
      {
        heading: "9. Suspensión, retención y limitación de responsabilidad",
        body: [
          "Rabbitty puede suspender el servicio o retener liquidaciones por: contracargos o disputas en proceso, comisiones devengadas impagas, uso fraudulento comprobado o incumplimiento grave de estos documentos.",
          "Procedimiento: se notifica al Afiliado por correo y en el panel con la causa y la evidencia disponible; se da un plazo razonable para subsanar cuando el incumplimiento sea subsanable; la retención se limita al monto estimado del adeudo o la disputa y se libera el remanente al resolverse. El Afiliado puede pedir revisión por escrito y recibir respuesta motivada.",
          "La responsabilidad total de Rabbitty se limita al monto de comisiones efectivamente cobradas al Afiliado en los tres meses anteriores al hecho que la origine.",
          "No responde por lucro cesante, pérdida de clientela ni daños indirectos. Esta limitación no aplica a dolo o negligencia grave, confidencialidad, tratamiento de datos personales, fondos de terceros ni derechos irrenunciables del consumidor.",
        ],
      },
      {
        heading: "10. Terminación",
        body: [
          "Cualquiera de las partes puede terminar el contrato con 30 días naturales de aviso por escrito. Rabbitty puede terminar de inmediato por uso fraudulento o incumplimiento grave, notificando la causa.",
          "Al terminar: se liquidan las comisiones y saldos pendientes conforme al Anexo de Pagos, se desactivan los accesos, se devuelven los equipos en el plazo del comodato y se conservan los datos con los plazos del Aviso de Privacidad.",
          "Las obligaciones de confidencialidad, datos personales y pago de adeudos sobreviven a la terminación.",
        ],
      },
      {
        heading: "11. Ley aplicable y controversias",
        body: [
          "Estos Términos se rigen por las leyes de los Estados Unidos Mexicanos. Antes de demandar, las partes intentarán resolver la controversia de buena fe por escrito en 30 días.",
          "Si no hay acuerdo, las partes se someten a los tribunales competentes del domicilio de Rabbitty, salvo que la ley disponga otra cosa para relaciones de consumo.",
        ],
      },
    ],
  },
  {
    slug: "payments",
    title: "Anexo de Pagos — comisiones, liquidaciones y contracargos",
    audience: "Afiliados (negocios)",
    version: LEGAL_VERSION,
    updated: "19 de noviembre de 2026 (rev. 1)",
    summary:
      "Cuánto cuesta cobrar con un método de pago, cuánto cobra Rabbitty por traerte clientes, quién recibe el dinero y cómo se liquida. Los Bunz nunca pagan comisión.",
    sections: [
      {
        heading: "1. Dos conceptos distintos",
        body: [
          "Costo por uso del riel de cobro: lo que cuesta procesar un pago (terminal, adquirente o pasarela). Se cobra por operación y no es ingreso de Rabbitty.",
          "Comisión de plataforma: lo que Rabbitty cobra por traerte clientes. Se describe en el punto 3 y es independiente del riel.",
        ],
      },
      {
        heading: "2. Riel de cobro",
        body: [
          "El cobro con tarjeta se procesa con terminales certificadas o con la pasarela habilitada. El costo del riel se informa en el panel y en la conciliación de cada liquidación.",
          "Efectivo: se registra en caja y no genera costo de riel. La terminal y su costo se detallan en el acta o en la cotización vigente.",
        ],
      },
      {
        heading: "3. Comisión de plataforma",
        body: [
          "La comisión vigente es de 3.8 % sobre el monto pagado en dinero del pedido.",
          "Base de cálculo: total del pedido menos la parte pagada con Bunz. Los Bunz nunca pagan comisión.",
          "Alcance: pedidos que llegan por la aplicación de Rabbitty. La venta de mostrador cobrada directamente en caja no genera comisión, salvo que se acuerde por escrito un alcance distinto en tu anexo.",
          "La comisión se calcula y se congela al momento de la venta. Un cambio posterior de tarifa no modifica operaciones ya realizadas.",
        ],
      },
      {
        heading: "4. Ejemplo",
        body: [
          "Pedido de $280 pagado en efectivo, hecho por la app: comisión de $10.64 (3.8 %).",
          "El mismo pedido con 40 % pagado en Bunz: la base son $168 y la comisión $6.38.",
          "Pedido pagado 100 % con Bunz: comisión de $0.",
        ],
      },
      {
        heading: "5. Flujo del dinero y obligación de liquidar",
        body: [
          "El dinero del comensal lo recibe el proveedor de pagos (pasarela o adquirente) y se abona a la cuenta del Afiliado o a la cuenta de concentración que se indique por escrito. Rabbitty no custodia fondos del comensal ni del Afiliado; su función es registrar la operación, calcular comisiones y conciliar.",
          "Un pedido se considera pagado cuando el proveedor confirma la autorización y el importe queda liquidado, no cuando el comensal recibe confirmación en pantalla.",
          "La obligación de liquidar al Afiliado nace cuando el proveedor abona el importe. Los tiempos de abono son los del proveedor y se muestran en la conciliación.",
          "El acreedor de la comisión de plataforma es Rabbitty. El acreedor del consumo es el Afiliado. La propina no es ingreso de Rabbitty y se entrega al Afiliado para su reparto al personal.",
        ],
      },
      {
        heading: "6. Liquidación, retención y saldos",
        body: [
          "La comisión se descuenta del importe que se te liquida o se acumula como saldo por cobrar, según el riel utilizado. El detalle por operación está en tu panel (historial de ventas y conciliación).",
          "Retención preventiva: sólo procede por contracargos o disputas en proceso, comisiones devengadas impagas o uso fraudulento comprobado. Se limita al monto estimado del adeudo o la disputa, se notifica por correo y panel con la causa y la evidencia, dura lo que dure la investigación y se libera el remanente al resolverse.",
          "El Afiliado puede pedir revisión por escrito; Rabbitty responde con su determinación y libera el remanente en un plazo máximo de 10 días hábiles desde la resolución, salvo resolución judicial o del proveedor de pagos.",
        ],
      },
      {
        heading: "7. IVA y comprobantes",
        body: [
          "Los importes de comisión se expresan sin IVA. El IVA se suma y se factura conforme a la ley aplicable.",
          "La comisión de plataforma la factura MXHUB ECOSISTEMA BLOCKCHAIN, S.A. DE C.V. (RFC MEB2402087Z3). El consumo lo factura el Afiliado con su propio PAC.",
          "Si el Afiliado requiere una forma distinta de comprobación, se acuerda por escrito antes de la primera liquidación del ciclo; no se aplica retroactivamente.",
        ],
      },
      {
        heading: "8. Cambios",
        body: [
          "Rabbitty puede ajustar la comisión de plataforma con 30 días naturales de aviso por correo al contacto registrado y aviso en el panel, indicando la fecha efectiva.",
          "Si no estás de acuerdo, puedes dar de baja sin penalidad antes de la fecha efectiva. Las operaciones anteriores conservan su tarifa.",
          "La aceptación de este anexo queda registrada con la fecha, la versión y el usuario que la otorgó.",
        ],
      },
      {
        heading: "9. Contracargos y reembolsos",
        body: [
          "Los contracargos se rigen por el Anexo de Contracargos y Reembolsos, publicado y disponible para consulta y aceptación.",
          "Un pedido cancelado o anulado antes de cobrarse no genera comisión; si ya se cobró, la comisión se reversa cuando el reembolso se confirma.",
        ],
      },
      {
        heading: "10. Pagos fallidos y devoluciones parciales",
        body: [
          "Si el proveedor rechaza o revierte una operación, el pedido no se considera pagado y no se genera comisión. Si el Afiliado ya entregó el producto, la pérdida es del Afiliado, salvo que Rabbitty haya causado el error.",
          "En devoluciones parciales, la comisión se recalcula sobre el importe que efectivamente se conserva; el excedente se acredita en la siguiente liquidación.",
        ],
      },
    ],
  },
  {
    slug: "chargebacks",
    title: "Anexo de Contracargos y Reembolsos",
    audience: "Afiliados (negocios)",
    version: LEGAL_VERSION,
    updated: "19 de noviembre de 2026 (rev. 1)",
    summary:
      "Qué es un contracargo, quién lo asume, qué evidencia se necesita y cómo se reembolsa una venta sin perder el rastro.",
    sections: [
      {
        heading: "1. Definiciones",
        body: [
          "Contracargo (chargeback): el comensal o su banco impugna un cargo ya autorizado y el emisor lo revierte.",
          "Reembolso: devolución total o parcial que el Afiliado autoriza sobre una venta ya cobrada.",
          "Disputa: etapa previa a la resolución del emisor, en la que se presentan pruebas.",
        ],
      },
      {
        heading: "2. Quién asume el contracargo",
        body: [
          "El contracargo se descuenta al Afiliado porque es quien recibió el importe del consumo y quien puede demostrar la entrega del producto o servicio.",
          "Rabbitty colabora con la evidencia que tiene: ticket, hora, sucursal, método y bitácora de la operación. Si el contracargo es consecuencia de un error atribuible a Rabbitty, este asume el importe.",
        ],
      },
      {
        heading: "3. Plazos y evidencia",
        body: [
          "El Afiliado recibe aviso por correo y en el panel al detectarse la disputa, con el plazo que fije el proveedor de pagos para responder.",
          "Evidencia útil: ticket firmado o comprobante, detalle del pedido, registro de entrega, comunicación con el comensal y bitácora interna. La falta de evidencia en plazo se resuelve a favor del comensal por regla del emisor.",
        ],
      },
      {
        heading: "4. Retención preventiva",
        body: [
          "Mientras la disputa está abierta, Rabbitty puede retener el importe del contracargo de la liquidación correspondiente, sin retener más de ese monto y liberando el remanente al resolverse.",
          "La retención se informa con la causa y se identifica por operación en la conciliación.",
        ],
      },
      {
        heading: "5. Reembolsos",
        body: [
          "El reembolso lo autoriza el Afiliado. Rabbitty ejecuta la devolución por el mismo riel, salvo imposibilidad técnica, y ajusta la comisión de plataforma sobre el importe devuelto.",
          "En reembolsos parciales se recalcula la comisión sobre el importe conservado y el excedente se acredita en la siguiente liquidación.",
        ],
      },
      {
        heading: "6. Cancelaciones del pedido",
        body: [
          "Un pedido cancelado antes de cobrarse no genera comisión ni cargos. Si ya se cobró, se aplica el punto 5.",
          "Cuando el cobro ocurrió en efectivo, el reembolso se realiza en el local y queda registrado en la bitácora para que la conciliación lo refleje.",
        ],
      },
      {
        heading: "7. Reclamos y soporte",
        body: [
          "Cualquier reclamación se envía a " + CONTACTO + " con el folio del pedido. Rabbitty responde por escrito y conserva la evidencia del caso mientras la ley lo exija.",
        ],
      },
    ],
  },
  {
    slug: "dpa",
    title: "Acuerdo de Tratamiento de Datos Personales (DPA)",
    audience: "Afiliados (negocios)",
    version: LEGAL_VERSION,
    updated: "19 de noviembre de 2026 (rev. 1)",
    summary:
      "Cuándo Rabbitty trata datos por cuenta de tu negocio, con qué instrucciones, qué subencargados usa y cómo se devuelven o suprimen al terminar.",
    sections: [
      {
        heading: "1. Roles",
        body: [
          "Afiliado (responsable): decide las finalidades y los medios del tratamiento de los datos de sus comensales.",
          "Rabbitty (encargado): trata esos datos únicamente para operar el POS, pedidos, mesas, tickets, reservas y las funciones que el Afiliado tenga activas.",
          "Para datos de cuenta del Afiliado, de su personal y del programa de lealtad, Rabbitty actúa como responsable conforme al Aviso de Privacidad.",
        ],
      },
      {
        heading: "2. Objeto y alcance",
        body: [
          "Datos tratados por cuenta del Afiliado: identificadores del comensal, consumos, tickets, propinas, mesa o sucursal, y registros técnicos de la operación.",
          "Duración: mientras el Afiliado tenga el servicio activo y los plazos de conservación legales.",
        ],
      },
      {
        heading: "3. Instrucciones del Afiliado",
        body: [
          "Rabbitty trata los datos sólo conforme a estas instrucciones y a la configuración que el Afiliado aplique en el producto. Si una instrucción contradice la ley, Rabbitty lo informa y no la ejecuta.",
          "El Afiliado garantiza que cuenta con base legal para tratar los datos que sube al sistema (aviso de privacidad propio, consentimiento u obligación legal).",
        ],
      },
      {
        heading: "4. Subencargados",
        body: [
          "Rabbitty usa proveedores de infraestructura, base de datos, mensajería y pagos. Se listan por categoría y función en el Aviso de Privacidad; los cambios relevantes se avisan con anticipación.",
          "Los subencargados asumen obligaciones equivalentes de confidencialidad y seguridad.",
        ],
      },
      {
        heading: "5. Seguridad",
        body: [
          "Cifrado en tránsito, credenciales de proveedores cifradas en reposo con llave fuera del código, acceso por roles, PIN por empleado, bitácora de operaciones sensibles y rotación periódica de credenciales.",
          "El Afiliado mantiene sus propios controles: usuarios nominales, contraseñas robustas y baja inmediata de personal que deja de laborar.",
        ],
      },
      {
        heading: "6. Incidentes",
        body: [
          "Ante una vulneración que afecte significativamente derechos del titular, Rabbitty informa sin dilación al Afiliado con la información disponible y colabora en la evaluación, el registro y la notificación a titulares y autoridad.",
          "Si el incidente se origina en el entorno del Afiliado, es el Afiliado quien notifica a sus titulares y a la autoridad, con la colaboración técnica de Rabbitty.",
        ],
      },
      {
        heading: "7. Derechos de los titulares",
        body: [
          "Las solicitudes ARCO de comensales se atienden por el Afiliado cuando él es responsable. Rabbitty habilita las herramientas y responde en el plazo legal cuando actúa como responsable.",
          "Rabbitty no responde solicitudes de titulares de un Afiliado sin su instrucción, salvo obligación legal.",
        ],
      },
      {
        heading: "8. Devolución, supresión y auditoría",
        body: [
          "Al terminar el servicio, Rabbitty devuelve o suprime los datos por cuenta del Afiliado conforme al plazo acordado, salvo los que deba conservar por obligación legal.",
          "El Afiliado puede solicitar información razonable sobre medidas de seguridad, con aviso previo y sin comprometer la seguridad de otros clientes.",
        ],
      },
    ],
  },
  {
    slug: "membresias",
    title: "Política de Membresías y Suscripciones",
    audience: "Comensales y afiliados",
    version: LEGAL_VERSION,
    updated: "19 de noviembre de 2026 (rev. 1)",
    summary:
      "Quién vende la membresía, qué incluye, cómo se renueva, cómo se cancela y qué pasa si el negocio deja de operar.",
    sections: [
      {
        heading: "1. Quién vende y quién opera",
        body: [
          "La membresía la vende y la presta el negocio afiliado que la publica. Rabbitty administra la tecnología, el cobro y el registro del beneficio; no sustituye al negocio en la prestación.",
          "Antes de contratar se muestra: precio total con impuestos, vigencia, renovación, beneficios incluidos y limitaciones, sucursales participantes y tope por ticket o por ciclo.",
        ],
      },
      {
        heading: "2. Vigencia y renovación",
        body: [
          "La vigencia y el ciclo (semanal, mensual u otro) son los que publique el negocio. Si hay renovación automática, se informa antes de contratar y se puede desactivar antes del siguiente corte.",
          "El cambio de precio se avisa con 30 días naturales. Si no estás de acuerdo, puedes cancelar antes de que entre en vigor y conservas el ciclo ya pagado.",
        ],
      },
      {
        heading: "3. Uso del beneficio",
        body: [
          "Los beneficios aplican en las sucursales y horarios que el negocio indique, con los topes publicados. El uso es personal y requiere tu cuenta activa.",
          "Los beneficios no son acumulables entre ciclos ni canjeables por efectivo, salvo que el negocio lo indique expresamente.",
        ],
      },
      {
        heading: "4. Cancelación",
        body: [
          "Puedes cancelar desde la app o con el negocio. La cancelación detiene las renovaciones siguientes; el ciclo en curso se conserva hasta su vencimiento salvo que el negocio aplique una política más favorable.",
          "Si el cobro se hizo con tarjeta, la cancelación no genera cargos adicionales.",
        ],
      },
      {
        heading: "5. Reembolsos",
        body: [
          "Si el beneficio no se disfrutó, procede el reembolso de la parte no usada del ciclo conforme a la política del negocio, que debe estar visible antes de pagar.",
          "Si el cargo fue indebido o duplicado, se devuelve íntegro por el mismo medio de pago.",
        ],
      },
      {
        heading: "6. Indisponibilidad y cierre del negocio",
        body: [
          "Si el negocio no puede prestar el beneficio por un periodo relevante (cierre temporal, cambio de giro, pérdida de sucursal), el comensal puede pedir el reembolso proporcional del ciclo en curso.",
          "Si el negocio deja de operar definitivamente, se reembolsa la parte no disfrutada del ciclo en curso. Rabbitty colabora con el afiliado para resolverlo y, si el afiliado no responde, acompaña al comensal en el reclamo.",
        ],
      },
      {
        heading: "7. Obligaciones del afiliado",
        body: [
          "Publicar precio total, vigencia, beneficios, limitaciones y política de cancelación antes del cobro; honrar el beneficio mientras esté vigente; y atender reclamaciones en un plazo razonable.",
          "El afiliado es responsable de la relación de consumo con su cliente y de sus obligaciones fiscales por la venta de la membresía.",
        ],
      },
    ],
  },
  {
    slug: "propinas",
    title: "Política de Propinas y Distribución",
    audience: "Comensales y afiliados",
    version: LEGAL_VERSION,
    updated: "19 de noviembre de 2026 (rev. 1)",
    summary:
      "La propina es voluntaria. Aquí está cómo se sugiere, cómo se modifica, quién la recibe y de quién es la responsabilidad de repartirla.",
    sections: [
      {
        heading: "1. Voluntariedad",
        body: [
          "La propina es voluntaria y no es requisito para recibir el servicio. Puedes dejarla en cero, elegir un porcentaje sugerido o capturar un monto.",
          "En México no se puede exigir propina: el sistema solo la sugiere y permite modificarla antes de pagar.",
        ],
      },
      {
        heading: "2. Cómo se registra",
        body: [
          "La propina se registra como un concepto separado de la venta y se identifica en el comprobante, para que no se confunda con el consumo ni con la comisión de plataforma.",
          "Si se paga con tarjeta, se cobra junto con la cuenta en un solo movimiento y se reporta por separado en la conciliación del negocio.",
        ],
      },
      {
        heading: "3. Quién la recibe",
        body: [
          "La propina la recibe el **negocio afiliado**, que la entrega al personal conforme a su política interna y a sus obligaciones laborales.",
          "Rabbitty **no es beneficiario de la propina**, no cobra comisión sobre ella y no decide su reparto.",
        ],
      },
      {
        heading: "4. Modificación y devolución",
        body: [
          "Puedes modificar o retirar la propina antes de confirmar el pago. Una vez pagada, cualquier ajuste se solicita al negocio y queda registrado en la bitácora para que la conciliación lo refleje.",
          "Si el consumo se reembolsa, la propina se devuelve junto con el importe correspondiente.",
        ],
      },
      {
        heading: "5. Responsabilidad del afiliado",
        body: [
          "El afiliado es responsable de la distribución, los registros y el tratamiento fiscal y laboral de las propinas, incluida su declaración cuando corresponda.",
          "Debe informar a su personal y a sus clientes cómo se reparte, sin que Rabbitty intervenga en esa decisión.",
        ],
      },
      {
        heading: "6. Qué no es una propina",
        body: [
          "No es la comisión de plataforma, ni un cargo por servicio obligatorio, ni un ingreso de Rabbitty. Si el negocio cobra un cargo por servicio, debe informarlo aparte y con claridad antes de pagar.",
        ],
      },
    ],
  },
  {
    slug: "privacidad",
    title: "Aviso de Privacidad",
    audience: "Comensales, personal y afiliados",
    version: LEGAL_VERSION,
    updated: "10 de diciembre de 2026 (rev. 2)",
    summary:
      "Quién es el responsable, qué datos tratamos, para qué, con quién los compartimos, cuánto los conservamos y cómo ejercer tus derechos.",
    sections: [
      {
        heading: "1. Responsable del tratamiento",
        body: [
          `El responsable es ${ENTIDAD}, con domicilio en ${DOMICILIO} y contacto de privacidad ${PRIVACIDAD}.`,
          "Este aviso es integral y aplica a la app, al sitio web, al panel de negocios y a los canales de atención. Para tratamientos específicos existen avisos simplificados en el momento de la recolección.",
        ],
      },
      {
        heading: "2. Datos que tratamos",
        body: [
          "Identificación y contacto: nombre, teléfono, correo, usuario, foto de perfil y, cuando aplique, datos del negocio (razón social, RFC, domicilio).",
          "Operación y consumo: pedidos, tickets, propinas, sucursal, mesa, historial de visitas y preferencias declaradas.",
          "Lealtad: Bunz ganados y usados, nivel, misiones, membresías y beneficios utilizados.",
          "Pagos: método, últimos cuatro dígitos, marca, folio y referencia del proveedor. Nunca el número completo, el CVV ni la banda.",
          "Datos de personal del Afiliado: nombre, correo, rol, PIN y registro de turnos, para control de accesos y auditoría.",
          "Técnicos y de seguridad: dispositivo, sistema operativo, IP, ubicación aproximada cuando la autorizas, y registros de acceso y errores.",
        ],
      },
      {
        heading: "3. Finalidades",
        body: [
          "Primarias: crear y administrar la cuenta; procesar consumos, cobros, propinas y reembolsos; operar Bunz, membresías y misiones; prevenir fraude y abuso; cumplir obligaciones legales, fiscales y de facturación; atender aclaraciones y soporte.",
          "Secundarias (requieren consentimiento y son revocables): promociones, recomendaciones personalizadas, analítica de preferencias y campañas de los negocios. Se desactivan en Ajustes sin afectar el servicio.",
          "No usamos tus datos para decisiones que produzcan efectos jurídicos sin intervención humana, ni para perfilamiento con fines financieros.",
        ],
      },
      {
        heading: "4. Encargados y transferencias",
        body: [
          "Encargados (tratan datos por cuenta de Rabbitty, con contrato y confidencialidad): infraestructura y hospedaje, base de datos administrada, mensajería transaccional, envío de correo y conciliación de pagos.",
          "Transferencias necesarias: al negocio donde consumes (nombre, consumo y membresía) para prestarte el servicio y aplicar beneficios; al proveedor de pagos para autorizar, liquidar y atender contracargos; a la autoridad cuando exista obligación legal.",
          "Transferencias internacionales: algunos proveedores de infraestructura, correo y pagos están fuera de México (principalmente Estados Unidos). Se realizan bajo contratos que imponen obligaciones de protección equivalentes. Puedes solicitar el detalle por correo.",
          "No vendemos ni rentamos datos personales.",
        ],
      },
      {
        heading: "5. Cuándo actúas con un negocio",
        body: [
          "Cuando consumes en un negocio afiliado, el negocio es responsable de los datos que recaba para su propia operación (por ejemplo, su programa de lealtad o su facturación). Rabbitty puede actuar como encargado y trata esos datos sólo para operar el sistema, conforme al DPA.",
          "El aviso de privacidad del negocio debe estar disponible en el local o en sus canales.",
        ],
      },
      {
        heading: "6. Conservación",
        body: [
          "Cuenta y operación: mientras exista la cuenta y hasta 5 años después, por obligaciones fiscales y defensa legal.",
          "Registros de seguridad y bitácoras: hasta 12 meses, salvo investigación en curso.",
          "Bóveda temporal de Bunz (teléfono sin cuenta): 3 meses.",
          "Cuentas cerradas con saldo Bunz: 36 meses desde el cierre, con revisión administrativa documentada al vencer.",
          "Datos de facturación: el plazo fiscal aplicable (mínimo 5 años).",
          "Al vencer el plazo se suprimen o se bloquean para su posterior eliminación, dejando constancia.",
        ],
      },
      {
        heading: "7. Tus derechos (ARCO)",
        body: [
          "Puedes acceder, rectificar, cancelar u oponerte al tratamiento, y revocar el consentimiento, desde Ajustes → Privacidad o escribiendo a " + PRIVACIDAD + ".",
          "La solicitud debe incluir nombre, medio de contacto, documento que acredite identidad y descripción clara del derecho que ejerces. Si falta algún requisito, se te pide completarla en 5 días hábiles.",
          "Respondemos en 20 días hábiles y hacemos efectiva la determinación en 15 días hábiles. En ampliación de datos podemos extender el plazo conforme a la ley, informándote el motivo.",
          "El ejercicio es gratuito. Puedes acudir a la autoridad de protección de datos si no estás conforme con la respuesta.",
        ],
      },
      {
        heading: "8. Seguridad e incidentes",
        body: [
          "Cifrado en tránsito, credenciales de proveedores cifradas en reposo, acceso por roles, PIN por empleado, bitácora de operaciones sensibles y rotación de credenciales.",
          "Ante una vulneración que afecte significativamente tus derechos, se informa sin dilación con la información disponible: qué ocurrió, qué datos, qué medidas tomamos y qué puedes hacer. Se lleva registro interno del incidente y de la respuesta.",
        ],
      },
      {
        heading: "9. Cambios y contacto",
        body: [
          "Los cambios sustanciales se avisan con 15 días de anticipación en la app y por correo. La versión vigente y su fecha se muestran en este documento y el sistema registra la versión aceptada.",
          `Contacto de privacidad: ${PRIVACIDAD}.`,
        ],
      },
    ],
  },
  {
    slug: "equipos",
    title: "Contrato de Comodato de Equipos",
    // NO publicado: aún no entregamos lectores ni impresoras. Se activa el día
    // que haya hardware (cambiar a true y subir LEGAL_VERSION).
    published: false,
    audience: "Afiliados con lector o impresora de Rabbitty",
    version: LEGAL_VERSION,
    updated: "19 de noviembre de 2026 (rev. 1)",
    summary:
      "El lector y la impresora son de Rabbitty y se entregan para usarse en tu local. Aquí está qué cuidar, quién paga qué y cómo se devuelven.",
    sections: [
      {
        heading: "1. Objeto",
        body: [
          "Rabbitty entrega en comodato, para uso exclusivo en el local del Afiliado: lector de tarjetas, impresora térmica (58 u 80 mm; BLE, SPP, USB o red) y accesorios.",
          "La entrega se formaliza con el acta de entrega-recepción, que identifica cada equipo, su serie y su estado.",
        ],
      },
      {
        heading: "2. Plazo y contraprestación",
        body: [
          "Dura mientras la cuenta esté activa y al corriente. Termina por baja, falta de pago, uso indebido o decisión de Rabbitty con 15 días de aviso (salvo incumplimiento grave, que es inmediato).",
          "La cuota de equipo cubre administración, actualización de software y reposición por desgaste normal. No transfiere la propiedad.",
        ],
      },
      {
        heading: "3. Obligaciones del Afiliado",
        body: [
          "Usar el equipo conforme a su manual, mantenerlo seco y lejos de calor y líquidos, y cargarlo solo con el cargador incluido.",
          "No prestarlo, rentarlo, venderlo, modificarlo ni abrirlo. Reportar en 24 horas cualquier pérdida, robo, daño o falla; en caso de robo, presentar denuncia.",
          "Devolverlo en 10 días naturales al terminar, en el estado recibido salvo desgaste normal. Permitir actualizaciones automáticas del software.",
        ],
      },
      {
        heading: "4. Obligaciones de Rabbitty",
        body: [
          "Entregar el equipo funcionando y configurado, dar soporte de primer nivel, reemplazar por falla de fábrica sin costo y reponer por desgaste normal cubierto por la cuota.",
          "No responde por el servicio del Afiliado, por caídas de su red eléctrica o de internet, ni por uso indebido.",
        ],
      },
      {
        heading: "5. Daño, pérdida o robo",
        body: [
          "Falla de fábrica y desgaste normal: los cubre Rabbitty.",
          "Caída, golpe, líquidos, pérdida o robo sin denuncia: los cubre el Afiliado, al costo de reparación o reposición vigente más envío.",
          "Modificación o apertura del equipo: reposición íntegra y posible baja del servicio.",
        ],
      },
      {
        heading: "6. Terminación",
        body: [
          "Al terminar, el Afiliado deja de usar el equipo, lo devuelve y Rabbitty desregistra el lector de la cuenta de cobro y borra los datos del dispositivo.",
          "Si no se devuelve en plazo, se presume pérdida y se cobra la reposición más gastos de cobranza.",
        ],
      },
    ],
  },
  {
    slug: "bunz",
    title: "Reglamento de la Economía Bunz",
    audience: "Comensales y afiliados",
    version: LEGAL_VERSION,
    updated: "10 de diciembre de 2026 (rev. 2)",
    summary:
      "Los Bunz son puntos de lealtad: no son dinero, no se compran ni se cambian por efectivo. Aquí están las reglas de emisión, uso, transferencia, respaldo y abuso.",
    sections: [
      {
        heading: "1. Naturaleza de los Bunz",
        body: [
          "Son puntos de recompensa del ecosistema Rabbitty. Se obtienen por consumir en negocios afiliados y por misiones y promociones.",
          "No son dinero de curso legal, ni moneda electrónica, ni saldo prepagado, ni criptoactivo, ni inversión. No se compran con dinero ni se convierten a efectivo en ningún caso.",
          "No otorgan derecho a retiro en efectivo ni a rendimiento. Su valor es promocional y se agota al canjearse en la red de afiliados.",
          "[REVISAR-ABOGADO] La calificación regulatoria de la red (emisión, administración, transferencia y redención) requiere dictamen expreso sobre los artículos 22 y 23 de la Ley para Regular las Instituciones de Tecnología Financiera y, en particular, sobre la exclusión del artículo 24, fracción I (programas de lealtad o recompensa), que exige que los derechos sean aceptados por la persona moral que los ofrece o por sociedades afiliadas, no sean convertibles a moneda de curso legal y que las sociedades afiliadas no excedan el 20 % del total de establecimientos habilitados para recibir pagos con tarjeta. Ese cálculo debe hacerse con datos reales de la red.",
        ],
      },
      {
        heading: "2. Cómo se obtienen",
        body: [
          "Cashback por consumo: el porcentaje que publica cada negocio sobre el monto fiat pagado.",
          "Bono de membresía: se paga de un pozo mensual respaldado por el neto de la membresía, con tope por ticket.",
          "Misiones y campañas según sus reglas, y transferencias de otro usuario.",
          "El cashback se acredita cuando el pago queda liquidado, no cuando se autoriza.",
        ],
      },
      {
        heading: "3. Respaldo y topes",
        body: [
          "No se emite un Bunz sin respaldo: cada emisión queda en el libro con el negocio que la respalda, la orden y el motivo.",
          "Ese respaldo significa que el afiliado que emite asume la obligación de aceptar esos Bunz en su local y de participar en la compensación de la red; no representa una reserva de dinero a favor del usuario ni un derecho de conversión.",
          "Topes vigentes: hasta 40 % de un ticket pagable con Bunz; 15 Bunz de bono de membresía por ticket; pozo mensual del 10 % del neto de la membresía; emisión diaria según la capacidad declarada del negocio.",
          "Los topes pueden cambiar para proteger la economía; no aplican retroactivamente a Bunz ya acreditados.",
        ],
      },
      {
        heading: "4. Vigencia y saldos",
        body: [
          "Los Bunz acreditados en una cuenta registrada **no vencen y no se cancelan por inactividad**. Si una cuenta pasa mucho tiempo sin actividad, Rabbitty puede limitar temporalmente funciones (transferencias, canje) por seguridad, avisando en la app y por correo; el saldo se conserva y se reactiva al iniciar sesión.",
          "**Cuenta cerrada.** El cierre voluntario no extingue el saldo. Los Bunz se conservan en estado de cuenta cerrada durante 36 meses, con avisos a los 6, 23 y 35 meses y opción de reactivación verificada, transferencia o reclamo. Al cumplirse el plazo, el caso pasa a revisión administrativa documentada y el saldo permanece bloqueado; no se cancela en automático. La inactividad no equivale a cierre.",
          "Bóveda Temporal: si los Bunz se emiten a un teléfono que todavía no tiene cuenta, hay 3 meses para registrarse y reclamarlos. El plazo se informa al momento de generar el beneficio, se envía recordatorio antes del vencimiento y el titular puede acreditar que el número es suyo. Si hay un error técnico o una imposibilidad imputable a Rabbitty, el plazo se suspende y el beneficio se repone.",
          "[REVISAR-ABOGADO] La caducidad de la Bóveda Temporal se mantiene de forma provisional y sujeta a validación jurídica (naturaleza del derecho promocional, proporcionalidad y procedimiento).",
        ],
      },
      {
        heading: "5. Uso y aceptación en la red",
        body: [
          "Se canjean en negocios afiliados en las condiciones que cada negocio publique (porcentaje máximo, productos excluidos, horarios).",
          "Los Bunz son fungibles: los ganados en un negocio se usan en cualquier afiliado que los acepte. Los afiliados se comprometen a aceptarlos conforme a su configuración y a la compensación de la red.",
          "El pago con Bunz no genera cashback sobre la parte pagada con Bunz. El uso es personal, salvo transferencia permitida.",
        ],
      },
      {
        heading: "6. Transferencias",
        body: [
          "Se permite transferir Bunz entre cuentas registradas, sin contraprestación y sin que exista compraventa, intermediación financiera ni obligación de conversión a dinero.",
          "Está prohibido venderlos por dinero o bienes, usarlos para pagar salarios o deudas, intermediar o automatizar transferencias para extraer valor. Rabbitty puede fijar límites de monto y frecuencia.",
          "Rabbitty puede revertir operaciones que violen este Reglamento y suspender la cuenta involucrada.",
        ],
      },
      {
        heading: "7. Devoluciones, saldos negativos y fraude",
        body: [
          "Si una compra se reembolsa, los Bunz de esa compra se revocan. Si ya se usaron, el saldo puede quedar negativo y se compensa con futuras emisiones.",
          "Un saldo negativo derivado de una reversión no se convierte en deuda exigible en dinero: se compensa con emisiones futuras y no genera intereses ni cobranza.",
          "Simular compras, crear cuentas múltiples, manipular terminales o coludir con personal se considera abuso: reversión, suspensión, cancelación y, en su caso, acciones legales.",
        ],
      },
      {
        heading: "8. Si un negocio cierra",
        body: [
          "Los Bunz siguen siendo válidos aunque ese negocio cierre: se usan en cualquier afiliado que los acepte.",
          "Rabbitty no garantiza un valor monetario ni reembolsa Bunz en efectivo.",
        ],
      },
      {
        heading: "9. Compensación entre afiliados",
        body: [
          "Cada emisión queda registrada con el negocio que la respalda. La redención en otro afiliado se compensa en la red conforme al libro de emisión y redención.",
          "El detalle de la compensación de cada ciclo está disponible en el panel del negocio y en la conciliación.",
        ],
      },
      {
        heading: "10. Cambios y contacto",
        body: [
          `Los cambios a este Reglamento se avisan con 30 días naturales y no aplican retroactivamente a Bunz ya acreditados. Dudas: ${CONTACTO}.`,
        ],
      },
    ],
  },
  {
    slug: "rabbitter",
    title: "Términos de Uso del Rabbitter",
    audience: "Comensales",
    version: LEGAL_VERSION,
    updated: "10 de diciembre de 2026 (rev. 2)",
    summary:
      "Qué puedes esperar de Rabbitty, qué espera Rabbitty de ti, cómo funcionan tus Bunz y tus membresías, y cómo cerrar tu cuenta.",
    sections: [
      {
        heading: "1. Quién es Rabbitty",
        body: [
          `Rabbitty es operado por ${ENTIDAD}, con domicilio en ${DOMICILIO}. Medios de contacto y aclaraciones: ${CONTACTO}.`,
          "Al crear tu cuenta aceptas estos Términos, el Aviso de Privacidad y el Reglamento de Bunz. El sistema registra la versión aceptada, la fecha y el medio.",
        ],
      },
      {
        heading: "2. Qué hace y qué no hace Rabbitty",
        body: [
          "Rabbitty opera la plataforma: descubrimiento de negocios, pedidos, lealtad, membresías y herramientas de pago. Los alimentos y servicios los presta cada negocio afiliado, que es responsable de su calidad, precios, higiene y permisos.",
          "Los cobros con tarjeta los procesa un proveedor de pagos autorizado; Rabbitty no custodia tu dinero ni es adquiriente. Rabbitty sí responde por el funcionamiento de su plataforma, por la administración de Bunz y por los servicios que opera directamente.",
          "El comprobante y el CFDI del consumo los emite el negocio, no Rabbitty.",
        ],
      },
      {
        heading: "3. Tu cuenta",
        body: [
          "Da datos veraces y mantén tu teléfono actualizado: es tu llave de acceso y donde pueden llegar tus Bunz.",
          "Eres responsable de tu dispositivo y tu PIN. Una persona, una cuenta: las cuentas duplicadas para obtener beneficios se pueden cancelar.",
        ],
      },
      {
        heading: "4. Bunz",
        body: [
          "Los Bunz son puntos de lealtad: no son dinero, no se compran ni se convierten a efectivo. No vencen en una cuenta registrada.",
          "Las reglas de emisión, uso, transferencia y cancelación están en el Reglamento de la Economía Bunz, que forma parte de estos Términos.",
        ],
      },
      {
        heading: "5. Membresías",
        body: [
          "Las membresías las vende cada negocio y sus beneficios los define ese negocio. Antes de contratar se muestran: precio total con impuestos, vigencia y renovación, beneficios y limitaciones, sucursales participantes, tope por ticket y política de cancelación.",
          "Rabbitty exige a los afiliados una política mínima común: precio total visible antes de pagar, cancelación antes de usar el beneficio, reembolso cuando el servicio no se presta, aviso de cambio de precio con 30 días y qué ocurre si el negocio deja de operar.",
          "Si un negocio deja de operar, el usuario puede solicitar el reembolso de la parte no disfrutada del ciclo en curso conforme a esa política; Rabbitty colabora con el afiliado para resolverlo.",
        ],
      },
      {
        heading: "6. Pagos y propinas",
        body: [
          "Los cobros con tarjeta se procesan con proveedores certificados; no guardamos los datos completos de tu tarjeta.",
          "La propina es voluntaria y puedes modificarla o dejarla en cero antes de pagar. Se entrega al negocio para su reparto al personal; no es ingreso de Rabbitty y no se cobra comisión de plataforma sobre ella.",
          "Los ajustes y devoluciones de propina se registran y se reflejan en el comprobante del negocio.",
        ],
      },
      {
        heading: "7. Conducta y contenido",
        body: [
          "No está permitido suplantar identidad, manipular cobros o recompensas, automatizar el uso, acosar al personal ni usar la app para fines distintos.",
          "Si publicas reseñas o fotos, garantizas que son tuyas y veraces; Rabbitty puede retirar contenido ofensivo o falso.",
        ],
      },
      {
        heading: "8. Baja y responsabilidad",
        body: [
          "Puedes cerrar tu cuenta desde la app o por correo. **Cerrar la cuenta suspende el acceso y las operaciones, pero no extingue tus Bunz**: el saldo queda en estado de cuenta cerrada, consultable con verificación, y puedes transferirlo o reclamarlo durante 36 meses. Te avisamos a los 6, 23 y 35 meses.",
          "Al cumplirse los 36 meses sin reclamo, el saldo pasa a revisión administrativa documentada y se conserva bloqueado; no se cancela en automático. Solo una resolución notificada, con plazo para reclamar, puede disponer de él. En ningún caso se convierte en dinero ni en deuda a tu cargo.",
          "Rabbitty responde por el funcionamiento de su plataforma, no por el servicio del negocio. Nada limita los derechos que la ley reconoce como irrenunciables al consumidor.",
          `Para aclaraciones y reclamaciones: ${CONTACTO}. Conservamos la evidencia de la contratación electrónica conforme al Aviso de Privacidad.`,
        ],
      },
    ],
  },
  {
    slug: "pago-terceros",
    title: "Términos del Pago de Cuentas de Terceros",
    audience: "Comensales (quien paga y quien recibe el pago)",
    version: LEGAL_VERSION,
    updated: "3 de diciembre de 2026 (rev. 1)",
    summary:
      "Pagar la cuenta que otro Rabbitter generó: quién autoriza, qué se cobra, qué pasa con los Bunz, cómo se acepta y qué límites tiene. El pago no cambia de dueño la relación con el negocio.",
    sections: [
      {
        heading: "1. Objeto y alcance",
        body: [
          `Estos Términos regulan el pago de una cuenta abierta en un negocio afiliado cuando quien paga no es el titular de esa cuenta (en adelante, «pago por terceros»). Se suman a los Términos de Uso del Rabbitter y al Reglamento de la Economía Bunz de ${ENTIDAD}, con domicilio en ${DOMICILIO}.`,
          "Aplican a la app, al enlace de pago y al QR de cobro del negocio. No aplican a pagos hechos por el propio titular de la cuenta ni a cobros presenciales registrados por el personal del negocio.",
          "El pago por terceros es una facilidad: nadie está obligado a pagar la cuenta de otra persona y nadie puede ser obligado a recibir ese pago.",
        ],
      },
      {
        heading: "2. Definiciones",
        body: [
          "Titular: el Rabbitter a cuya cuenta pertenece la orden o el consumo (quien la generó o quedó vinculado a ella).",
          "Pagador: la persona con sesión en Rabbitty que decide cubrir total o parcialmente esa cuenta.",
          "Negocio: el afiliado que prestó el consumo y a quien se le paga.",
          "Orden: el registro del consumo, con folio, monto y estado.",
          "Autorización: la conformidad del Titular —declarada por el Pagador o confirmada por el Titular en la app cuando la plataforma lo solicite— para que el Pagador cubra su cuenta, con monto, vigencia y destino de los Bunz.",
        ],
      },
      {
        heading: "3. Quién puede pagar y qué se necesita",
        body: [
          "El Pagador debe tener cuenta activa en Rabbitty, aceptar estos Términos y contar con un método de pago válido. Debe ser mayor de edad y tener capacidad legal.",
          "La cuenta debe estar abierta (no liquidada, no cancelada y sin pagos previos incompatibles). El monto se calcula en el servidor a partir de los productos registrados en la orden; el Pagador no puede modificarlo ni condicionarlo.",
          "El Pagador declara, bajo su responsabilidad, que cuenta con la conformidad del Titular para cubrir la cuenta, y responde por esa declaración. La plataforma puede solicitar además la confirmación del Titular en su propia sesión antes de cobrar; cuando lo haga, sin esa confirmación no se crea el cargo.",
          "La conformidad se refiere a una sola orden y a un monto máximo. El cobro debe completarse dentro de la vigencia del intento de pago (por defecto, 10 minutos) y no es transferible.",
        ],
      },
      {
        heading: "4. Naturaleza del pago",
        body: [
          "El pago por terceros es un pago hecho por cuenta y en interés del Titular. Extingue la obligación del Titular frente al Negocio por el monto efectivamente pagado, en los términos del Código Civil Federal aplicable al pago hecho por un tercero.",
          "El Pagador no adquiere por ello la calidad de consumidor frente al Negocio, no recibe el producto o servicio y no puede exigir al Negocio la entrega, salvo que el Negocio lo acepte expresamente.",
          "El pago no crea sociedad, mandato retribuido, relación laboral ni representación entre Pagador, Titular y Rabbitty. Rabbitty sólo opera la plataforma, registra la operación y, cuando corresponde, procesa el cobro con un proveedor de pagos.",
          "El Pagador puede pagar el total o la parte que la plataforma permita. Si paga una parte, el saldo sigue a cargo del Titular y se muestra en el comprobante.",
        ],
      },
      {
        heading: "5. Aceptación electrónica y prueba",
        body: [
          "La aceptación se otorga marcando la casilla correspondiente y confirmando la acción; no se presume por el silencio ni por el simple uso de la app.",
          "Se registra en la bitácora de la orden: identificador de la cuenta que acepta, versión del documento, fecha y hora, orden e importe. Esa evidencia se conserva al menos cinco años conforme a la Ley Federal de Protección al Consumidor, el Código de Comercio (mensajes de datos) y la NOM-151-SCFI-2016 en lo conducente.",
          "Puedes solicitar copia de tu aceptación escribiendo a " + CONTACTO + ". Puedes revocar la Autorización antes de que se cobre, sin costo, cerrando la solicitud o pidiéndolo al Titular.",
          "Cuando la operación requiera confirmación del Titular, éste la otorga por separado, en su propia sesión, con la misma mecánica y evidencia. Ninguna de las dos aceptaciones sustituye a la otra.",
        ],
      },
      {
        heading: "6. Bunz de la compra",
        body: [
          "Por defecto, los Bunz que genere la compra corresponden al Titular, porque es quien realizó el consumo y quien asume la relación con el Negocio.",
          "El Titular puede elegir, al autorizar, ceder esos Bunz al Pagador. La cesión se registra con la Autorización y se ejecuta al liquidarse el pago. Si no elige, se aplica el valor por defecto.",
          "Los Bunz no son dinero, no se compran ni se convierten a efectivo; su emisión, uso y transferencia se rigen por el Reglamento de la Economía Bunz.",
          "[REVISAR-ABOGADO] La cesión de Bunz entre Titular y Pagador debe validarse con el dictamen pendiente sobre la naturaleza de la red (arts. 22 y 24 de la Ley para Regular las Instituciones de Tecnología Financiera).",
          "[REVISAR-ABOGADO] Validar el modelo de declaración del Pagador sobre la conformidad del Titular: qué evidencia se exige, cómo se prueba la oposición del Titular y qué ocurre si el Titular niega haber autorizado.",
        ],
      },
      {
        heading: "7. Cobro, reembolsos y contracargos",
        body: [
          "El cobro se procesa con un proveedor de pagos autorizado. Rabbitty no custodia el dinero del Pagador ni del Negocio: registra la operación, calcula comisiones y concilia.",
          "Un pago se considera realizado cuando el proveedor confirma la autorización y el importe queda liquidado, no cuando la pantalla muestra la confirmación.",
          "Si el Negocio cancela el consumo o no lo presta, el reembolso corresponde al Pagador que cubrió el importe, por el mismo medio de pago, conforme al Anexo de Contracargos y Reembolsos. Si el pago fue parcial, el reembolso se aplica en la misma proporción.",
          "Si el Titular o el Pagador impugnan el cargo, se sigue el procedimiento de contracargos: se aporta la evidencia de la orden, la Autorización aceptada y el comprobante. Rabbitty no decide la disputa; la resuelve el emisor conforme a sus reglas.",
          "La comisión de plataforma se calcula sobre el monto pagado en dinero y no se duplica por el hecho de que pague un tercero.",
        ],
      },
      {
        heading: "8. Datos personales",
        body: [
          "Para que el pago sea informado, el Pagador ve el nombre visible del Titular, el Negocio, el monto y el estado de la cuenta. No se muestra teléfono, correo ni historial del Titular.",
          "El Titular ve quién solicita pagar su cuenta (nombre visible y monto) y decide. No se muestran datos de pago del Pagador.",
          "Bases legales: ejecución de la relación contractual, consentimiento para la Autorización y cumplimiento de obligaciones legales (prevención de fraude, conservación de evidencia). El detalle, los plazos y los derechos ARCO están en el Aviso de Privacidad.",
          "Los proveedores de pago reciben los datos necesarios para procesar el cargo y están sujetos a sus propias obligaciones y a estándares de seguridad de la industria de tarjetas (PCI DSS).",
          "[REVISAR-ABOGADO] Si la plataforma opera con usuarios en la Unión Europea, Reino Unido, Brasil o California, deben revisarse las bases legales y los derechos equivalentes (GDPR/UK GDPR, LGPD, CCPA/CPRA), así como las cláusulas contractuales para transferencias internacionales.",
        ],
      },
      {
        heading: "9. Prevención de fraude y límites",
        body: [
          "Rabbitty puede fijar montos máximos, número de operaciones, frecuencia y vigencia de las Autorizaciones; puede rechazar o revertir operaciones y suspender cuentas ante indicios de fraude, suplantación, colusión o uso de la plataforma para extraer valor.",
          "Está prohibido usar el pago por terceros para lavar dinero, financiar actividades ilícitas, evadir controles, pagar deudas ajenas al consumo o lucrar con la operación. Rabbitty colabora con autoridades y proveedores de pago cuando existe requerimiento legal.",
          "[REVISAR-ABOGADO] Confirmar si la operación cae en alguna hipótesis de la Ley Federal para la Prevención e Identificación de Operaciones con Recursos de Procedencia Ilícita y, en su caso, ajustar controles y avisos.",
        ],
      },
      {
        heading: "10. Responsabilidad",
        body: [
          "Rabbitty responde por el funcionamiento de su plataforma y por el tratamiento correcto de la Autorización y del cobro que opera directamente. No responde por la calidad del consumo, que corresponde al Negocio.",
          "Rabbitty no garantiza la solvencia del Titular ni del Pagador, ni la disponibilidad del proveedor de pagos. Si el pago falla, se informa y no se genera cargo.",
          "Nada en estos Términos limita los derechos irrenunciables que la ley reconoce al consumidor ni la responsabilidad por dolo o negligencia grave.",
        ],
      },
      {
        heading: "11. Menores de edad",
        body: [
          "El pago por terceros requiere mayoría de edad. Si detectamos una cuenta de menor, se suspende la función de pago hasta acreditar la capacidad o la autorización de quien ejerza la patria potestad, sin afectar el saldo de Bunz ya acreditado.",
        ],
      },
      {
        heading: "12. Cambios, ley aplicable y contacto",
        body: [
          "Los cambios a estos Términos se avisan con 30 días naturales en la app y por correo, con la fecha efectiva y la versión nueva; no aplican retroactivamente a Autorizaciones ya aceptadas.",
          "Se rigen por las leyes de los Estados Unidos Mexicanos. Antes de demandar, las partes intentarán resolver la controversia de buena fe por escrito en 30 días. Para relaciones de consumo, el Pagador y el Titular pueden acudir a la Procuraduría Federal del Consumidor conforme a la Ley Federal de Protección al Consumidor.",
          "[REVISAR-ABOGADO] Para usuarios fuera de México debe evaluarse la ley imperativa de su país de residencia (consumo y protección de datos) y una cláusula de resolución de controversias compatible.",
          `Contacto para aclaraciones: ${CONTACTO}. Privacidad: ${PRIVACIDAD}.`,
        ],
      },
    ],
  },
];

/** Documentos visibles para el usuario (los borradores quedan fuera). */
export const PUBLISHED_LEGAL_DOCS = LEGAL_DOCS.filter((d) => d.published !== false);

export function getLegalDoc(slug: string): LegalDoc | undefined {
  const doc = LEGAL_DOCS.find((d) => d.slug === slug);
  // Un documento no publicado no se sirve ni por URL directa.
  if (!doc || doc.published === false) return undefined;
  return doc;
}
