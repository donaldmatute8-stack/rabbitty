#!/usr/bin/env node
/**
 * ── Integridad de guías y directorio de Bunzy ────────────────────────────────
 *
 * Verifica:
 *  1. IDs de guías de Academy (`apps/admin/.../academy/page.tsx`) ==
 *     `ADMIN_GUIDE_INDEX` de `packages/api/src/services/bunzySystemDirectory.ts`.
 *  2. Cada ruta del directorio de Bunzy y de guías existe en `apps/admin`.
 *  3. Los enlaces internos de docs existen; los externos son https.
 *  4. `bunzy.ts` inyecta `BUNZY_SYSTEM_DIRECTORY` en su prompt.
 *  5. FAQs/DOC_SECTIONS de `support-content.ts` sin preguntas/títulos duplicados
 *     y con conteo > 0.
 *
 * Uso: node scripts/guides-check.mjs
 * Salida JSON; exit 1 si hay desincronización.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const academyFile = path.join(root, 'apps/admin/src/app/(dashboard)/academy/page.tsx');
const directoryFile = path.join(root, 'packages/api/src/services/bunzySystemDirectory.ts');
const bunzyRouterFile = path.join(root, 'packages/api/src/routers/bunzy.ts');
const supportContentFile = path.join(root, 'telegram-miniapp/src/lib/support-content.ts');
const appDir = path.join(root, 'apps/admin/src/app');

const report = {
  checkedAt: new Date().toISOString(),
  ok: true,
  counts: {},
  issues: [],
};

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
  const segs = rel.split('/').filter(Boolean).filter((s) => !/^\(.+\)$/.test(s));
  return '/' + segs.join('/');
}
const routes = new Set(walk(appDir).filter((f) => /(^|\/)page\.tsx$/.test(f)).map(routeFromPageFile));
const dynamicRoutes = [...routes].filter((r) => r.includes('[')).map((r) => new RegExp('^' + r.replace(/\[[^\]]+\]/g, '[^/]+').replace(/\//g, '\\/') + '$'));
function pathExists(raw) {
  if (!raw) return false;
  if (/^https?:\/\//i.test(raw)) return true;
  let p = raw.split('#')[0].split('?')[0];
  if (!p.startsWith('/')) return false;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return routes.has(p) || dynamicRoutes.some((re) => re.test(p));
}

// 1) Guías de Academy
const academySrc = fs.readFileSync(academyFile, 'utf8');
const guidesBlock = academySrc.slice(academySrc.indexOf('const guides: Guide[] = ['), academySrc.indexOf('const ROLES'));
const academyIds = [...guidesBlock.matchAll(/\n  \{\n    id: "([^"]+)"/g)].map((m) => m[1]);
const guideRoutesBlock = academySrc.slice(academySrc.indexOf('const GUIDE_ROUTES'), academySrc.indexOf('export default function'));
const guideRouteKeys = [...guideRoutesBlock.matchAll(/\n  "?([a-z0-9-]+)"?:\s*"([^"]+)"/g)].map((m) => ({ id: m[1], route: m[2] }));
const guideRouteInline = [...guidesBlock.matchAll(/route: "([^"]+)"/g)].map((m) => m[1]);
for (const r of [...guideRouteKeys.map((x) => x.route), ...guideRouteInline]) {
  if (!pathExists(r)) report.issues.push(`academy: ruta de guía inexistente ${r}`);
}
const dupAcademy = academyIds.filter((id, i) => academyIds.indexOf(id) !== i);
if (dupAcademy.length) report.issues.push(`academy: IDs duplicados ${[...new Set(dupAcademy)].join(', ')}`);

// 2) Directorio de Bunzy
const dirSrc = fs.readFileSync(directoryFile, 'utf8');
const guideIndexBlock = dirSrc.slice(dirSrc.indexOf('export const ADMIN_GUIDE_INDEX'), dirSrc.indexOf('export const BUNZY_DOCS_LINKS'));
const directoryIds = [...guideIndexBlock.matchAll(/\{ id: "([^"]+)"/g)].map((m) => m[1]);
const directoryPaths = [
  ...[...dirSrc.matchAll(/\{ label: "[^"]+", path: "([^"]+)"/g)].map((m) => m[1]),
  ...[...dirSrc.matchAll(/\{ id: "[^"]+".*?path: "([^"]+)"/g)].map((m) => m[1]),
];
const docsLinks = [...dirSrc.matchAll(/\{ label: "[^"]+", url: "([^"]+)"/g)].map((m) => m[1]);

const academySet = new Set(academyIds);
const dirSet = new Set(directoryIds);
for (const id of academySet) if (!dirSet.has(id)) report.issues.push(`bunzy: falta guía en ADMIN_GUIDE_INDEX: ${id}`);
for (const id of dirSet) if (!academySet.has(id)) report.issues.push(`bunzy: guía en directorio sin contenido en Academy: ${id}`);
for (const p of directoryPaths) if (!pathExists(p)) report.issues.push(`bunzy: ruta inexistente en directorio ${p}`);
for (const u of docsLinks) {
  if (/^https?:\/\//i.test(u)) {
    if (!/^https:\/\//i.test(u)) report.issues.push(`bunzy: enlace externo no https ${u}`);
  } else if (!pathExists(u)) {
    report.issues.push(`bunzy: enlace interno inexistente ${u}`);
  }
}

// 3) Router de Bunzy lo inyecta
const bunzyRouterSrc = fs.readFileSync(bunzyRouterFile, 'utf8');
const injectsDirectory = /import\s*\{\s*BUNZY_SYSTEM_DIRECTORY\s*\}\s*from\s*"\.\.\/services\/bunzySystemDirectory"/.test(bunzyRouterSrc)
  && /\$\{BUNZY_SYSTEM_DIRECTORY\}/.test(bunzyRouterSrc);
if (!injectsDirectory) report.issues.push('bunzy.ts no inyecta BUNZY_SYSTEM_DIRECTORY en el system prompt');

// 4) support-content: sin duplicados, conteos > 0
const supportSrc = fs.readFileSync(supportContentFile, 'utf8');
const faqQs = [...supportSrc.matchAll(/\n  \{\n    q: '([^']+)'/g)].map((m) => m[1]);
const docsBlock = supportSrc.slice(supportSrc.indexOf('export const DOC_SECTIONS'), supportSrc.indexOf('export const SUPPORT_QUICK_QUESTIONS'));
const docTitles = [...docsBlock.matchAll(/\n  \{\n    title: '([^']+)'/g)].map((m) => m[1]);
for (const [label, arr] of [['FAQS', faqQs], ['DOC_SECTIONS', docTitles]]) {
  const dup = arr.filter((x, i) => arr.indexOf(x) !== i);
  if (dup.length) report.issues.push(`support-content: ${label} duplicado: ${[...new Set(dup)].join(' | ')}`);
}
if (faqQs.length === 0 || docTitles.length === 0) report.issues.push('support-content: sin FAQs o DOC_SECTIONS');

report.counts = {
  academyGuides: academyIds.length,
  bunzyGuideIndex: directoryIds.length,
  bunzyDirectoryPaths: directoryPaths.length,
  bunzyDocsLinks: docsLinks.length,
  faqs: faqQs.length,
  docSections: docTitles.length,
  kbChunksExpected: faqQs.length + docTitles.length,
};
if (report.issues.length) report.ok = false;

console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
