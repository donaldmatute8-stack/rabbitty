/**
 * ── Estado del negocio en el mapa ───────────────────────────────────────────
 *
 * El mapa NO es el checkout. Su trabajo es no mentir: si hay cualquier señal
 * de que el local está operando (horario abierto o caja abierta), NO se puede
 * pintar como cerrado.
 *
 * Reglas:
 *  · LITE (solo Bunz, sin POS)         → manda el horario.
 *  · POS + horario + caja              → OPEN
 *  · POS + horario, sin caja           → NO_TILL  (sigue abierto; sin caja)
 *  · POS + fuera de horario, con caja  → EXTENDED (está atendiendo)
 *  · POS + fuera de horario, sin caja  → CLOSED
 *  · DB de restaurante caída           → undefined (desconocido, sin badge)
 *
 * `NO_TILL` y `EXTENDED` son estados ABIERTOS. Solo `CLOSED` puede llevar pin
 * gris / badge "CERRADO". El tope de 4 h para aceptar pedidos fuera de horario
 * vive en `orderingStatus`: aquí no se usa, porque una caja abierta sigue
 * siendo una señal de atención aunque haya pasado la ventana de pedidos.
 */

export type MapOpenState = 'OPEN' | 'NO_TILL' | 'EXTENDED' | 'CLOSED';

export interface MapOpenStateInput {
  scheduleOpen: boolean;
  /** Negocio LITE: no tiene POS ni turnos de caja. */
  scheduleOnly: boolean;
  /** Tiene restaurante/POS. */
  hasPos: boolean;
  /** Hay al menos una sucursal real con caja abierta. */
  cashShiftOpen: boolean | null;
  /** Se pudo leer la DB de restaurante (no se inventa estado si falló). */
  stateKnown: boolean;
}

export function resolveMapOpenState({
  scheduleOpen,
  scheduleOnly,
  hasPos,
  cashShiftOpen,
  stateKnown,
}: MapOpenStateInput): MapOpenState | undefined {
  // Sin POS no hay caja que consultar: el horario es la única señal.
  if (scheduleOnly) return scheduleOpen ? 'OPEN' : 'CLOSED';

  // Falló la lectura de caja/sucursales: no se marca ni abierto ni cerrado.
  if (!stateKnown) return undefined;

  // Tiene perfil pero ningún restaurante/POS: se evalúa por horario.
  if (!hasPos) return scheduleOpen ? 'OPEN' : 'CLOSED';

  if (scheduleOpen) return cashShiftOpen ? 'OPEN' : 'NO_TILL';
  return cashShiftOpen ? 'EXTENDED' : 'CLOSED';
}

/** ¿El estado cuenta como "operando" para no grisar el pin? */
export function isMapOpen(state: MapOpenState | undefined): boolean {
  return state === 'OPEN' || state === 'NO_TILL' || state === 'EXTENDED';
}
