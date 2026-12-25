#!/usr/bin/env node
/**
 * Smoke/auditoría del Portal de Negocio en staging local.
 *
 * Uso:
 *   PORTAL_SESSION_TOKEN=<token webSession staging> [PORTAL_BASE_URL=http://localhost:3100] \
 *     node scripts/portal-smoke.mjs
 *
 * Requisitos: app local corriendo y token de sesión de un dueño/staff con negocio
 * (crear una fila temporal en webSessions; no versionar tokens).
 * Verifica rutas, h1, navegación móvil propia, guards, textos clave,
 * errores de consola/página y métricas básicas de accesibilidad/layout.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const token = process.env.PORTAL_SESSION_TOKEN || '';
const base = (process.env.PORTAL_BASE_URL || 'http://localhost:3100').replace(/\/$/, '');
if (!token) {
  console.error('Falta PORTAL_SESSION_TOKEN');
  process.exit(2);
}

function findChromium() {
  if (process.env.PLAYWRIGHT_CHROMIUM_PATH) return process.env.PLAYWRIGHT_CHROMIUM_PATH;
  try {
    const cache = path.join(process.env.HOME || '', 'Library/Caches/ms-playwright');
    const dirs = fs.readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse();
    for (const d of dirs) {
      const p = path.join(cache, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell');
      if (fs.existsSync(p)) return p;
    }
  } catch { /* usa el default de Playwright */ }
  return undefined;
}

const executablePath = findChromium();
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
await ctx.addInitScript((t) => { try { localStorage.setItem('rabbitty_auth_session_token', t); } catch {} }, token);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`page:${String(e).slice(0, 160)}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console:${m.text().slice(0, 160)}`); });

const routes = [
  '/business',
  '/business/clients',
  '/business/settings',
  '/business/offers',
  '/business/orders',
  '/business/accounting',
  '/business/scan',
  '/business/redemptions',
  '/business/more',
  '/business/campaigns',
  '/business/ledger',
  '/business/reports',
  '/business/pos-shifts',
  '/business/marketplace',
];
const expectedText = {
  '/business': [/Tasa de recompensa/, /Escanear consumo/, /máximo/],
  '/business/clients': [/Clientes/, /Visitas|Aún sin clientes/],
  '/business/settings': [/Datos del negocio/, /Horario de atención/, /PIN de canjes/],
  '/business/offers': [/Tus ofertas|Ofertas/],
  '/business/orders': [/Pedidos/],
  '/business/accounting': [/Contabilidad/],
  '/business/scan': [/Escáner|Puntos y canjes/],
  '/business/redemptions': [/Canjes/],
  '/business/more': [/Más opciones/],
  '/business/campaigns': [/Motor de crecimiento/],
  '/business/ledger': [/Libro Bunz/],
  '/business/reports': [/RABBITTY BUSINESS CERTIFICATION|Cuadre/i],
  '/business/pos-shifts': [/Turnos de empleados|Turnos/],
  '/business/marketplace': [/Marketplace/],
};

const report = { base, routes: {}, guards: {}, nav: {}, a11yFailures: [], failures: [] };

async function measure() {
  return page.evaluate(() => {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const buttons = Array.from(document.querySelectorAll('button, [role="button"], a')).filter(visible);
    const noName = buttons.filter((el) => !((el.textContent || '').trim() || el.getAttribute('aria-label') || el.getAttribute('title'))).length;
    const inputs = Array.from(document.querySelectorAll('input, textarea, select')).filter(visible);
    const unlabeled = inputs.filter((el) => !(el.closest('label') || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || (el.getAttribute('placeholder') || '').trim())).length;
    const smallTargets = buttons.filter((el) => { const r = el.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).length;
    let smallFont = 0; let textEls = 0; let minFont = 999;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (!n.textContent || !n.textContent.trim()) continue;
      const p = n.parentElement;
      if (!p || !visible(p)) continue;
      const fs = parseFloat(getComputedStyle(p).fontSize);
      if (!Number.isFinite(fs)) continue;
      textEls++; if (fs < 12) smallFont++; if (fs < minFont) minFont = fs;
    }
    return {
      h1: document.querySelector('h1')?.textContent?.trim() || '',
      noName, unlabeled, smallTargets,
      smallFontPct: textEls ? Math.round((smallFont / textEls) * 100) : 0,
      minFont,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
}

// Dashboard + nav móvil
await page.goto(base + '/business', { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForTimeout(4500);
report.nav.mobile = await page.locator('nav[aria-label="Navegación del negocio"] button').allTextContents();
report.nav.consumerPresent = await page.locator('nav').filter({ hasText: /^Ra$/ }).count();
if (report.nav.mobile.length !== 5 || report.nav.consumerPresent !== 0) {
  report.failures.push(`nav móvil inválida: ${JSON.stringify(report.nav)}`);
}
if (!(await page.locator('body').innerText()).includes('40% máximo')) {
  report.failures.push('no se muestra el tope 40% máximo en dashboard');
}

for (const route of routes) {
  await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(route === '/business' || route === '/business/clients' ? 3500 : 2000);
  const text = await page.locator('body').innerText();
  const m = await measure();
  report.routes[route] = { ...m, ok: true };
  for (const re of expectedText[route] || []) {
    if (!re.test(text)) report.failures.push(`${route}: falta texto ${re}`);
  }
  if (!m.h1) report.failures.push(`${route}: sin h1`);
  if (m.noName > 0 || m.unlabeled > 0 || m.overflow || m.smallFontPct > 0) {
    report.a11yFailures.push(`${route}: ${JSON.stringify(m)}`);
  }
}

// Guards de rutas condicionales (negocio POS sin services)
for (const route of ['/business/charge', '/business/services', '/business/agenda']) {
  await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(1800);
  const final = page.url().replace(base, '');
  report.guards[route] = final;
  if (final !== '/business') report.failures.push(`guard ${route} terminó en ${final}`);
}

report.errors = [...new Set(errors)].slice(0, 15);
if (report.failures.length > 0) report.failures = [...new Set(report.failures)];
console.log(JSON.stringify(report, null, 2));
await browser.close();
process.exit(report.failures.length > 0 ? 1 : 0);
