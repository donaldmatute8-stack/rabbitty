/**
 * Prueba del piso del plan en la política de suspensión, sin tocar Neon ni la
 * base: `fetch` y el cliente de base son dobles.
 *
 * Escenario real medido el 15 dic 2026 en Launch: pedir 60 s devuelve
 * 412 "suspend interval is too short for your plan". La política debe:
 *  1. Aprender el piso (300 s) y no reintentar el valor barato en cada ciclo.
 *  2. Dejar el endpoint en 300 s.
 *  3. Reportar el piso en el resumen, para que se vea en los logs.
 */
import {
  applySuspendPolicy,
  desiredSeconds,
  isHotNow,
  resetSuspendState,
  suspendPlanFloor,
} from "../../../apps/admin/src/lib/ops-neon-suspend";

const results: Array<[string, boolean]> = [];
const check = (name: string, ok: boolean) => results.push([name, ok]);

process.env.NEON_API_KEY = "test";
process.env.NEON_PROJECT_ID = "prj-test";

/** Base falsa: primero restaurantes, luego histograma (una sola consulta cada uno). */
let dbCalls = 0;
const fakeDb = {
  async execute(): Promise<unknown> {
    dbCalls += 1;
    if (dbCalls === 1) {
      return [{ slug: "club-nocturno", timezone: "America/Mexico_City", businessType: "bar" }];
    }
    return [];
  },
};

let patches: number[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input);
  if (!url.includes("console.neon.tech")) return realFetch(input as Request, init);
  if (init?.method === "PATCH") {
    const body = JSON.parse(String(init.body)) as { endpoint: { suspend_timeout_seconds: number } };
    const seconds = body.endpoint.suspend_timeout_seconds;
    patches.push(seconds);
    if (seconds < 300) {
      return new Response(
        JSON.stringify({ message: "suspend interval is too short for your plan" }),
        { status: 412, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(JSON.stringify({ endpoint: {} }), { status: 200 });
  }
  return new Response(
    JSON.stringify({
      endpoints: [
        {
          id: "ep-test",
          type: "read_write",
          host: "ep-test.neon.tech",
          current_state: "idle",
          suspend_timeout_seconds: 300,
          autoscaling_limit_max_cu: 1,
          last_active: null,
        },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}) as typeof fetch;

async function main() {
  // Un bar sin pedidos: ventana por defecto + nocturna. A las 04:00 local está
  // cerrado, así que la política quiere 60 s (el caso que el plan rechaza).
  const cold = new Date("2026-12-16T18:00:00Z"); // 12:00 en CDMX: el bar está cerrado
  resetSuspendState();

  const first = await applySuspendPolicy(fakeDb, cold);
  console.log("debug first:", first, "| patches:", patches.join(","), "| dbCalls:", dbCalls);
  check("quiere 60 s pero el plan lo rechaza", patches.includes(60));
  check("aprende el piso de 300 s", suspendPlanFloor() === 300);
  check("deja el endpoint en 300 s", patches[patches.length - 1] === 300);
  check("lo dice en el resumen", /piso 300s/.test(first));

  const second = await applySuspendPolicy(fakeDb, cold);
  console.log("debug second:", second, "| patches:", patches.join(","));
  check("no reintenta el valor barato", patches.filter((p) => p < 300).length === 1);
  check("segundo ciclo no toca el endpoint", patches.length === 2);
  check("segundo ciclo reporta el piso", /piso del plan/.test(second));

  // El plan sigue siendo válido: el estado calculado se mantiene.
  check("isHotNow refleja la ventana", isHotNow() === false);
  check("desiredSeconds sigue siendo 60 fuera de ventana", desiredSeconds(cold, [{ slug: "x", timezone: "America/Mexico_City", businessType: "bar", hours: Array(24).fill(false), source: "default", orders: 0 }]) === 60);

  for (const [name, ok] of results) console.log(`${ok ? "ok  " : "FALLA"} ${name}`);
  const bad = results.filter(([, ok]) => !ok);
  console.log(bad.length ? `\n${bad.length} FALLAS` : "\nTODO OK");
  process.exitCode = bad.length ? 1 : 0;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
