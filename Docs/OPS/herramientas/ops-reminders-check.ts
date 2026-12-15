/**
 * Prueba de la lógica de recordatorios SIN enviar a Telegram ni tocar la base.
 *
 * Sustituye `globalThis.fetch` por un doble que responde como la API de
 * Telegram y pasa un `coreDb` falso que registra las consultas. Verifica:
 *  1. Antes de la fecha, no envía ni consulta.
 *  2. En la fecha, envía una vez y marca el envío.
 *  3. Si ya está marcado, no repite.
 *  4. Si Telegram falla, no marca y lo reporta como fallo.
 */
import { runDueReminders, pendingReminders } from "../../../apps/admin/src/lib/ops-reminders";

type Row = Record<string, unknown>;

let markerExists = false;
const inserts: string[] = [];
const selects: string[] = [];

const fakeDb = {
  async execute(query: unknown): Promise<unknown> {
    const text = JSON.stringify(query);
    if (text.includes('select 1 from')) {
      selects.push(text);
      return markerExists ? [{ "?column?": 1 } as Row] : [];
    }
    if (text.includes("insert into")) {
      const match = text.match(/vercel-neon-integration-[0-9-]+/);
      inserts.push(match?.[0] ?? "?");
      return [];
    }
    throw new Error(`consulta inesperada: ${text.slice(0, 80)}`);
  },
};

let telegramCalls = 0;
let telegramOk = true;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: string | URL | Request) => {
  const url = String(input);
  if (url.includes("api.telegram.org")) {
    telegramCalls += 1;
    return new Response(JSON.stringify({ ok: telegramOk }), {
      status: telegramOk ? 200 : 500,
      headers: { "Content-Type": "application/json" },
    });
  }
  return realFetch(input as Request);
}) as typeof fetch;

process.env.RABBITTYOPS_TELEGRAM_BOT_TOKEN = "123:test";
process.env.GOD_TELEGRAM_CHAT_ID = "1";

async function main() {
  const results: Array<[string, boolean]> = [];
  function check(name: string, ok: boolean) {
    results.push([name, ok]);
  }

  const before = await runDueReminders(fakeDb, new Date("2026-12-21T12:00:00Z"));
  check("antes de fecha: no envía", telegramCalls === 0 && before.sent.length === 0);
  check("antes de fecha: no consulta la base", selects.length === 0);

  const onDue = await runDueReminders(fakeDb, new Date("2026-12-22T15:00:01Z"));
  check("en fecha: envía uno", telegramCalls === 1 && onDue.sent.length === 1);
  check("en fecha: marca el envío", inserts.length === 1 && inserts[0] === "vercel-neon-integration-2026-12-22");

  markerExists = true;
  const again = await runDueReminders(fakeDb, new Date("2026-12-22T16:00:00Z"));
  check("ya marcado: no repite", telegramCalls === 1 && again.sent.length === 0);

  markerExists = false;
  telegramOk = false;
  const failed = await runDueReminders(fakeDb, new Date("2026-12-22T17:00:00Z"));
  check("telegram caído: reporta fallo y no marca", failed.failed.length === 1 && inserts.length === 1);

  check("pendientes(): lista el del 22", pendingReminders(new Date("2026-12-22T16:00:00Z")).length === 1);
  check("pendientes(): vacío antes", pendingReminders(new Date("2026-12-15T00:00:00Z")).length === 0);

  const bad = results.filter(([, ok]) => !ok);
  for (const [name, ok] of results) console.log(`${ok ? "ok  " : "FALLA"} ${name}`);
  console.log(bad.length ? `\n${bad.length} FALLAS` : "\nTODO OK");
  process.exitCode = bad.length ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
