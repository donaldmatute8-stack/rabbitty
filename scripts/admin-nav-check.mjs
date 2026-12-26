#!/usr/bin/env node
/**
 * ── Integridad de navegación del Admin (estático, sin red) ───────────────────
 *
 * Verifica que:
 *  1. Cada href interno de `AdminSidebar.tsx` (menuPillars, marketingPillars,
 *     godPillars, links del POS/ayuda) resuelva a una página real de
 *     `apps/admin/src/app` o a un redirect de `next.config.ts`.
 *  2. Cada comando interno de `CommandMenu.tsx` resuelva igual.
 *  3. Las entradas críticas sigan existiendo: POS, Kiosko, Comandero, KDS,
 *     Personal & Roles, Turnos, Terminales POS, Menú, Dinero, Reportes,
 *     Cuadre & Auditoría, Turnos de Caja, Inventario, Academy, Manual,
 *     Soporte y el enlace superior a /pos.
 *
 * Uso: node scripts/admin-nav-check.mjs
 * Salida JSON; exit 1 si falta alguna ruta o entrada crítica.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const appDir = path.join(root, 'apps/admin/src/app');
const sidebarFile = path.join(root, 'apps/admin/src/components/AdminSidebar.tsx');
const commandFile = path.join(root, 'apps/admin/src/components/CommandMenu.tsx');
const wrapperFile = path.join(root, 'apps/admin/src/components/DashboardClientWrapper.tsx');
const nextConfigFile = path.join(root, 'apps/admin/next.config.ts');

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function routeFromPageFile(file) {
  let rel = path.relative(appDir, file).replace(/\\/g, '/');
  rel = rel.replace(/\/page\.tsx$/, '').replace(/^page\.tsx$/, '');
  const segments = rel
    .split('/')
    .filter(Boolean)
    .filter((seg) => !/^\(.+\)$/.test(seg)); // quitar route groups (dashboard), (pos), (auth)
  return '/' + segments.join('/');
}

const pageFiles = walk(appDir).filter((f) => /(^|\/)page\.tsx$/.test(f));
const routes = new Set(pageFiles.map(routeFromPageFile));
const dynamicRoutes = [...routes].filter((r) => r.includes('[')).map((r) => ({
  pattern: r,
  re: new RegExp('^' + r.replace(/\[[^\]]+\]/g, '[^/]+').replace(/\//g, '\\/') + '$'),
}));

// Redirects declarados en next.config.ts (source: "/x", destination: "/y")
const redirects = new Set();
try {
  const cfg = fs.readFileSync(nextConfigFile, 'utf8');
  for (const m of cfg.matchAll(/source:\s*"([^"]+)"[\s\S]*?destination:\s*"([^"]+)"/g)) {
    if (m[1].startsWith('/')) redirects.add(m[1]);
  }
} catch { /* opcional */ }

function normalizeHref(href) {
  if (!href) return null;
  if (/^(https?:|mailto:|tel:)/i.test(href)) return null;
  let p = href.split('#')[0].split('?')[0];
  if (!p.startsWith('/')) p = '/' + p;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p;
}

function routeExists(p) {
  if (!p) return true;
  if (routes.has(p)) return true;
  if (redirects.has(p)) return true;
  if (dynamicRoutes.some((d) => d.re.test(p))) return true;
  // Rutas conocidas fuera de src/app/page.tsx: assets/estáticos no aplican aquí.
  return false;
}

function extractHrefs(file) {
  const src = fs.readFileSync(file, 'utf8');
  const hrefs = [];
  for (const m of src.matchAll(/href:\s*["']([^"']+)["']/g)) hrefs.push(m[1]);
  for (const m of src.matchAll(/href=["']([^"']+)["']/g)) hrefs.push(m[1]);
  return [...new Set(hrefs)];
}

const report = {
  checkedAt: new Date().toISOString(),
  ok: true,
  routesFound: routes.size,
  redirectsFound: redirects.size,
  sidebar: { internal: 0, external: 0, broken: [] },
  commandMenu: { internal: 0, external: 0, broken: [] },
  critical: { missing: [], checks: [] },
  issues: [],
};

for (const [name, file, bucket] of [
  ['sidebar', sidebarFile, report.sidebar],
  ['commandMenu', commandFile, report.commandMenu],
]) {
  for (const href of extractHrefs(file)) {
    const p = normalizeHref(href);
    if (p === null) {
      bucket.external++;
      continue;
    }
    bucket.internal++;
    if (!routeExists(p)) bucket.broken.push({ href, path: p });
  }
  if (bucket.broken.length) {
    report.ok = false;
    for (const b of bucket.broken) report.issues.push(`${name}: ruta rota ${b.path}`);
  }
}

