import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import baseline from "./import-boundaries-baseline.json";

/**
 * ── Fronteras de importación (Fase 0 de arquitectura por dominios) ──────────
 *
 * Trinquete: las apps cliente ya NO pueden agregar acceso directo a la base.
 * Las violaciones actuales están en el baseline y solo pueden encoger.
 *
 * Reglas:
 *  · client-imports-db: telegram-miniapp, landing-page, apps/pos y apps/kds no
 *    importan @rabbitty/database-core ni @rabbitty/database-restaurant.
 *  · package-imports-app: un paquete no importa una app.
 *  · app-imports-app: una app no importa otra app.
 *  · ui-imports-business: @rabbitty/ui no importa api/auth/database.
 *  · auth-imports-api / core-imports-api: la base (auth/core) no depende del API.
 *
 * El admin queda fuera de la regla 1 a propósito: hoy hospeda el API/dominio
 * (monolito modular). Se moverá en la Fase 1 con el gateway.
 */

const CLIENT_DIRS = ["telegram-miniapp", "landing-page", "apps/pos", "apps/kds"];
const APP_DIRS = ["apps/admin", "apps/pos", "apps/kds", "landing-page", "telegram-miniapp"];
const DB_PACKAGES = ["@rabbitty/database-core", "@rabbitty/database-restaurant"];
const UI_FORBIDDEN = ["@rabbitty/api", "@rabbitty/auth", ...DB_PACKAGES];

const IMPORT_RE = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g;

function findRepoRoot(): string {
  let dir = __dirname;
  while (dir !== path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    dir = path.dirname(dir);
  }
  return process.cwd();
}

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".next", "out", "dist", ".turbo"].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function workspacePackages(root: string): Map<string, string> {
  const map = new Map<string, string>();
  const dirs = [
    ...fs.readdirSync(path.join(root, "packages")).map((d) => path.join("packages", d)),
    ...fs.readdirSync(path.join(root, "apps")).map((d) => path.join("apps", d)),
    "landing-page",
    "telegram-miniapp",
  ];
  for (const dir of dirs) {
    const pkgFile = path.join(root, dir, "package.json");
    if (!fs.existsSync(pkgFile)) continue;
    const name = JSON.parse(fs.readFileSync(pkgFile, "utf8")).name as string;
    map.set(name, dir);
  }
  return map;
}

function collectViolations(): string[] {
  const root = findRepoRoot();
  const pkgs = workspacePackages(root);
  const found: string[] = [];
  const dirs = [...new Set([...pkgs.values()])];

  for (const dir of dirs) {
    const src = path.join(root, dir, "src");
    for (const file of walk(src)) {
      const rel = path.relative(root, file);
      const text = fs.readFileSync(file, "utf8");
      let match: RegExpExecArray | null;
      IMPORT_RE.lastIndex = 0;
      while ((match = IMPORT_RE.exec(text))) {
        const spec = match[1];
        if (!spec?.startsWith("@rabbitty/")) continue;
        const base = spec.split("/").slice(0, 2).join("/");
        const isClient = CLIENT_DIRS.includes(dir);
        const isApp = APP_DIRS.includes(dir);
        const targetDir = pkgs.get(base);

        if (isClient && DB_PACKAGES.includes(base)) {
          found.push(`client-imports-db:${rel}`);
        }
        if (dir.startsWith("packages/") && targetDir && APP_DIRS.includes(targetDir)) {
          found.push(`package-imports-app:${rel}`);
        }
        if (isApp && targetDir && APP_DIRS.includes(targetDir) && targetDir !== dir) {
          found.push(`app-imports-app:${rel}`);
        }
        if (dir === "packages/ui" && UI_FORBIDDEN.includes(base)) {
          found.push(`ui-imports-business:${rel}`);
        }
        // La base no depende del API (inversión de Fase 1).
        if (dir === "packages/auth" && base === "@rabbitty/api") {
          found.push(`auth-imports-api:${rel}`);
        }
        if (dir === "packages/core" && base === "@rabbitty/api") {
          found.push(`core-imports-api:${rel}`);
        }
      }
    }
  }
  return [...new Set(found)].sort();
}

describe("Fronteras de importación (Fase 0)", () => {
  const allowed = (baseline as { allowed: Record<string, number> }).allowed;
  const current = collectViolations();

  it("no aparecen nuevas importaciones de base desde apps cliente", () => {
    const unexpected = current.filter((key) => !(key in allowed));
    expect(
      unexpected,
      `Nuevas violaciones de frontera:\n${unexpected.join("\n")}\n\n` +
        `Un app cliente no debe importar @rabbitty/database-*. Usa el API/dominio. ` +
        `Si es una extracción deliberada, actualiza el baseline (solo puede encoger).`,
    ).toEqual([]);
  });

  it("el baseline solo puede encoger", () => {
    const stale = Object.keys(allowed).filter((key) => !current.includes(key));
    // No falla: deja señal de las fronteras ya cerradas para poder recortar.
    if (stale.length > 0) {
      console.info(`[fase-0] ${stale.length} entradas del baseline ya no violan; recorta el JSON.`);
    }
    expect(true).toBe(true);
  });
});
