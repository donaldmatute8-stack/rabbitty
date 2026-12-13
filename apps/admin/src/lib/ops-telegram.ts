/**
 * ── Canal de alertas por Telegram ───────────────────────────────────────────
 *
 * Usa el bot de Rabbitty (`TELEGRAM_BOT_TOKEN`) y el chat del fundador
 * (`GOD_TELEGRAM_CHAT_ID`). Best-effort: si el token está revocado o falta,
 * devuelve false y el correo sigue siendo el respaldo.
 *
 * `telegramCheck` cachea `getMe` 6 h para no golpear la API en cada ciclo.
 */

const API = "https://api.telegram.org";

/** Bot dedicado de operaciones; el de soporte queda como respaldo. */
function botToken(): string {
  return (
    process.env.RABBITTYOPS_TELEGRAM_BOT_TOKEN ||
    process.env.TELEGRAM_BOT_TOKEN ||
    ""
  );
}

export function telegramConfigured(): boolean {
  return Boolean(botToken() && process.env.GOD_TELEGRAM_CHAT_ID);
}

let cachedCheck: { ok: boolean; detail: string; at: number } | null = null;
let networkFailures = 0;
const CHECK_TTL_MS = 6 * 60 * 60_000;
const FAIL_TTL_MS = 5 * 60_000;

/** ¿El token sigue vivo? Cacheado para no llamar a Telegram cada 15 min. */
export async function telegramCheck(): Promise<{ ok: boolean; detail: string }> {
  if (!telegramConfigured()) return { ok: false, detail: "sin TELEGRAM_BOT_TOKEN o GOD_TELEGRAM_CHAT_ID" };
  if (cachedCheck && Date.now() - cachedCheck.at < (cachedCheck.ok ? CHECK_TTL_MS : FAIL_TTL_MS)) {
    return { ok: cachedCheck.ok, detail: cachedCheck.detail };
  }
  try {
    const res = await fetch(`${API}/bot${botToken()}/getMe`, {
      signal: AbortSignal.timeout(8_000),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string; result?: { username?: string } };
    const ok = Boolean(res.ok && data.ok);
    const detail = ok ? `bot @${data.result?.username ?? "?"}` : data.description ?? `HTTP ${res.status}`;
    networkFailures = 0;
    cachedCheck = { ok, detail, at: Date.now() };
    return { ok, detail };
  } catch (e) {
    networkFailures += 1;
    const detail = e instanceof Error ? e.message.slice(0, 120) : "error de red";
    // Un fallo de red aislado no significa que el canal esté roto: se reintenta.
    const ok = networkFailures < 2;
    cachedCheck = { ok, detail: ok ? `${detail} (transitorio)` : detail, at: Date.now() };
    return { ok, detail: cachedCheck.detail };
  }
}

/** Envía un mensaje al fundador. Devuelve false si no hay canal o falla. */
export async function sendOpsTelegram(text: string): Promise<boolean> {
  if (!telegramConfigured()) {
    console.warn("[ops-telegram] sin token/chat: no se envía");
    return false;
  }
  try {
    const res = await fetch(`${API}/bot${botToken()}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: process.env.GOD_TELEGRAM_CHAT_ID,
        text: text.slice(0, 4000),
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.warn(`[ops-telegram] rechazado: HTTP ${res.status} ${detail.slice(0, 160)}`);
      cachedCheck = { ok: false, detail: `HTTP ${res.status}`, at: Date.now() };
      return false;
    }
    return true;
  } catch (e) {
    console.warn("[ops-telegram] fallo de red:", e instanceof Error ? e.message : e);
    return false;
  }
}
