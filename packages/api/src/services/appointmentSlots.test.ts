import { describe, it, expect } from 'vitest';
import { buildSlots, zonedDate } from './appointmentSlots';

const at = (iso: string) => new Date(iso);

describe('buildSlots', () => {
  it('genera slots hasta el cierre sin pasarse', () => {
    const slots = buildSlots({
      dayStart: at('2026-12-10T09:00:00Z'),
      dayEnd: at('2026-12-10T12:00:00Z'),
      durationMinutes: 60,
      stepMinutes: 30,
    });
    // 9:00, 9:30 y 10:00 caben; 10:30 terminaría 11:30 (cabe), 11:00 → 12:00 cabe.
    expect(slots.map((s) => s.startsAt.toISOString())).toEqual([
      '2026-12-10T09:00:00.000Z',
      '2026-12-10T09:30:00.000Z',
      '2026-12-10T10:00:00.000Z',
      '2026-12-10T10:30:00.000Z',
      '2026-12-10T11:00:00.000Z',
    ]);
  });

  it('respeta buffer y evita solapes', () => {
    const slots = buildSlots({
      dayStart: at('2026-12-10T09:00:00Z'),
      dayEnd: at('2026-12-10T15:00:00Z'),
      durationMinutes: 60,
      bufferMinutes: 15,
      stepMinutes: 15,
      busy: [{ startsAt: at('2026-12-10T12:00:00Z'), endsAt: at('2026-12-10T13:00:00Z') }],
    });
    const starts = slots.map((s) => s.startsAt.toISOString());
    expect(starts).not.toContain('2026-12-10T11:15:00.000Z'); // ocupa 11:15-12:15+buffer
    expect(starts).not.toContain('2026-12-10T12:00:00.000Z');
    expect(starts).toContain('2026-12-10T13:00:00.000Z'); // empieza justo al terminar
  });

  it('no genera si el servicio no cabe', () => {
    const slots = buildSlots({
      dayStart: at('2026-12-10T09:00:00Z'),
      dayEnd: at('2026-12-10T09:30:00Z'),
      durationMinutes: 60,
    });
    expect(slots).toHaveLength(0);
  });
});

describe('zonedDate', () => {
  it('respeta la zona del negocio', () => {
    // 09:00 en CDMX (UTC-6) = 15:00 UTC
    expect(zonedDate('2026-12-10', '09:00', 'America/Mexico_City').toISOString()).toBe(
      '2026-12-10T15:00:00.000Z',
    );
  });
});
