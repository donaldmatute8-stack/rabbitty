/**
 * ── Slots de citas (puro) ───────────────────────────────────────────────────
 *
 * Genera horarios disponibles para un servicio dentro de un día ya convertido
 * a instantes (dayStart/dayEnd). No toca base de datos: el servicio de citas
 * calcula el día en la zona del negocio y pasa las citas ocupadas.
 *
 * Regla: un slot termina en `start + duración + buffer` y debe caber antes del
 * cierre y no solaparse con una cita ocupada.
 */

export type BusyRange = { startsAt: Date; endsAt: Date };

export type Slot = { startsAt: Date; endsAt: Date };

export function buildSlots(input: {
  dayStart: Date;
  dayEnd: Date;
  durationMinutes: number;
  bufferMinutes?: number;
  stepMinutes?: number;
  busy?: BusyRange[];
}): Slot[] {
  const duration = Math.max(5, Math.round(Number(input.durationMinutes) || 30));
  const buffer = Math.max(0, Math.round(Number(input.bufferMinutes) || 0));
  const step = Math.max(5, Math.round(Number(input.stepMinutes) || 15));
  const total = (duration + buffer) * 60_000;
  const stepMs = step * 60_000;
  const dayEnd = input.dayEnd.getTime();
  const busy = input.busy ?? [];

  const slots: Slot[] = [];
  for (let t = input.dayStart.getTime(); t + total <= dayEnd; t += stepMs) {
    const end = t + total;
    const overlaps = busy.some((b) => t < b.endsAt.getTime() && end > b.startsAt.getTime());
    if (overlaps) continue;
    slots.push({ startsAt: new Date(t), endsAt: new Date(t + duration * 60_000) });
  }
  return slots;
}

/** Offset de una zona en un instante, en milisegundos. */
export function zoneOffsetMs(date: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = dtf.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour') % 24,
    get('minute'),
    get('second'),
  );
  return asUtc - date.getTime();
}

/** Construye un instante para una fecha/hora local del negocio. */
export function zonedDate(dateStr: string, timeStr: string, timeZone: string): Date {
  const [y = 1970, m = 1, d = 1] = dateStr.split('-').map(Number);
  const [hh = 0, mm = 0] = timeStr.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const offset = zoneOffsetMs(new Date(guess), timeZone);
  return new Date(guess - offset);
}