// Entradas críticas que NO deben romperse
const criticalRoutes = [
  '/',
  '/pos',
  '/kiosk',
  '/comandero',
  '/kitchen',
  '/staff',
  '/staff/shifts',
  '/settings/terminals',
  '/settings/checkin',
  '/menu',
  '/money',
  '/reports',
  '/reports/audit',
  '/cash-shifts',
  '/inventory',
  '/memberships',
  '/loyalty',
  '/academy',
  '/operations-manual',
];

for (const p of criticalRoutes) {
  const ok = routeExists(p);
  report.critical.checks.push({ route: p, ok });
  if (!ok) report.critical.missing.push(p);
}

// Verificar que la barra superior conserve el acceso directo al POS y soporte
const wrapperSrc = fs.readFileSync(wrapperFile, 'utf8');
const topbarChecks = [
  { label: 'topbar POS link', ok: /href="\/pos"/.test(wrapperSrc) },
  { label: 'topbar Kiosko link', ok: /href="\/kiosk"/.test(wrapperSrc) },
  { label: 'soporte query link', ok: /chat=support/.test(wrapperSrc) || /chat=support/.test(fs.readFileSync(sidebarFile, 'utf8')) },
  { label: 'Bunzy drawer', ok: /trpc\.bunzy\.chat/.test(wrapperSrc) },
  { label: 'accesos por rol POS/KITCHEN', ok: /profile\.role === "CASHIER"/.test(wrapperSrc) && /profile\.role === "KITCHEN"/.test(wrapperSrc) },
];
for (const c of topbarChecks) {
  report.critical.checks.push({ route: c.label, ok: c.ok });
  if (!c.ok) {
    report.critical.missing.push(c.label);
    report.ok = false;
    report.issues.push(`crítico: ${c.label} ausente`);
  }
}
if (report.critical.missing.length) report.ok = false;

// Confirmar que las entradas clave siguen accesibles:
// - Sidebar: Personal y módulo Equipo & dispositivos (sin duplicar POS/Kiosko).
// - Menú de Ayuda (topbar): Academy, Manual operativo y Recorrido virtual.
const sidebarSrc = fs.readFileSync(sidebarFile, 'utf8');
for (const must of ['href: "/staff"', 'href: "/staff/shifts"', 'href: "/settings/terminals"', 'href: "/settings/checkin"']) {
  if (!sidebarSrc.includes(must)) {
    report.ok = false;
    report.issues.push(`sidebar: falta ${must}`);
  }
}
for (const must of ['href="/academy"', 'href="/operations-manual"', 'href="/demo"', 'adm-help-panel']) {
  if (!wrapperSrc.includes(must)) {
    report.ok = false;
    report.issues.push(`ayuda/topbar: falta ${must}`);
  }
}
// No queremos duplicar Kiosko/POS en sidebar y header a la vez
if (sidebarSrc.includes('href: "/kiosk"') || sidebarSrc.includes('href: "/pos"')) {
  report.ok = false;
  report.issues.push('sidebar: Kiosko/POS duplicados con la barra superior');
}

// Marketing Studio: todas las páginas de /marketing deben estar en el sidebar
const marketingDir = path.join(appDir, '(dashboard)', 'marketing');
const marketingRoutes = new Set(['/marketing']);
if (fs.existsSync(marketingDir)) {
  for (const file of walk(marketingDir)) {
    if (!/page\.tsx$/.test(file)) continue;
    let rel = path.relative(marketingDir, file).replace(/\\/g, '/').replace(/\/?page\.tsx$/, '');
    if (rel.includes('[')) continue;
    marketingRoutes.add(rel ? `/marketing/${rel}` : '/marketing');
  }
}
const mktStart = sidebarSrc.indexOf('const marketingPillars');
const mktEnd = sidebarSrc.indexOf('export function AdminSidebar');
const mktSrc = mktStart >= 0 && mktEnd > mktStart ? sidebarSrc.slice(mktStart, mktEnd) : '';
const mktHrefs = new Set([...mktSrc.matchAll(/href:\s*"([^"]+)"/g)].map((m) => m[1].split('?')[0]));
const missingMarketing = [...marketingRoutes].filter((r) => !mktHrefs.has(r));
report.marketing = { routes: marketingRoutes.size, missing: missingMarketing };
if (missingMarketing.length) {
  report.ok = false;
  for (const r of missingMarketing) report.issues.push(`marketing: falta en sidebar ${r}`);
}

console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
