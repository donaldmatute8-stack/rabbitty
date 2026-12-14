/**
 * ── Invitar / contactar ── flujo unificado SIN plugin nativo de contactos.
 *
 * Regla: si la app es nativa, NUNCA se abre WhatsApp Web. Se usa la hoja de
 * compartir del sistema (WhatsApp, Telegram, Mensajes…) con el mensaje y el
 * enlace ya escritos. En web/Telegram se usan los enlaces directos.
 */

import { PlatformBridge } from '@/lib/platform';

const INVITE_TEXT = '¡Qué onda! Únete a Rabbitty: gana Bunz en tus lugares favoritos 🐰';

export interface InviteContext {
  username?: string | null;
  telegramId?: string | null;
  id?: string | null;
}

export function buildInviteLink(ctx: InviteContext): string {
  const code = ctx.username || ctx.telegramId || ctx.id || 'rabbitty';
  return PlatformBridge.getShareableLink(
    `/download?ref=${encodeURIComponent(code)}`,
    `ref_${ctx.telegramId || code}`,
  );
}

/** Mensaje completo: texto + enlace con el código del Rabbitter. */
export function buildInviteMessage(ctx: InviteContext): string {
  return `${INVITE_TEXT} ${buildInviteLink(ctx)}`;
}

/** Copia el mensaje completo (no solo el enlace) al portapapeles. */
export async function copyInvite(ctx: InviteContext): Promise<boolean> {
  const text = buildInviteMessage(ctx);
  try {
    await navigator.clipboard.writeText(text);
    PlatformBridge.hapticFeedback('success');
    return true;
  } catch {
    return false;
  }
}

/** Hoja nativa primero; devuelve false si el usuario canceló o no hay soporte. */
export async function shareInvite(ctx: InviteContext): Promise<boolean> {
  const link = buildInviteLink(ctx);
  try {
    // El enlace va dentro del texto: si se pasa también como `url`, algunas apps
    // lo duplican. El texto ya lo contiene.
    return await PlatformBridge.share({
      title: 'Rabbitty',
      text: buildInviteMessage(ctx),
      dialogTitle: 'Invitar a Rabbitty',
    });
  } catch {
    return false;
  }
}

export function whatsappInviteUrl(ctx: InviteContext, phone?: string): string {
  const text = buildInviteMessage(ctx);
  const digits = (phone || '').replace(/\D/g, '');
  return digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function telegramInviteUrl(ctx: InviteContext): string {
  const link = buildInviteLink(ctx);
  return `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(INVITE_TEXT)}`;
}

/**
 * Abre el canal elegido con el mensaje ya escrito.
 *
 * Nativo: hoja de compartir (evita el navegador y WhatsApp Web).
 * Con teléfono: wa.me directo (para mandar a un contacto concreto).
 * Telegram WebApp: openTelegramLink.
 */
export async function openInviteChannel(
  channel: 'whatsapp' | 'telegram',
  ctx: InviteContext,
  options?: { phone?: string },
): Promise<boolean> {
  PlatformBridge.hapticFeedback('medium');
  const phone = options?.phone?.replace(/\D/g, '') || '';

  // 1) Teléfono concreto: wa.me (abre el chat de ese número).
  if (channel === 'whatsapp' && phone) {
    await PlatformBridge.openExternalUrl(whatsappInviteUrl(ctx, phone));
    return true;
  }

  // 2) App nativa: hoja del sistema. Nunca WhatsApp Web.
  if (PlatformBridge.isNative()) {
    const shared = await shareInvite(ctx);
    if (shared) return true;
  }

  // 3) Telegram dentro de Telegram.
  const tg = (
    window as unknown as { Telegram?: { WebApp?: { openTelegramLink?: (u: string) => void } } }
  ).Telegram?.WebApp;
  if (channel === 'telegram' && tg?.openTelegramLink) {
    tg.openTelegramLink(telegramInviteUrl(ctx));
    return true;
  }

  // 4) Web.
  await PlatformBridge.openExternalUrl(
    channel === 'whatsapp' ? whatsappInviteUrl(ctx) : telegramInviteUrl(ctx),
  );
  return true;
}
