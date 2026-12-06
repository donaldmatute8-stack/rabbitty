const WEEKDAY_TO_INDEX: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

export function isBusinessOpen(
  business: { activeDays?: string | null; startTime?: string | null; endTime?: string | null; timezone?: string | null },
  at: Date = new Date(),
): boolean {
  try {
    const tz = business.timezone || 'America/Mexico_City';
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour12: false,
      hourCycle: 'h23',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(at);
    const weekday = parts.find((p) => p.type === 'weekday')?.value || 'Mon';
    const hour = parts.find((p) => p.type === 'hour')?.value || '00';
    const minute = parts.find((p) => p.type === 'minute')?.value || '00';
    const current = Number(hour) * 60 + Number(minute);
    const dayIndex = WEEKDAY_TO_INDEX[weekday] ?? 1;

    let days: number[] = [1, 2, 3, 4, 5, 6, 7];
    try {
      const parsed = JSON.parse(business.activeDays || '[1,2,3,4,5,6,7]');
      if (Array.isArray(parsed)) days = parsed.map((d) => Number(d)).filter((d) => !Number.isNaN(d));
    } catch {
      days = [1, 2, 3, 4, 5, 6, 7];
    }
    if (!days.includes(dayIndex)) return false;

    const toMinutes = (value: string | null | undefined, fallback: number) => {
      const m = /^(\d{1,2}):(\d{2})$/.exec(value || '');
      if (!m) return fallback;
      return Number(m[1]) * 60 + Number(m[2]);
    };
    const start = toMinutes(business.startTime, 0);
    const end = toMinutes(business.endTime, 24 * 60 - 1);

    if (start <= end) return current >= start && current <= end;
    return current >= start || current <= end;
  } catch {
    return true;
  }
}

