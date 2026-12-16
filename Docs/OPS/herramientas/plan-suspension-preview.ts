/** Vista previa del plan de suspensión con los datos reales (solo lectura). */
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import {
  desiredSeconds,
  hotSlugs,
  localHour,
  loadPlan,
  nextBoundary,
} from "/Users/Marco/Documents/Company/Rabbitty/dApp/apps/admin/src/lib/ops-neon-suspend";

async function main() {
  const url = readFileSync(
    "/Users/Marco/.local/share/rabbitty-backups/neon-app-uri.txt",
    "utf8",
  ).trim();
  const client = postgres(url, { max: 1, prepare: false });
  const db = drizzle(client);

  const plans = await loadPlan(db);
  const now = new Date();
  for (const p of plans) {
    const h = localHour(now, p.timezone);
    const text = p.hours
      .map((on, i) => (on ? (i % 10).toString() : "."))
      .join("");
    console.log(
      `${p.slug.padEnd(28)} ${p.businessType.padEnd(10)} ${p.source.padEnd(9)} ` +
        `pedidos=${String(p.orders).padStart(3)} horaLocal=${String(h).padStart(2)} abierto=${p.hours[h] ? "sí" : "no"} ${text}`,
    );
  }
  console.log("\nabiertos ahora:", hotSlugs(now, plans).join(", ") || "(ninguno)");
  console.log("timeout deseado:", desiredSeconds(now, plans), "s");
  const b = nextBoundary(now, plans);
  console.log("próximo borde:", b ? b.toISOString() : "—");

  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
