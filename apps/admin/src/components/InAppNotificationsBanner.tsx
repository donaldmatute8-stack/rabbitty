"use client";

import { trpc } from "../lib/trpc-client";

/**
 * Avisos in-app del usuario autenticado (misma tabla `notifications` que usa
 * la app nativa). Muestra el no leído más reciente y lo marca leído con un clic.
 */
export function InAppNotificationsBanner() {
  const utils = trpc.useUtils();
  const { data } = trpc.inAppNotifications.list.useQuery(undefined, {
    refetchInterval: 60_000,
    retry: false,
  });
  const markRead = trpc.inAppNotifications.markRead.useMutation({
    onSuccess: () => void utils.inAppNotifications.list.invalidate(),
  });

  const unread = (data ?? []).filter((n) => !n.isRead);
  const latest = unread[0];
  if (!latest) return null;

  return (
    <div className="mx-4 mt-4 lg:mx-6 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-white lg:mx-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="m-0 text-sm font-black">{latest.title}</p>
          <p className="m-0 mt-1 whitespace-pre-line text-xs text-gray-200">{latest.message}</p>
        </div>
        <button
          type="button"
          onClick={() => markRead.mutate({ id: latest.id })}
          disabled={markRead.isPending}
          className="shrink-0 rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-bold hover:bg-white/20"
        >
          Entendido
        </button>
      </div>
      {unread.length > 1 && (
        <p className="m-0 mt-2 text-[10px] text-gray-400">Tienes {unread.length - 1} aviso(s) más.</p>
      )}
    </div>
  );
}
