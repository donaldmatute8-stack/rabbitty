/**
 * ── Recordatorios con fecha ─────────────────────────────────────────────────
 *
 * Un aviso que depende de que alguien se acuerde no es un aviso. Las fechas
 * viven aquí, en el código, y el planificador las evalúa en cada ciclo.
 *
 * Reglas:
 * - Solo se envía si `dueAt` ya pasó. Antes, silencio.
 * - La marca de envío vive en `auditEntries` (`action = OPS_REMINDER_SENT`,
 *   `resourceId = key`): un reinicio o dos instancias no duplican el mensaje.
 * - Si Telegram falla, no se marca: el ciclo siguiente reintenta.
 * - Nunca lanza; el planificador no puede caerse por un recordatorio.
 */

import { sendOpsTelegram } from "./ops-telegram";

export type OpsReminder = {
  /** Identificador estable: es la llave de dedupe. No cambiar una vez enviado. */
  key: string;
  /** Fecha UTC. Se envía en el primer ciclo posterior. */
  dueAt: string;
  title: string;
  body: string;
};

/** Fechas de operación. Al cumplirse, se retiran de esta lista. */
const REMINDERS: OpsReminder[] = [
  {
    key: "vercel-neon-integration-2026-12-22",
    // 22 dic 2026, 09:00 America/Mexico_City (UTC-6).
    dueAt: "2026-12-22T15:00:00.000Z",
    title: "Retirar la integración Vercel ↔ Neon",
    body: [
      "Hoy se cumplen 7 días del corte a la base nueva; el Neon viejo ya es solo respaldo.",
      "",
      "1. Confirmar que app, admin y bot siguen en sparkling-shadow-12782691 (Launch).",
      "2. Quitar la integración Vercel ↔ Neon en el proyecto telegram-miniapp.",
      "3. Verificar CORE_DATABASE_URL y RESTAURANT_DATABASE_URL: host directo del proyecto nuevo, no el pooler.",
      "4. Borrar el proyecto viejo en Neon y la organización gestionada por Vercel.",
      "",
      "Rollback: mientras no se borre el proyecto viejo, las URLs viejas están en ~/.local/share/rabbitty-backups/railway-old-uri.txt",
    ].join("\n"),
  },
];

// Mismo patrón que ops-scheduler: el cliente de drizzle y el fake de pruebas
// comparten `execute`; el tipo ancho evita acoplar el módulo al driver.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CoreDb = { execute: (q: any) => Promise<unknown> };

function rowsOf(res: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(res)) return res as Array<Record<string, unknown>>;
  const r = res as { rows?: Array<Record<string, unknown>> };
  return r?.rows ?? [];
}

/**
 * Envía los recordatorios vencidos que aún no se marcaron.
 * Una consulta por recordatorio pendiente: costo despreciable.
 */
export async function runDueReminders(
  coreDb: CoreDb,
  now: Date = new Date(),
): Promise<{ sent: string[]; failed: string[] }> {
  const sent: string[] = [];
  const failed: string[] = [];

  for (const reminder of REMINDERS) {
    const due = new Date(reminder.dueAt);
    if (Number.isNaN(due.getTime()) || due.getTime() > now.getTime()) continue;

    try {
      const { sql } = await import("drizzle-orm");
      const already = rowsOf(
        await coreDb.execute(
          sql`select 1 from "auditEntries"
               where "action" = 'OPS_REMINDER_SENT' and "resourceId" = ${reminder.key}
               limit 1`,
        ),
      );
      if (already.length) continue;

      const ok = await sendOpsTelegram(`<b>${reminder.title}</b>\n\n${reminder.body}`);
      if (!ok) {
        failed.push(reminder.key);
        continue;
      }

      await coreDb.execute(
        sql`insert into "auditEntries" ("action", "resource", "resourceId", "details")
            values ('OPS_REMINDER_SENT', 'ops-reminder', ${reminder.key}, ${`dueAt ${reminder.dueAt}`})`,
      );
      sent.push(reminder.key);
      console.log(`[ops-reminders] enviado: ${reminder.key}`);
    } catch (e) {
      failed.push(reminder.key);
      console.warn(
        `[ops-reminders] no pude enviar ${reminder.key}:`,
        e instanceof Error ? e.message : e,
      );
    }
  }

  return { sent, failed };
}

/** Solo lectura: qué recordatorios existen y cuáles ya vencieron. */
export function pendingReminders(now: Date = new Date()): OpsReminder[] {
  return REMINDERS.filter((r) => new Date(r.dueAt).getTime() <= now.getTime());
}
