#!/usr/bin/env node
/**
 * Auditoría visual automática de páginas del admin (web + iPad).
 * Uso:
 *   ADMIN_STORAGE_STATE=/ruta/storage.json node scripts/admin-pages-audit.mjs [--viewport 1280x920] [--viewport 1024x768]
 *
 * Revisa cada ruta estática de (dashboard):
 *  - HTTP status y redirecciones inesperadas (login/onboarding).
 *  - overflow horizontal del documento.
 *  - botones/links/inputs/títulos que se salen del área visible o del <main>
 *    (excluyendo contenedores con scroll horizontal intencional).
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const viewports = [];
let storagePath = process.env.ADMIN_STORAGE_STATE || '';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--viewport' && args[i + 1]) {
    const [w, h] = args[++i].split('x').map(Number);
    viewports.push({ width: w, height: h });
  } else if (args[i] === '--storage' && args[i + 1]) {
    storagePath = args[++i];
  }
}
if (viewports.length === 0) viewports.push({ width: 1280, height: 920 }, { width: 1024, height: 768 });
if (!storagePath || !fs.existsSync(storagePath)) {
  console.error('Falta ADMIN_STORAGE_STATE válido');
  process.exit(2);
}
const base = (process.env.ADMIN_BASE_URL || 'http://localhost:3200').replace(/\/$/, '');
// rutas estáticas de (dashboard) embebidas para no depender de /tmp
const ROUTES = [
  '/', '/academy', '/biometric-check', '/cash-shifts', '/catering', '/conciliaciones', '/expenses',
  '/god', '/god/bunzy-connect', '/god/comisiones', '/god/conciliaciones', '/god/economia', '/god/ecosistema',
  '/god/escalado', '/god/gamificacion', '/god/insights', '/god/lifecycle', '/god/rabbit-chair', '/god/ruta',
  '/god/soporte', '/god/tenants', '/god/validacion', '/hardware', '/inventory', '/invoices', '/kitchen',
  '/loyalty', '/marketing', '/marketing/atmosphere', '/marketing/audiences', '/marketing/automations/birthdays',
  '/marketing/behavior', '/marketing/campaigns', '/marketing/mood', '/marketing/qr', '/marketing/rabbit-chair',
  '/marketing/referrals', '/memberships', '/menu', '/menu-boards', '/money', '/niches', '/novedades', '/onboarding',
  '/operations-manual', '/payments', '/perfil-negocio', '/pos/auth', '/pos/link', '/pos/rabbit-chair', '/pricing',
  '/printers', '/purchases', '/ratings', '/recipes', '/refunds', '/reports', '/reports/audit', '/reports/products',
  '/reports/rabbit-chair', '/reservations', '/restaurant-sync', '/restaurants', '/roadmap', '/sandbox', '/settings',
  '/settings/billing', '/settings/bunzy', '/settings/checkin', '/settings/legal', '/settings/recovery',
  '/settings/stripe-callback', '/settings/terminals', '/staff', '/staff/shifts', '/store', '/strategy', '/suppliers',
  '/table-layout', '/waitlist',
];

function findChromium() {
  if (process.env.PLAYWRIGHT_CHROMIUM_PATH) return process.env.PLAYWRIGHT_CHROMIUM_PATH;
  try {
    const cache = path.join(process.env.HOME || '', 'Library/Caches/ms-playwright');
    for (const d of fs.readdirSync(cache).filter((x) => x.startsWith('chromium_headless_shell-')).sort().reverse()) {
      const p = path.join(cache, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell');
      if (fs.existsSync(p)) return p;
    }
  } catch { /* noop */ }
  return undefined;
}

const storage = JSON.parse(fs.readFileSync(storagePath, 'utf8'));
const browser = await chromium.launch({ headless: true, ...(findChromium() ? { executablePath: findChromium() } : {}) });
const report = { generatedAt: new Date().toISOString(), viewports: [], issues: [] };

for (const viewport of viewports) {
  const ctx = await browser.newContext({ viewport, storageState: storage });
  const page = await ctx.newPage();
  const vpReport = { viewport: `${viewport.width}x${viewport.height}`, pages: 0, problems: [] };
  // bloquear peticiones pesadas de telemetría/terceros que no afectan layout
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (/google-analytics|googletagmanager|sentry|hotjar|facebook|doubleclick/.test(u)) return route.abort();
    return route.continue();
  });
  for (const route of ROUTES) {
    const pageErrors = [];
    const onErr = (e) => pageErrors.push(String(e).split('\n')[0].slice(0, 120));
    page.on('pageerror', onErr);
    let status = 0;
    try {
      const res = await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 45000 });
      status = res?.status() || 0;
    } catch { /* timeout/redirect */ }
    await page.waitForTimeout(route.startsWith('/god') ? 1600 : 1200);
    const finalPath = new URL(page.url()).pathname;
    let metrics = { overflow: false, clipped: [], mainOverflow: false };
    try {
      metrics = await page.evaluate(() => {
        const vw = window.innerWidth;
        const main = document.querySelector('.adm-main');
        const mr = main ? main.getBoundingClientRect() : { left: 0, right: vw };
        const hasScrollXAncestor = (el) => {
          let n = el.parentElement;
          while (n && n !== document.body) {
            const s = getComputedStyle(n);
            if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && n.scrollWidth > n.clientWidth + 2) return true;
            n = n.parentElement;
          }
          return false;
        };
        const visible = (el) => {
          const s = getComputedStyle(el);
          if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
          const r = el.getBoundingClientRect();
          return r.width > 1 && r.height > 1;
        };
        const clipped = [];
        const selector = 'a, button, input, select, textarea, [role="button"], h1, h2, table';
        for (const el of document.querySelectorAll(selector)) {
          if (el.closest('.adm-sidebar, .adm-drawer, [role="dialog"], .fixed, [aria-hidden="true"]')) continue;
          if (!visible(el)) continue;
          if (hasScrollXAncestor(el)) continue;
          const r = el.getBoundingClientRect();
          const outsideViewport = r.right > vw + 3 || r.left < -3;
          const outsideMain = main && (r.right > mr.right + 4 || r.left < mr.left - 4);
          if (outsideViewport || outsideMain) {
            const text = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60);
            clipped.push({ tag: el.tagName.toLowerCase(), text, left: Math.round(r.left), right: Math.round(r.right), vw });
            if (clipped.length >= 8) break;
          }
        }
        return {
          overflow: document.documentElement.scrollWidth > vw + 2,
          mainOverflow: main ? main.scrollWidth > main.clientWidth + 2 : false,
          clipped,
        };
      });
    } catch { /* noop */ }
    page.off('pageerror', onErr);
    vpReport.pages++;
    const redirectedBad = finalPath !== route && ['/login', '/onboarding'].includes(finalPath);
    if (status >= 400 || metrics.overflow || metrics.clipped.length > 0 || pageErrors.length > 0 || redirectedBad) {
      const problem = {
        viewport: vpReport.viewport,
        route,
        status,
        finalPath,
        overflow: metrics.overflow,
        clipped: metrics.clipped,
        pageErrors,
      };
      vpReport.problems.push(problem);
      report.issues.push(problem);
    }
  }
  report.viewports.push(vpReport);
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 2));
process.exit(report.issues.length ? 1 : 0);
