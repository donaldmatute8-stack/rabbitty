#!/usr/bin/env node
/**
 * Smoke CRUD del Portal de Negocio (Playwright, staging local).
 *
 * Uso:
 *   PORTAL_SESSION_TOKEN=<token> [PORTAL_BASE_URL=http://localhost:3100] \
 *     node scripts/portal-crud-smoke.mjs
 *
 * Acciones (no destructivas fuera de staging):
 *  - Ofertas: crea una oferta de prueba y la pausa (deja registro para limpieza).
 *  - Configuración: guarda datos y horario con los valores actuales.
 *  - Clientes: busca un cliente y prueba filtro sin resultados.
 *  - Campañas: si hay una campaña activa, la pausa y la reanuda.
 * Salida JSON; exit 1 si algún paso falla. NO borra datos por sí solo.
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
    for (const d of fs.readdirSync(cache).filter((x) => x.startsWith('chromium_headless_shell-')).sort().reverse()) {
      const p = path.join(cache, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell');
      if (fs.existsSync(p)) return p;
    }
  } catch {}
  return undefined;
}
const browser = await chromium.launch({ headless: true, ...(findChromium() ? { executablePath: findChromium() } : {}) });
const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
await ctx.addInitScript((t) => { try { localStorage.setItem('rabbitty_auth_session_token', t); } catch {} }, token);
const page = await ctx.newPage();
const out = { ok: true, steps: {}, errors: [] };
page.on('pageerror', (e) => out.errors.push(String(e).slice(0, 180)));

async function waitText(re, timeout = 15000) {
  await page.waitForFunction((src) => new RegExp(src).test(document.body.innerText), re.source, { timeout });
}

// 1) Ofertas: crear y pausar
try {
  const title = `Oferta Maestro ${Date.now().toString().slice(-6)}`;
  await page.goto(base + '/business/offers', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(2500);
  await page.getByPlaceholder(/Café de especialidad/i).fill(title);
  const labels = page.locator('label', { hasText: 'Precio en Bunz' }).locator('input');
  await labels.fill('10');
  await page.locator('label', { hasText: 'Unidades' }).locator('input').fill('1');
  await page.locator('label', { hasText: 'Límite por persona' }).locator('input').fill('1');
  await page.getByRole('button', { name: /Publicar oferta/i }).click();
  await waitText(new RegExp(title));
  const card = page.locator('div').filter({ hasText: title }).filter({ has: page.locator('button') }).last();
  await card.getByRole('button', { name: /Activa|Pausada/i }).click();
  await waitText(/Pausada/);
  out.steps.offers = { ok: true, title };
} catch (e) {
  out.ok = false;
  out.steps.offers = { ok: false, error: e.message.slice(0, 200) };
}

// 2) Configuración: guardar datos y horario actuales
try {
  await page.goto(base + '/business/settings', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: /Guardar datos/i }).click();
  await waitText(/Datos del negocio guardados/);
  await page.getByRole('button', { name: /Guardar horario/i }).click();
  await waitText(/Horario actualizado/);
  out.steps.settings = { ok: true };
} catch (e) {
  out.ok = false;
  out.steps.settings = { ok: false, error: e.message.slice(0, 200) };
}

// 3) Clientes: búsqueda
try {
  await page.goto(base + '/business/clients', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(3500);
  const search = page.getByPlaceholder(/Buscar cliente o usuario/i);
  await search.fill('Apple');
  await waitText(/Apple Review/);
  await search.fill('zzz-no-existe-xyz');
  await waitText(/Sin resultados/);
  out.steps.clients = { ok: true };
} catch (e) {
  out.ok = false;
  out.steps.clients = { ok: false, error: e.message.slice(0, 200) };
}

// 4) Campañas: pausar/reanudar si hay una activa
try {
  await page.goto(base + '/business/campaigns', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(2500);
  const pauseBtn = page.getByRole('button', { name: /Pausar campaña/i }).first();
  if (await pauseBtn.count() === 0) {
    out.steps.campaigns = { ok: true, skipped: true, reason: 'sin campañas activas' };
  } else {
    await pauseBtn.click();
    await page.waitForTimeout(1500);
    const resumeBtn = page.getByRole('button', { name: /Reanudar campaña/i }).first();
    await resumeBtn.waitFor({ timeout: 8000 });
    await resumeBtn.click();
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: /Pausar campaña/i }).first().waitFor({ timeout: 8000 });
    out.steps.campaigns = { ok: true, toggled: true };
  }
} catch (e) {
  out.ok = false;
  out.steps.campaigns = { ok: false, error: e.message.slice(0, 200) };
}

out.errors = [...new Set(out.errors)].slice(0, 10);
console.log(JSON.stringify(out, null, 2));
await browser.close();
process.exit(out.ok ? 0 : 1);
