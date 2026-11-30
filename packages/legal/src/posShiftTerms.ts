/**
 * ── Autorización de renovación de turno POS ────────────────────────────────
 *
 * Texto ÚNICO que ven el admin y la app antes de extender un turno de empleado.
 * El servidor guarda la versión aceptada, fecha, usuario, IP y user-agent como
 * evidencia del consentimiento.
 *
 * [REVISAR-ABOGADO] Este texto es una base operativa. Antes de considerarlo
 * definitivo debe revisarlo un abogado mexicano junto con los Términos de la
 * Plataforma y el Aviso de Privacidad.
 */

export const POS_SHIFT_TERMS_VERSION = "2026-11-29";

export const POS_SHIFT_TERMS_TITLE = "Autorización de Renovación de Turno POS";

export const POS_SHIFT_TERMS_SECTIONS: Array<{
  title: string;
  paragraphs: string[];
  bullets?: string[];
}> = [
  {
    title: "1. Qué autorizas",
    paragraphs: [
      "Autorizas a Rabbitty a extender la vigencia del turno de empleado que ya está abierto en una terminal de punto de venta (POS) de tu negocio, por el número de horas indicado en la pantalla.",
      "La renovación conserva el mismo empleado, la misma terminal y la misma sesión. No crea un turno nuevo, no cambia al empleado y no sustituye el PIN que se exige para iniciar un turno distinto.",
      "La autorización es voluntaria. Puedes rechazarla, cerrar el turno desde el panel o revocar la terminal en cualquier momento.",
    ],
  },
  {
    title: "2. Declaraciones del propietario",
    paragraphs: [
      "Declaras que eres el propietario del negocio o que tienes facultades suficientes para obligarlo, y que la cuenta desde la que autorizas te pertenece.",
      "Confirmas que el empleado identificado en la pantalla está en su jornada, que verificaste su identidad y que está autorizado para cobrar y operar la caja durante el periodo extendido.",
      "Confirmas que la terminal identificada se encuentra en un lugar controlado por el negocio y que no fue extraviada, robada ni entregada a una persona no autorizada.",
    ],
  },
  {
    title: "3. Seguridad y control",
    paragraphs: [
      "El token del turno permanece en la terminal. Rabbitty no lo comparte contigo ni con terceros y no permite que se use desde otro dispositivo.",
      "Cada renovación queda registrada con el turno, la terminal, el empleado, la versión de estos términos, la fecha y hora, tu usuario y datos técnicos de la conexión.",
      "Rabbitty puede rechazar o suspender una renovación si detecta fraude, uso indebido, una terminal revocada o un riesgo de seguridad. También puede exigir que el empleado vuelva a iniciar turno con su PIN.",
    ],
  },
  {
    title: "4. Responsabilidad del negocio",
    paragraphs: [
      "El negocio responde por las operaciones que el empleado realice durante el turno, incluidas las ventas, cobros, cancelaciones, reembolsos y movimientos de caja permitidos por su rol.",
      "Si el empleado deja de estar autorizado, debes cerrar el turno o revocar la terminal de inmediato. La renovación no impide que ejerzas esos controles.",
      "La renovación no crea una relación laboral entre Rabbitty y el empleado. El empleado sigue siendo responsabilidad del negocio.",
    ],
  },
  {
    title: "5. Aceptación electrónica y evidencia",
    paragraphs: [
      "Aceptas estos términos de forma electrónica al marcar la casilla y presionar el botón de autorización. La aceptación tiene la misma fuerza que una firma manuscrita para acreditar tu consentimiento.",
      "Rabbitty conserva como evidencia la versión del texto, la fecha y hora, tu identificador de usuario, el turno, la terminal, el empleado, la duración autorizada, la dirección IP y el agente de usuario.",
      "Puedes solicitar una copia de la autorización escribiendo a hola@rabbitty.me.",
    ],
  },
  {
    title: "6. Límites y documentos aplicables",
    paragraphs: [
      "La renovación no garantiza disponibilidad del servicio, conectividad, cobros, autorizaciones de tarjeta ni abonos de proveedores de pago.",
      "Estos términos se suman a los Términos y Condiciones de la Plataforma, al Aviso de Privacidad y a las reglas de la economía Bunz. En caso de conflicto sobre esta autorización, prevalece este texto.",
      "La legislación aplicable y la jurisdicción son las que correspondan conforme a los Términos y Condiciones de la Plataforma.",
    ],
  },
];

export function renderPosShiftTermsText(version = POS_SHIFT_TERMS_VERSION): string {
  const lines: string[] = [];
  lines.push(POS_SHIFT_TERMS_TITLE);
  lines.push(`Versión: ${version}`);
  lines.push("");
  for (const section of POS_SHIFT_TERMS_SECTIONS) {
    lines.push(section.title);
    for (const paragraph of section.paragraphs) lines.push(paragraph);
    if (section.bullets) for (const bullet of section.bullets) lines.push(`- ${bullet}`);
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}
