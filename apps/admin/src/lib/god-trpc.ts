/**
 * Helper para consultas/mutaciones God por HTTP batch contra `/api/trpc`.
 *
 * La app usa tRPC sin transformer (respuestas `result.data` planas y body
 * `{"0": input}`). Antes varias páginas God duplicaban un helper que esperaba
 * `result.data.json` y enviaba `{"0":{"json":input}}`, por lo que las lecturas
 * devolvían `undefined` y las mutaciones con input fallaban con 400.
 */

type TrpcErrorShape = {
  message?: string;
  json?: { message?: string };
};

type TrpcBatchEntry<T> = {
  result?: { data?: T };
  error?: TrpcErrorShape;
};

function readErrorMessage(error: TrpcErrorShape | undefined, fallback: string) {
  return error?.json?.message ?? error?.message ?? fallback;
}

async function parseBatchResponse<T>(res: Response, proc: string): Promise<T> {
  const payload: unknown = await res.json().catch(() => null);
  const entry = Array.isArray(payload) ? (payload[0] as TrpcBatchEntry<T> | undefined) : undefined;

  if (entry?.error) {
    throw new Error(readErrorMessage(entry.error, `Error en ${proc}`));
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} en ${proc}`);
  }
  return entry?.result?.data as T;
}

export async function godQuery<T>(proc: string, input?: unknown): Promise<T> {
  const encoded = encodeURIComponent(JSON.stringify({ "0": input ?? null }));
  const res = await fetch(`/api/trpc/${proc}?batch=1&input=${encoded}`, { cache: "no-store" });
  return parseBatchResponse<T>(res, proc);
}

export async function godMutation<T>(proc: string, input?: unknown): Promise<T> {
  const res = await fetch(`/api/trpc/${proc}?batch=1`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ "0": input ?? null }),
  });
  return parseBatchResponse<T>(res, proc);
}
