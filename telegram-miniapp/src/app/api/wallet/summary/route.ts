import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/db';
import { ledgerEntries, users } from '@/db/schema';
import { getAuthenticatedUser } from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * ── Resumen real de Bunz (recibidos / salidas / saldo) ──────────────────────
 *
 * El perfil mostraba `users.totalBunzEarned` y `users.totalBunzSpent`, que son
 * la caché de saldo (correcta para gastar) pero NO coinciden con el historial
 * que ve el usuario: un reembolso entra al ledger como crédito y la caché lo
 * modela bajando "salidas". Resultado: "Recibidos 29 / Salidas 10" cuando el
 * historial sumaba 30 / 11.
 *
 * Aquí se devuelve el bruto contable del ledger (sandbox fuera), el mismo que
 * alimenta `/api/history`. Si el usuario es legacy y no tiene ledger, se cae a
 * la caché de `users` (nunca se inventa cero).
 */
export async function GET(req: NextRequest) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'No autenticado' }, { status: 401 });
    }

    // El ledger usa `usr_<uuid>` en el motor nuevo y el UUID crudo en el legacy.
    const subjects = [`usr_${caller.id}`, caller.id];

    const [credits] = await db
      .select({ total: sql<number>`COALESCE(SUM(${ledgerEntries.amount}), 0)` })
      .from(ledgerEntries)
      .where(
        and(
          inArray(ledgerEntries.payeeSubjectId, subjects),
          eq(ledgerEntries.sandbox, false),
        ),
      );

    const [debits] = await db
      .select({ total: sql<number>`COALESCE(SUM(${ledgerEntries.amount}), 0)` })
      .from(ledgerEntries)
      .where(
        and(
          inArray(ledgerEntries.payerSubjectId, subjects),
          eq(ledgerEntries.sandbox, false),
        ),
      );

    let earned = Math.round(Number(credits?.total ?? 0));
    let spent = Math.round(Number(debits?.total ?? 0));
    let source: 'ledger' | 'cache' = 'ledger';

    if (earned === 0 && spent === 0) {
      const [cached] = await db
        .select({
          earned: users.totalBunzEarned,
          spent: users.totalBunzSpent,
        })
        .from(users)
        .where(eq(users.id, caller.id))
        .limit(1);
      earned = Math.round(Number(cached?.earned ?? 0));
      spent = Math.round(Number(cached?.spent ?? 0));
      source = 'cache';
    }

    return NextResponse.json({
      success: true,
      earned,
      spent,
      balance: Math.max(0, earned - spent),
      source,
    });
  } catch (error) {
    console.error('[WALLET_SUMMARY]', error);
    return NextResponse.json(
      { success: false, error: 'No pudimos calcular tu resumen.' },
      { status: 500 },
    );
  }
}
