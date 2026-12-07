import { NextResponse } from 'next/server';
import { db } from '@/db';
import { conversations, messages, ownedBusinesses } from '@/db/schema';
import { restaurantDb } from '@/db/restaurant';
import { branches, orders, restaurants } from '@rabbitty/database-restaurant/schema';
import { withOrderCreate } from '@rabbitty/api/services/orderIntegrity';
import { and, eq, or } from 'drizzle-orm';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { callInternalCommand } from '@/lib/internalPay';
import { resolveTelegramRecipient, notifyChatRecipient, isBusinessOpen } from '@/lib/chat';
import { hasOpenCashShiftForBusiness } from '@/lib/orderingStatus';

/**
 * Respaldo temporal: crea la orden en el POS desde la app si el comando interno
 * no confirma. Misma lógica de siempre (sucursal de producción + withOrderCreate).
 * Se retira cuando el comando tenga historial en producción (corte 11c).
 */
async function createPosOrderLocally(input: {
  businessId: string;
  userId: string;
  orderType: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
  deliveryAddress?: string | null;
  notes: string;
}): Promise<string | null> {
  const branchRows = await restaurantDb
    .select({ id: branches.id, name: branches.name, isActive: branches.isActive })
    .from(branches)
    .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
    .where(eq(restaurants.businessId, input.businessId));
  const activeBranchRows = branchRows.filter((b) => b.isActive !== false);
  const branch =
    activeBranchRows.find((b) => !/sandbox|entrenamiento|prueba|test/i.test(b.name || '')) ??
    activeBranchRows[0] ??
    branchRows[0];
  if (!branch?.id) return null;

  const created = await restaurantDb.transaction(async (tx: any) =>
    withOrderCreate(tx, { actor: { staffId: null, terminalId: null } }, async () => {
      const [row] = await tx
        .insert(orders)
        .values({
          branchId: branch.id,
          customerId: input.userId,
          orderType: input.orderType,
          status: 'PENDING',
          subtotal: 0,
          tax: 0,
          discount: 0,
          tip: 0,
          total: 0,
          notes: input.notes.slice(0, 500),
          deliveryAddress:
            input.orderType === 'DELIVERY'
              ? (input.deliveryAddress || '').trim().slice(0, 300) || null
              : null,
        })
        .returning({ id: orders.id });
      return row;
    }),
  );
  return created?.id ?? null;
}

export async function POST(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const body = (await req.json()) as {
      businessId?: string;
      items?: string;
      notes?: string;
      orderType?: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
      deliveryAddress?: string;
    };

    const businessId = (body.businessId || '').trim();
    const items = (body.items || '').trim();
    if (!businessId || !items) {
      return NextResponse.json({ error: 'Faltan parámetros' }, { status: 400 });
    }

    const business = await db.query.ownedBusinesses.findFirst({ where: eq(ownedBusinesses.id, businessId) });
    if (!business) {
      return NextResponse.json({ error: 'Comercio no encontrado' }, { status: 404 });
    }
    // Fuera de horario el local no recibe pedidos (el chat normal sigue vivo),
    // SALVO que la caja siga abierta: entonces está atendiendo de verdad.
    if (!isBusinessOpen(business)) {
      const stillServing = await hasOpenCashShiftForBusiness(restaurantDb, businessId);
      if (!stillServing) {
        console.warn('[CHAT_ORDER_REJECT]', JSON.stringify({ code: 'CLOSED', businessId }));
        return NextResponse.json(
          {
            code: 'CLOSED',
            error: `El local está cerrado ahora (${business.startTime}–${business.endTime}). Puedes pedir dentro del horario.`,
          },
          { status: 409 },
        );
      }
    }

    let conversation = await db.query.conversations.findFirst({
      where: or(
        and(eq(conversations.participant1, caller.id), eq(conversations.participant2, businessId)),
        and(eq(conversations.participant1, businessId), eq(conversations.participant2, caller.id)),
      ),
    });
    if (!conversation) {
      const [created] = await db
        .insert(conversations)
        .values({ participant1: caller.id, participant2: businessId })
        .returning();
      conversation = created;
    }

    const orderId = `ord-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const itemLines = items
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const summary = `🛒 Pedido Bunzy\n${itemLines.join('\n')}${body.notes ? `\n\n📝 ${body.notes.trim()}` : ''}`;

    // ── Orden real en el POS (comando interno, con respaldo local) ──
    // La creación vive en el API; si el canal no confirma, se usa el alta local
    // (respaldo temporal, igual que el feed en su corte 2). El chat nunca se
    // rompe: el mensaje sigue siendo válido y la orden se carga en el POS.
    const orderType: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' =
      body.orderType === 'DINE_IN' || body.orderType === 'DELIVERY' ? body.orderType : 'TAKEAWAY';
    const orderInput = {
      businessId,
      userId: caller.id,
      orderType,
      deliveryAddress: body.deliveryAddress?.trim().slice(0, 300) ?? null,
      notes: summary.slice(0, 500),
    };
    let posOrderId: string | null = null;
    let posSource: 'command' | 'fallback' | null = null;
    try {
      const result = await callInternalCommand({ kind: 'create-chat-order', ...orderInput }, caller.id);
      const confirmed = result?.status === 200 ? result.body : null;
      if (confirmed?.posOrderId) {
        posOrderId = String(confirmed.posOrderId);
        posSource = 'command';
      } else {
        console.warn('[CHAT ORDER] comando sin confirmar:', result?.status ?? 'sin respuesta');
      }
    } catch (posErr) {
      console.warn('[CHAT ORDER] comando falló:', posErr);
    }
    if (!posOrderId) {
      try {
        posOrderId = await createPosOrderLocally(orderInput);
        posSource = posOrderId ? 'fallback' : null;
      } catch (posErr) {
        console.warn('[CHAT ORDER] respaldo local falló:', posErr);
      }
    }

    const [orderMessage] = await db
      .insert(messages)
      .values({
        conversationId: conversation.id,
        senderId: caller.id,
        content: summary,
        type: 'ORDER',
        metadata: {
          kind: 'ORDER',
          // Si hay orden en POS, el id real habilita el seguimiento.
          orderId: posOrderId || orderId,
          businessId,
          businessName: business.name,
          items: itemLines,
          notes: body.notes?.trim() || undefined,
          status: 'SENT',
        },
      })
      .returning();

    await db
      .update(conversations)
      .set({ lastMessageAt: new Date(), updatedAt: new Date() })
      .where(eq(conversations.id, conversation.id))
      .catch(() => {});

    const recipient = await resolveTelegramRecipient(businessId);
    const sender = await resolveTelegramRecipient(caller.id);
    await notifyChatRecipient({
      recipientUserId: recipient.userId,
      recipientTelegramId: recipient.telegramId,
      senderName: sender.displayName,
      preview: `Nuevo pedido: ${itemLines[0] || 'pedido'}`,
      conversationId: conversation.id,
      businessId,
    });

    return NextResponse.json({
      success: true,
      orderId: posOrderId || orderId,
      posOrderId,
      posSource,
      conversationId: conversation.id,
      message: orderMessage,
    });
  } catch (error) {
    console.error('Chat order error:', error);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
