/**
 * Prueba de la política de suspensión de Neon. Solo funciones puras: no toca
 * la base ni la API de Neon.
 *
 * Los histogramas son los reales medidos el 15 dic 2026:
 *  - `rabbitty-main`: 339 pedidos, pico 31/h, actividad 09:00–21:00 local.
 *  - `ka13`: 19 pedidos (por debajo del mínimo para inferir).
 */
import {
  desiredSeconds,
  isHot,
  isNightlife,
  localHour,
  nextBoundary,
  planHours,
  type TenantPlan,
} from "../../../apps/admin/src/lib/ops-neon-suspend";

const results: Array<[string, boolean]> = [];
const check = (name: string, ok: boolean) => results.push([name, ok]);

/** Histograma de 626 Café tal como salió de la base. */
const CAFE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 17, 31, 30, 26, 20, 19, 9, 20, 12, 17, 20, 27, 20, 0, 0];
/** ka13: pocos pedidos, insuficientes para inferir. */
const SPARSE = [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 4, 1, 1, 0, 0, 6, 0, 0, 0];

function hoursText(hours: boolean[]): string {
  return hours.map((on, h) => (on ? (h % 10).toString() : ".")).join("");
}

function plan(overrides: Partial<TenantPlan> = {}): TenantPlan {
  return {
    slug: "test",
    timezone: "America/Mexico_City",
    businessType: "restaurant",
    hours: planHours(CAFE, "restaurant"),
    source: "orders",
    orders: 339,
    ...overrides,
  };
}

const cafeHours = planHours(CAFE, "restaurant");
check("café: 09–21 activo, 08 y 22 de colchón", cafeHours[9] && cafeHours[21] && cafeHours[8] && cafeHours[22]);
check("café: madrugada cerrada", !cafeHours[1] && !cafeHours[4] && !cafeHours[23]);

const sparseHours = planHours(SPARSE, "restaurant");
check("pocos pedidos: usa ventana por defecto (con colchón)", sparseHours[7] && sparseHours[22] && !sparseHours[3]);

const barHours = planHours(SPARSE, "Bar");
check("giro nocturno: abre de madrugada", barHours[0] && barHours[2] && barHours[4]);
check("giro nocturno: conserva la tarde", barHours[18] && barHours[21]);

check("isNightlife normaliza acentos y mayúsculas", isNightlife("Cantína") && isNightlife("CLUB") && isNightlife("discoteca"));
check("isNightlife no confunde restaurante", !isNightlife("restaurant") && !isNightlife("cafe"));

const plans = [plan()];
// 20:00 en Ciudad de México = 02:00 UTC del día siguiente.
const hotInstant = new Date("2026-12-16T02:00:00Z");
const coldInstant = new Date("2026-12-16T10:00:00Z"); // 04:00 local
check("localHour respeta la zona", localHour(hotInstant, "America/Mexico_City") === 20);
check("dentro de ventana: caliente", isHot(hotInstant, plans));
check("madrugada: frío", !isHot(coldInstant, plans));
check("desiredSeconds 300 dentro", desiredSeconds(hotInstant, plans) === 300);
check("desiredSeconds 60 fuera", desiredSeconds(coldInstant, plans) === 60);

// Una zona distinta debe cambiar el veredicto del mismo instante.
const tokyo = [plan({ timezone: "Asia/Tokyo" })];
// 10:00 UTC = 04:00 en CDMX (cerrado) y 19:00 en Tokio (abierto).
check("misma hora, otra región: veredicto distinto", !isHot(coldInstant, plans) && isHot(coldInstant, tokyo));

// Con un bar abierto de madrugada, el instante frío pasa a caliente.
const withBar = [plan(), plan({ slug: "bar", businessType: "bar", hours: planHours(SPARSE, "bar") })];
check("bar de madrugada mantiene caliente", isHot(coldInstant, withBar));
check("sin negocios: conservador (300)", desiredSeconds(coldInstant, []) === 300);

const boundary = nextBoundary(hotInstant, plans);
check("hay un borde en las próximas 26 h", boundary !== null);
if (boundary) {
  const before = isHot(new Date(boundary.getTime() - 5 * 60_000), plans);
  const after = isHot(boundary, plans);
  check("en el borde cambia el estado", before !== after);
}

check("ventana del café: 08–22", hoursText(cafeHours) === "........890123456789012.");

for (const [name, ok] of results) console.log(`${ok ? "ok  " : "FALLA"} ${name}`);
const bad = results.filter(([, ok]) => !ok);
console.log(bad.length ? `\n${bad.length} FALLAS` : "\nTODO OK");
process.exitCode = bad.length ? 1 : 0;
