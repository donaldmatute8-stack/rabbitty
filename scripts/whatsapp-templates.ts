/**
 * Crea / lista las plantillas de WhatsApp de Rabbitty en Meta.
 *
 * Uso:
 *   npx tsx scripts/whatsapp-templates.ts list
 *   npx tsx scripts/whatsapp-templates.ts create            # todas
 *   npx tsx scripts/whatsapp-templates.ts create otp        # una por key o nombre
 *
 * Requiere WHATSAPP_ACCESS_TOKEN y WHATSAPP_BUSINESS_ACCOUNT_ID (y opcional
 * WHATSAPP_API_VERSION). Lee también .env y telegram-miniapp/.env.local si
 * existen, sin imprimir valores.
 */
import fs from 'node:fs';
import path from 'node:path';
import { WHATSAPP_TEMPLATES, getWhatsAppTemplate } from '../telegram-miniapp/src/lib/whatsappTemplates';

function loadEnvFile(file: string) {
  if (!fs.existsSync(file)) return;
  for (const rawLine of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const idx = line.indexOf('=');
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key && !(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile(path.resolve('.env'));
loadEnvFile(path.resolve('telegram-miniapp/.env.local'));

const API_VERSION = (process.env.WHATSAPP_API_VERSION || 'v23.0').trim().replace(/^([^v])/, 'v$1');
const token = process.env.WHATSAPP_ACCESS_TOKEN || '';
const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '';

async function createTemplate(keyOrName: string) {
  if (!token || !wabaId) {
    console.error('Faltan WHATSAPP_ACCESS_TOKEN o WHATSAPP_BUSINESS_ACCOUNT_ID');
    process.exitCode = 1;
    return;
  }
  const def = getWhatsAppTemplate(keyOrName);
  if (!def) {
    console.error(`Plantilla no encontrada en el catálogo: ${keyOrName}`);
    process.exitCode = 1;
    return;
  }
  const url = `https://graph.facebook.com/${API_VERSION}/${encodeURIComponent(wabaId)}/message_templates`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: def.name,
      language: def.language,
      category: def.category,
      components: def.components,
    }),
  });
  const data = (await res.json().catch(() => null)) as
    | { id?: string; status?: string; error?: { message?: string; code?: number } }
    | null;
  if (!res.ok) {
    console.log(`✗ ${def.name} [${def.category}] → ${res.status} ${data?.error?.message || 'error'}`);
    return;
  }
  console.log(`✓ ${def.name} [${def.category}/${def.language}] → id=${data?.id || '?'} status=${data?.status || 'PENDING'}`);
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (!cmd || cmd === 'list') {
    console.log(`Catálogo Rabbitty (${WHATSAPP_TEMPLATES.length} plantillas):\n`);
    for (const t of WHATSAPP_TEMPLATES) {
      console.log(`${t.key.padEnd(20)} ${t.name.padEnd(30)} ${t.category.padEnd(15)} ${t.language}  params=${t.bodyParams.length}`);
    }
    console.log('\nCrear: npx tsx scripts/whatsapp-templates.ts create [key|nombre]');
    return;
  }
  if (cmd === 'create') {
    const targets = arg
      ? WHATSAPP_TEMPLATES.filter((t) => t.key === arg || t.name === arg)
      : WHATSAPP_TEMPLATES;
    if (targets.length === 0) {
      console.error(`No hay plantilla para: ${arg}`);
      process.exitCode = 1;
      return;
    }
    for (const t of targets) await createTemplate(t.key);
    return;
  }
  console.error('Uso: npx tsx scripts/whatsapp-templates.ts [list|create [key|nombre]]');
  process.exitCode = 2;
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
