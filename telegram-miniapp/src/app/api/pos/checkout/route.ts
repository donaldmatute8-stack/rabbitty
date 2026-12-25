import { NextResponse } from 'next/server';
import { restaurantDb } from '@/db/restaurant';
import { orders, orderItems, orderEvents, tables, tableSessions, payments, branches, restaurants, menuItems, cashShifts } from '@rabbitty/database-restaurant/schema';
import { eq, and, desc, sql, inArray } from 'drizzle-orm';
import { checkStockForItems, deductOrderInventory } from '@rabbitty/api/services/inventoryDeduction';
import { quoteDelivery } from '@rabbitty/api/services/deliveryQuote';
import { computePlatformCommission } from '@rabbitty/api/services/platformCommission';
import { db } from '@/db';
import { users, ownedBusinesses } from '@/db/schema';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveOrderingStatus } from '@/lib/orderingStatus';
import { resolveLedgerSandbox } from '@/lib/ledgerSandbox';
import { recordLedgerTransaction, findLedgerEntry } from '@/lib/ledgerHelper';
import { describeError } from '@/lib/errors';
import { shadowCompareCheckout, type ShadowStatus } from '@/lib/checkoutShadow';
import { callInternalCommand } from '@/lib/internalPay';
import {
  r2,
  normalizeDeliveryAddress,
  computeOrderTotals,
  computeAccumulatedTotals,
} from '@rabbitty/api/services/checkoutMath';

// Los cálculos viven en `@rabbitty/api/services/checkoutMath` y están fijados
// por pruebas de equivalencia: no se cambia el redondeo del dinero.

// H-ORDER-LOCAL: el cliente del perfil afiliado manda el id del NEGOCIO
// (ownedBusinesses.id) en `branchId` — NO es un branches.id, y el INSERT en
// orders reventaba con FK (error "Failed query: insert into \"orders\""
// llegando crudo al usuario). Resolvemos ambos casos: branch id directo, o
// business id → restaurante → sucursal.
async function resolveBranchId(branchOrBusinessId: string): Promise<string | null> {
  const [byId] = await restaurantDb
    .select({ id: branches.id })
    .from(branches)
    .where(eq(branches.id, branchOrBusinessId))
    .limit(1);
  if (byId) return byId.id;
  // Un negocio puede tener varias sucursales (incluida Sandbox/Entrenamiento).
  // El pedido debe caer en la de PRODUCCIÓN activa, no en la de pruebas.
  const byBusiness = await restaurantDb
    .select({ id: branches.id, name: branches.name, isActive: branches.isActive })
    .from(branches)
    .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
    .where(eq(restaurants.businessId, branchOrBusinessId));
  if (byBusiness.length === 0) return null;
  const activeBranches = byBusiness.filter((b) => b.isActive !== false);
  const production =
    activeBranches.find((b) => !/sandbox|entrenamiento|prueba|test/i.test(b.name || '')) ??
    activeBranches[0] ??
    byBusiness[0];
  return production?.id ?? null;
}

/**
 * Puerta de pedidos: horario + caja, con la MISMA regla que ve el cliente en
 * `/api/business/[id]`. `canOrder` puede ser true aunque el horario esté
 * cerrado si la caja sigue abierta (el local está atendiendo).
 */
async function orderGate(branchId: string) {
  const [biz] = await restaurantDb
    .select({ businessId: restaurants.businessId })
    .from(branches)
    .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
    .where(eq(branches.id, branchId))
    .limit(1);
  if (!biz?.businessId) return null;
  const [owner] = await db
    .select({
      activeDays: ownedBusinesses.activeDays,
      startTime: ownedBusinesses.startTime,
      endTime: ownedBusinesses.endTime,
      timezone: ownedBusinesses.timezone,
      participationModel: ownedBusinesses.participationModel,
    })
    .from(ownedBusinesses)
    .where(eq(ownedBusinesses.id, biz.businessId))
    .limit(1);
  if (!owner) return null;

  const gate = await resolveOrderingStatus(restaurantDb, {
    branchId,
    activeDays: owner.activeDays,
    startTime: owner.startTime,
    endTime: owner.endTime,
    timezone: owner.timezone,
  });

  // Un negocio LITE no tiene POS ni KDS: si aceptara pedidos, nadie los vería.
  // Se corta en el servidor, no solo en la UI.
  if (owner.participationModel === 'LITE') {
    return {
      ...gate,
      canOrder: false,
      state: 'CLOSED' as const,
      scheduleOpen: false,
      cashShiftOpen: false,
      message: 'Este negocio no recibe pedidos desde la app; puedes canjear sus Bunz en el local.',
      tone: 'info' as const,
      nextOpenLabel: null,
    };
  }

  return gate;
}

/** Rechazo con código estable + log para diagnóstico (sin datos del cliente). */
function reject(input: {
  code: string;
  message: string;
  status: number;
  branchId?: string | null;
  businessId?: string | null;
  detail?: Record<string, unknown>;
}) {
  console.warn('[POS_CHECKOUT_REJECT]', JSON.stringify({
    code: input.code,
    branchId: input.branchId ?? null,
    businessId: input.businessId ?? null,
    at: new Date().toISOString(),
    ...input.detail,
  }));
  return NextResponse.json(
    { success: false, code: input.code, error: input.message },
    { status: input.status },
  );
}

export async function POST(req: Request) {
  try {    const body = await req.json();
    const {
      tableId,
      items,
      paymentMethod,
      tip = 0,
      existingOrderId,
      splitPaymentAmount,
      orderType: requestedOrderType,
      deliveryAddress,
      deliveryAddressData,
    } = body;

    // Traza de entrada: si un pedido no aparece en el POS, este log dice si la
    // petición llegó siquiera y con qué forma (sin datos del cliente).
    console.info('[POS_CHECKOUT_START]', JSON.stringify({
      hasTable: Boolean(tableId),
      branchRef: typeof body.branchId === 'string' ? body.branchId.slice(0, 40) : null,
      items: Array.isArray(items) ? items.length : 0,
      paymentMethod: paymentMethod ?? null,
      orderType: requestedOrderType ?? null,
      at: new Date().toISOString(),
    }));

    // ── Tienda: qué se está comprando ──
    // Un producto de tienda (`kind = PRODUCT`) usa el mismo carrito y la misma
    // orden que un platillo, pero puede exigir envío y tener tope por pedido.
    // Se consulta UNA vez, antes de decidir el tipo de entrega.
    const rawItems = Array.isArray(items) ? (items as Array<{ id: string; quantity: number }>) : [];
    const itemIds = [...new Set(rawItems.map((i) => i?.id).filter(Boolean))];
    const catalogRows = itemIds.length
      ? await restaurantDb
          .select({
            id: menuItems.id,
            name: menuItems.name,
            kind: menuItems.kind,
            requiresShipping: menuItems.requiresShipping,
            maxPerOrder: menuItems.maxPerOrder,
          })
          .from(menuItems)
          .where(inArray(menuItems.id, itemIds))
      : [];
    const catalogById = new Map(catalogRows.map((row) => [row.id, row]));
    const shippingRequired = catalogRows.some((row) => row.requiresShipping);

    // Tope por pedido (stock limitado / preventa)
    for (const line of rawItems) {
      const meta = catalogById.get(line.id);
      if (meta?.maxPerOrder && Number(line.quantity) > meta.maxPerOrder) {
        return reject({
          code: 'MAX_PER_ORDER',
          message: `Solo puedes llevar ${meta.maxPerOrder} de ${meta.name} por pedido.`,
          status: 409,
        });
      }
    }

    // Domicilio / recoger / mesa: el POS necesita distinguirlo para prometer
    // tiempo de entrega y asignar repartidor.
    // Si el pedido trae productos que se envían, no puede ser "para llevar"
    // implícito: o se envía (con dirección) o el cliente elige recoger, que en
    // operación es el mismo TAKEAWAY de siempre (no se inventa otro enum).
    const resolvedOrderType =
      tableId
        ? 'DINE_IN'
        : requestedOrderType === 'DELIVERY'
          ? 'DELIVERY'
          : shippingRequired
            ? 'DELIVERY'
            : 'TAKEAWAY';
    const addressResult =
      resolvedOrderType === 'DELIVERY'
        ? normalizeDeliveryAddress(
            deliveryAddressData,
            typeof deliveryAddress === 'string' ? deliveryAddress : undefined,
          )
        : null;
    // Sin dirección válida no se puede entregar: se rechaza acá, no en el POS
    // cuando ya prometimos tiempo de entrega.
    if (resolvedOrderType === 'DELIVERY' && !addressResult) {
      return reject({
        code: 'NO_ADDRESS',
        message: 'Falta la dirección de entrega (calle, ciudad, estado y CP) para el pedido a domicilio.',
        status: 400,
      });
    }
    const normalizedAddress = addressResult?.text ?? null;
    const normalizedAddressData = addressResult?.data ?? null;

    // Si pasaron existingOrderId, es un Split Bill.
    // Si no, es una orden nueva. La mesa es opcional si hay usuario
    // autenticado: puede pedir "producto solo" y el POS le asigna mesa.
    // Autenticación best-effort: el comensal de la app envía headers; los
    // códigos QR externos (sin sesión) siguen funcionando como anónimos.
    const caller = await getAuthenticatedUser(req).catch(() => null);
    // P0-5: no crear orden para un pago con Bunz sin sesión
    if (paymentMethod === 'BUNZ' && !caller) {
      return reject({ code: 'NEED_SESSION', message: 'Inicia sesión para pagar con Bunz', status: 401 });
    }
    if (!existingOrderId && (!items || items.length === 0)) {
      return reject({ code: 'EMPTY_CART', message: 'El carrito está vacío.', status: 400 });
    }
    if (!existingOrderId && !tableId && !caller) {
      return reject({
        code: 'NEED_SESSION',
        message:
          'No pudimos identificarte en la app. Vuelve a abrir Rabbitty e inténtalo de nuevo, o pide desde la mesa escaneando su QR.',
        status: 401,
      });
    }

    // ── Idempotencia del pedido desde la app ──
    // El cliente manda una clave por confirmación; un reintento (red lenta,
    // doble toque o timeout) NO crea otra orden ni duplica platillos.
    const rawIdempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
    const scopedKey =
      caller && rawIdempotencyKey.length >= 8 && rawIdempotencyKey.length <= 120
        ? `app_${caller.id}_${rawIdempotencyKey}`
        : null;
    if (scopedKey) {
      const [prior] = await restaurantDb
        .select({ id: orders.id, status: orders.status })
        .from(orders)
        .where(eq(orders.idempotencyKey, scopedKey))
        .limit(1);
      if (prior?.id) {
        const alreadyPaid = prior.status === 'PAID' || prior.status === 'COMPLETED';
        // Bunz se cobra DENTRO de este endpoint: si el primer intento creó la
        // orden pero el débito falló, un reintento NO puede responder "éxito"
        // (el cliente creería que pagó). Se le manda a completar el pago.
        if (!alreadyPaid && paymentMethod === 'BUNZ') {
          return NextResponse.json(
            {
              success: false,
              code: 'PAYMENT_PENDING',
              error: 'Tu pedido ya está creado pero el pago con Bunz no se completó. Completa el pago desde tu cuenta.',
              orderId: prior.id,
            },
            { status: 409 },
          );
        }
        if (alreadyPaid || prior.status === 'PENDING_PAYMENT' || prior.status === 'PENDING') {
          return NextResponse.json({
            success: true,
            orderId: prior.id,
            deliveryFee: 0,
            deliveryFeeSource: 'idempotent',
          });
        }
        return reject({
          code: 'ORDER_NOT_REUSABLE',
          message: 'El pedido anterior ya no está disponible. Vuelve a intentarlo.',
          status: 409,
        });
      }
    }

    let targetOrderId = existingOrderId;
    let totalToPay = splitPaymentAmount;
    let shadowResult: ShadowStatus = 'skipped';
    let checkoutCreate: 'command' | 'local' = 'local';
    // Envío del pedido (0 fuera de domicilio). Vive aquí para poder devolverlo
    // al cliente y para el ticket.
    let deliveryFee = 0;
    let deliveryQuoteSource: string | null = null;
    const totalTip = Number(tip) || 0;

    if (!existingOrderId) {
      // Mesa opcional: si no hay tableId, la order se crea "sin mesa"
      // (branchId viene del perfil afiliado; el POS la vincula después).
      let table: typeof tables.$inferSelect | undefined | null = null;
      if (tableId) {
        [table] = await restaurantDb.select().from(tables).where(eq(tables.id, tableId));
        if (!table) return reject({ code: 'TABLE_NOT_FOUND', message: 'Mesa no válida', status: 404 });
      }
      const rawBranchRef = table?.branchId || body.branchId || null;
      const orderBranchId = rawBranchRef ? await resolveBranchId(String(rawBranchRef)) : null;
      if (!orderBranchId) {
        return reject({
          code: 'NO_BRANCH',
          message: 'Aún no hay sucursal configurada para este negocio en el sistema del local. Avisa al comercio.',
          status: 422,
        });
      }

      // Pedidos sin mesa: horario + caja. Si el local está cerrado se rechaza
      // ANTES de crear nada y con el motivo exacto, para que la app lo muestre
      // (el Rabbitter no arma un pedido que nunca va a entrar).
      if (!tableId) {
        const gate = await orderGate(orderBranchId);
        if (gate && !gate.canOrder) {
          return reject({
            code: 'CLOSED',
            message: gate.message ?? 'El local está cerrado ahora.',
            status: 409,
            branchId: orderBranchId,
            detail: {
              state: gate.state,
              scheduleOpen: gate.scheduleOpen,
              cashShiftOpen: gate.cashShiftOpen,
              nextOpenLabel: gate.nextOpenLabel,
            },
          });
        }
      }

      interface OrderItemInput {
        id: string;
        price: number;
        quantity: number;
        notes?: string | null;
      }
      const typedItems = items as OrderItemInput[];
      const grandTotal = typedItems.reduce((sum: number, item: OrderItemInput) => sum + (item.price * item.quantity), 0);
      // P0: un pedido sin monto no debe nacer (evita tabs "Desde la App" en $0
      // que luego bloquean/confunden el cobro en el POS).
      if (!(grandTotal > 0)) {
        return reject({
          code: 'ZERO_TOTAL',
          message: 'El pedido no tiene monto. Agrega productos con precio.',
          status: 400,
          branchId: orderBranchId,
        });
      }

      // Config del restaurante que se necesita en el pedido: envío y comisión.
      const [restCfg] = await restaurantDb
        .select({
          deliveryConfig: restaurants.deliveryConfig,
          platformCommission: restaurants.platformCommission,
          // Sombra activa solo en negocios sandbox (banco de pruebas): los
          // pedidos reales no pagan latencia extra.
          sandbox: ownedBusinesses.sandbox,
        })
        .from(branches)
        .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
        // leftJoin: un restaurante sin businessId no debe perder su config de envío.
        .leftJoin(ownedBusinesses, eq(ownedBusinesses.id, restaurants.businessId))
        .where(eq(branches.id, orderBranchId))
        .limit(1);

      // ── Envío: se cotiza en el servidor, nunca se confía en el cliente ──
      // Sólo para pedidos a domicilio. La misma función alimenta la cotización
      // que ve el cliente en el carrito, así que el monto no cambia al confirmar.
      if (resolvedOrderType === 'DELIVERY') {
        const [restRow] = await restaurantDb
          .select({ deliveryConfig: restaurants.deliveryConfig })
          .from(branches)
          .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
          .where(eq(branches.id, orderBranchId))
          .limit(1);
        const quote = await quoteDelivery({
          config: restRow?.deliveryConfig ?? null,
          subtotal: grandTotal,
          dropoff: (normalizedAddressData as Record<string, unknown> | null) ?? null,
        });
        deliveryFee = quote.fee;
        deliveryQuoteSource = quote.source;
      }

      // ── Tienda: stock real antes de cobrar ──
      // El POS puede vender de más y avisar; la app NO: el cliente paga y se
      // queda sin producto. Sólo se bloquea lo que el comercio cuenta
      // (insumos con fila de inventario); un platillo sin receta pasa igual.
      const shortages = await checkStockForItems(
        restaurantDb,
        typedItems.map((item) => ({ menuItemId: item.id, quantity: item.quantity })),
      );
      if (shortages.length > 0) {
        const detail = shortages
          .map((s) => `${s.name} (quedan ${s.available})`)
          .join(', ');
        return reject({
          code: 'NO_STOCK',
          message: `Sin stock para completar el pedido: ${detail}.`,
          status: 409,
          branchId: orderBranchId,
        });
      }

      // ── Fase C: ACUMULAR en el Tab abierto del PROPIO Rabbitter ──
      // Si reclamo la mesa (table_session OPEN con mi customerId) y hay una
      // comanda PENDING en ella, los nuevos platillos se SUMAN a ESA orden
      // (un solo tab por mesa) — sin crear órdenes separadas.
      let accumulatedOrderId: string | null = null;
      let accumulatedOrderVersion = 0;
      if (caller && tableId) {
        try {
          const [ownSession] = await restaurantDb
            .select()
            .from(tableSessions)
            .where(and(eq(tableSessions.tableId, tableId), eq(tableSessions.status, 'OPEN')))
            .limit(1);
          if (ownSession && ownSession.customerId === caller.id) {
            const [pendingOrder] = await restaurantDb
              .select()
              .from(orders)
              .where(and(eq(orders.tableId, tableId), eq(orders.status, 'PENDING')))
              .orderBy(desc(orders.createdAt))
              .limit(1);
            if (pendingOrder) {
              accumulatedOrderId = pendingOrder.id;
              accumulatedOrderVersion = Number(pendingOrder.version ?? 0);
            }
          }
        } catch (tabErr) {
          console.warn('[POS_CHECKOUT] detección de tab falló, se crea orden nueva:', tabErr);
        }
      }

      if (accumulatedOrderId) {
        // Si esta confirmación ya se aplicó a la comanda, no se repiten los
        // platillos (el evento con la misma clave es el candado).
        if (scopedKey) {
          const [dup] = await restaurantDb
            .select({ id: orderEvents.id })
            .from(orderEvents)
            .where(eq(orderEvents.idempotencyKey, scopedKey))
            .limit(1);
          if (dup?.id) {
            const [dupOrder] = await restaurantDb
              .select({ status: orders.status })
              .from(orders)
              .where(eq(orders.id, accumulatedOrderId))
              .limit(1);
            const alreadyPaid = dupOrder?.status === 'PAID' || dupOrder?.status === 'COMPLETED';
            // Mismo criterio que la orden nueva: si el cobro Bunz no se
            // completó, no se responde "éxito".
            if (!alreadyPaid && paymentMethod === 'BUNZ') {
              return NextResponse.json(
                {
                  success: false,
                  code: 'PAYMENT_PENDING',
                  error: 'Tu pedido ya está en la comanda pero el pago con Bunz no se completó. Completa el pago desde tu cuenta.',
                  orderId: accumulatedOrderId,
                },
                { status: 409 },
              );
            }
            return NextResponse.json({
              success: true,
              orderId: accumulatedOrderId,
              deliveryFee,
              deliveryFeeSource: 'idempotent',
            });
          }
        }

        const orderItemsData = typedItems.map((i) => ({
          orderId: accumulatedOrderId,
          menuItemId: i.id,
          quantity: i.quantity,
          unitPrice: i.price,
          totalPrice: r2(i.price * i.quantity),
          notes: i.notes || null,
        }));
        await restaurantDb.insert(orderItems).values(orderItemsData);

        // Recalcular totales desde order_items (fuente de verdad)
        const allItems = await restaurantDb.select().from(orderItems).where(eq(orderItems.orderId, accumulatedOrderId!));
        const itemsSum = r2(allItems.reduce((s: number, it: any) => s + Number(it.totalPrice || 0), 0));
        const accumulatedTotals = computeAccumulatedTotals(itemsSum);
        await restaurantDb
          .update(orders)
          .set({
            subtotal: accumulatedTotals.subtotal,
            tax: accumulatedTotals.tax,
            total: accumulatedTotals.total,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, accumulatedOrderId!));

        targetOrderId = accumulatedOrderId;
        totalToPay = accumulatedTotals.total;

        // Candado de idempotencia: si dos peticiones con la misma clave
        // llegaran a la vez, la segunda choca con el índice único del evento.
        if (scopedKey) {
          await restaurantDb
            .insert(orderEvents)
            .values({
              orderId: accumulatedOrderId,
              type: 'APP_ITEMS_APPENDED',
              versionBefore: accumulatedOrderVersion,
              versionAfter: accumulatedOrderVersion,
              idempotencyKey: scopedKey,
              payload: { source: 'app_checkout', items: typedItems.length },
            })
            .onConflictDoNothing();
        }

        // Notificar al staff: la mesa siguió pidiendo
        try {
          const { sendEcosystemNotification } = await import('@/lib/push/notify');
          let customerName = 'Cliente en Mesa';
          if (caller?.id) {
            const u = await db.query.users.findFirst({ where: eq(users.id, caller.id) });
            if (u) customerName = `${u.firstName || 'Cliente'} ${u.lastName || ''}`.trim();
          }
          const [tbl] = await restaurantDb.select({ number: tables.number }).from(tables).where(eq(tables.id, tableId));
          const [orderRow] = await restaurantDb.select({
            branchId: orders.branchId,
          }).from(orders).where(eq(orders.id, accumulatedOrderId!));
          if (orderRow?.branchId) {
            const [brRow] = await restaurantDb.select({ restaurantId: branches.restaurantId }).from(branches).where(eq(branches.id, orderRow.branchId));
            if (brRow) {
              const [rest] = await restaurantDb.select({ businessId: restaurants.businessId }).from(restaurants).where(eq(restaurants.id, brRow.restaurantId));
              if (rest?.businessId) {
                const biz = await db.query.ownedBusinesses.findFirst({ where: eq(ownedBusinesses.id, rest.businessId) });
                if (biz?.ownerId) {
                  await sendEcosystemNotification({
                    userId: biz.ownerId,
                    title: `🍽️ Mesa #${tbl?.number ?? '?'} agregó platillos`,
                    message: `${customerName} añadió ${typedItems.length} platillo(s) a su comanda (total $${grandTotal} MXN).`,
                    type: 'SYSTEM',
                    route: '/business-dashboard',
                    threadId: 'table_orders',
                  });
                }
              }
            }
          }
        } catch (notifErr) {
          console.warn('Could not send tab addition notification:', notifErr);
        }
      } else {
      // 1. Guardar la orden en la BD con estado PENDING
      const orderTotals = computeOrderTotals({
        itemsTotal: grandTotal,
        tip: totalTip,
        deliveryFee,
      });
      // Comisión congelada: se calcula una vez para insertarla y para la sombra.
      const orderCommission = computePlatformCommission({
        grossCents: Math.round(orderTotals.total * 100),
        // Un pago con Bunz cubre el pedido completo al crearse; el resto de
        // métodos deja la base completa (se ajusta al cobrar en el POS).
        bunzCents: paymentMethod === 'BUNZ' ? Math.round(orderTotals.total * 100) : 0,
        fromApp: true,
        config: restCfg?.platformCommission as Parameters<typeof computePlatformCommission>[0]['config'],
      });
      let newOrder: typeof orders.$inferSelect | undefined;
      let orderCreatedByCommand = false;

      // Inversión: el API crea la orden y los ítems para pedidos con sesión.
      // Los pedidos anónimos (QR de mesa sin sesión) siguen con el alta local,
      // y si el comando no confirma, también se usa el alta local (respaldo).
      if (caller) {
        try {
          const remote = await callInternalCommand(
            {
              kind: 'create-checkout-order',
              branchId: orderBranchId,
              tableId: tableId || null,
              items: typedItems.map((i) => ({
                id: i.id,
                price: i.price,
                quantity: i.quantity,
                notes: i.notes ?? null,
              })),
              orderType: resolvedOrderType,
              deliveryAddress: normalizedAddress,
              deliveryAddressData: normalizedAddressData,
              tip: totalTip,
              deliveryFee,
              paymentMethod: String(paymentMethod || 'CASH'),
              idempotencyKey: scopedKey,
            },
            caller.id,
            8000,
          );
          const confirmed = remote?.status === 200 ? remote.body : null;
          if (confirmed?.orderId) {
            newOrder = { id: String(confirmed.orderId) } as typeof orders.$inferSelect;
            orderCreatedByCommand = true;
            checkoutCreate = 'command';

            // Defensa: el total del API debe coincidir con el cálculo local.
            // Si difiere, se registra con cifras (sin PII); la orden ya existe.
            const remoteTotal = Number(confirmed.total);
            if (Number.isFinite(remoteTotal) && Math.abs(remoteTotal - orderTotals.total) > 0.01) {
              console.error('[CHECKOUT_COMMAND_MISMATCH]', JSON.stringify({
                local: orderTotals.total,
                remote: remoteTotal,
                subtotalRemote: confirmed.subtotal,
                taxRemote: confirmed.tax,
              }));
            }
          } else {
            console.warn('[CHECKOUT_COMMAND] sin confirmación, se usa el alta local:', remote?.status ?? 'sin respuesta');
          }
        } catch (cmdErr) {
          console.warn('[CHECKOUT_COMMAND] falló, se usa el alta local:', cmdErr);
        }
      }

      if (!orderCreatedByCommand) {
      try {
      [newOrder] = await restaurantDb.insert(orders).values({
        branchId: orderBranchId,
        tableId: tableId || null,
        subtotal: orderTotals.subtotal,
        tax: orderTotals.tax,
        tip: totalTip,
        deliveryFee,
        total: orderTotals.total,
        // Canal del pedido: el POS filtra reportes por canal (POS/APP/…).
        channel: "APP",
        // Comisión de plataforma congelada al vender (calculada arriba).
        commissionBaseCents: orderCommission.baseCents,
        commissionPct: orderCommission.pct,
        commissionCents: orderCommission.cents,
        // P0-5: BUNZ se marca PAID solo después del débito verificado
        status: 'PENDING_PAYMENT',
        orderType: resolvedOrderType,
        deliveryAddress: normalizedAddress,
        deliveryAddressData: normalizedAddressData,
        // Clave de idempotencia del cliente (única): un reintento devuelve
        // esta misma orden en lugar de crear otra.
        idempotencyKey: scopedKey,
      }).returning();
      } catch (insertErr) {
        // Carrera: otra petición con la misma clave ganó el insert.
        if (scopedKey && describeError(insertErr).includes('23505')) {
          const [prior] = await restaurantDb
            .select({ id: orders.id })
            .from(orders)
            .where(eq(orders.idempotencyKey, scopedKey))
            .limit(1);
          if (prior?.id) {
            return NextResponse.json({
              success: true,
              orderId: prior.id,
              deliveryFee: 0,
              deliveryFeeSource: 'idempotent',
            });
          }
        }
        throw insertErr;
      }
      }
      if (!newOrder) throw new Error('No se pudo crear la orden en base de datos');

      if (!orderCreatedByCommand) {
      // Fase C: identificar al comensal en la orden (para POS/cuenta/cashback)
      if (caller) {
        await restaurantDb.update(orders).set({ customerId: caller.id }).where(eq(orders.id, newOrder.id));
      }

      // Sombra: el API recalcula totales y comisión (sin escribir) y se comparan.
      // No altera el pedido; el resultado solo viaja como diagnóstico. Se limita
      // a sandbox para no añadir latencia a los pedidos reales.
      if (caller && restCfg?.sandbox === true) {
        shadowResult = await shadowCompareCheckout({
          userId: caller.id,
          branchId: orderBranchId,
          itemsTotal: grandTotal,
          tip: totalTip,
          deliveryFee,
          paymentMethod: String(paymentMethod || 'CASH'),
          local: {
            subtotal: orderTotals.subtotal,
            tax: orderTotals.tax,
            total: orderTotals.total,
            commissionCents: orderCommission.cents,
          },
        });
      }

      // 2. Guardar los items
      const orderItemsData = typedItems.map((i: OrderItemInput) => ({
        orderId: newOrder.id,
        menuItemId: i.id,
        quantity: i.quantity,
        unitPrice: i.price,
        totalPrice: i.price * i.quantity,
        notes: i.notes || null,
      }));
      await restaurantDb.insert(orderItems).values(orderItemsData);
      } else {
        // El comando ya insertó los ítems y vinculó al comensal.
        shadowResult = 'ok';
      }

      // 3. Notificar al sistema del restaurante (POS / KDS)
      try {
        const { sendEcosystemNotification } = await import('@/lib/push/notify');
        const caller = await getAuthenticatedUser(req).catch(() => null);
        let customerName = 'Cliente en Mesa';
        if (caller?.id) {
          const u = await db.query.users.findFirst({ where: eq(users.id, caller.id) });
          if (u) {
            customerName = `${u.firstName || 'Cliente'} ${u.lastName || ''}`.trim();
          }
        }
        
        // Buscar el dueño o branch para emitir la alerta
        const branchRowId = table?.branchId || orderBranchId;
        const [branch] = branchRowId ? await restaurantDb.select().from(branches).where(eq(branches.id, branchRowId)) : [];
        if (branch) {
          const [rest] = await restaurantDb.select().from(restaurants).where(eq(restaurants.id, branch.restaurantId));
          if (rest && rest.businessId) {
            const biz = await db.query.ownedBusinesses.findFirst({ where: eq(ownedBusinesses.id, rest.businessId) });
            if (biz?.ownerId) {
              await sendEcosystemNotification({
                userId: biz.ownerId,
                title: table
                  ? `🍽️ Nueva Comanda - Mesa #${table.number}`
                  : '🛍️ Pedido pendiente de pago — Para Llevar / Domicilio',
                message: table
                  ? `${customerName} ordenó ${typedItems.length} platillo(s) ($${grandTotal} MXN).`
                  : `${customerName} ordenó ${typedItems.length} platillo(s) ($${grandTotal} MXN). Está en el POS → pestaña APP como "Por cobrar"; la cocina arranca al cobrar.`,
                type: 'SYSTEM',
                // El operador vive en el POS: la notificación debe abrirlo, no el
                // dashboard (antes caía en /business-dashboard y se perdía).
                route: '/pos',
                threadId: 'table_orders',
              });
            }
          }
        }
      } catch (notifErr) {
        console.warn('Could not send table order notification:', notifErr);
      }

        targetOrderId = newOrder.id;
        // El envío forma parte de lo que se cobra (Bunz/efectivo) y del ticket.
        totalToPay = orderTotals.total;
        if (deliveryFee === 0 && deliveryQuoteSource === 'UNCONFIGURED') {
          // Sin config de envío no se cobra, pero queda rastro para que el
          // comercio lo configure en vez de absorber el costo en silencio.
          console.warn('[POS_CHECKOUT] envío sin configurar para la sucursal', orderBranchId);
        }
      }
    } else {
      // Split payment logic
      const [existingOrder] = await restaurantDb.select().from(orders).where(eq(orders.id, existingOrderId));
      if (!existingOrder) return NextResponse.json({ success: false, error: 'Orden no encontrada' }, { status: 404 });
      
      // Update tip in the global order if they added any
      if (totalTip > 0) {
        await restaurantDb.update(orders).set({
          tip: existingOrder.tip + totalTip,
          total: existingOrder.total + totalTip
        }).where(eq(orders.id, existingOrderId));
      }

      totalToPay = (Number(splitPaymentAmount) || 0) + totalTip;
    }

    // 3. Generar pago con Telegram Stars si aplica
    if (paymentMethod === 'STARS') {
      const BOT_TOKEN = process.env.BOT_TOKEN;
      if (!BOT_TOKEN) throw new Error("Bot token no configurado");

      const starsAmount = Math.ceil(totalToPay); 
      
      const payload = {
        title: `Pago ${tableId ? `Mesa ${tableId.slice(0, 4)}` : 'Pedido'}`,
        description: `Pago de consumo en restaurante ${totalTip > 0 ? '(con propina)' : ''}`,
        payload: `order_${targetOrderId}_amount_${totalToPay}_tip_${totalTip}`, // Webhook can parse this
        provider_token: "",
        currency: "XTR",
        prices: [{ label: "Total", amount: starsAmount }]
      };

      const tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/createInvoiceLink`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      
      const tgData = await tgRes.json();
      if (tgData.ok) {
        return NextResponse.json({ success: true, invoiceLink: tgData.result, orderId: targetOrderId });
      } else {
        throw new Error(tgData.description || "Error creando invoice de Telegram");
      }
    } else if (paymentMethod === 'BUNZ') {
      const caller = await getAuthenticatedUser(req);
      if (!caller) {
        return NextResponse.json({ success: false, error: 'Inicia sesión para pagar con Bunz' }, { status: 401 });
      }

      // P0-4: resolver el afiliado dueño de la sucursal para consumir su stock
      const [payOrderRow] = await restaurantDb
        .select({ branchId: orders.branchId })
        .from(orders)
        .where(eq(orders.id, targetOrderId))
        .limit(1);
      const paymentBranchId = payOrderRow?.branchId;
      if (!paymentBranchId) {
        return NextResponse.json(
          { success: false, error: 'No pudimos resolver la sucursal del pago' },
          { status: 409 }
        );
      }
      const [bizRow] = await restaurantDb
        .select({ businessId: restaurants.businessId })
        .from(branches)
        .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
        .where(eq(branches.id, paymentBranchId))
        .limit(1);
      const businessId = bizRow?.businessId;
      if (!businessId) {
        return NextResponse.json(
          { success: false, error: 'No pudimos identificar el negocio para el pago con Bunz' },
          { status: 409 }
        );
      }

      const bunzRequired = Math.round(Number(totalToPay));
      if (bunzRequired <= 0) {
        return NextResponse.json({ success: false, error: 'Monto inválido de Bunz' }, { status: 400 });
      }

      // Si el negocio es sandbox, los asientos son de demo: no entran al ancla.
      const ledgerSandbox = await resolveLedgerSandbox(restaurantDb, {
        orderId: targetOrderId,
        businessId,
      });

      // 1. Atomic debit from user account with row-lock and authoritative ledger entry
      // Un solo asiento canónico por movimiento: SPEND usr_ → biz_.
      // Antes se escribían DOS (usr_ → POS_CHECKOUT y biz_ → usr_), el segundo en
      // la dirección que el ADR-008 prohíbe porque infla el saldo del pagador.
      const idempotencyKey = `bunz_stock_${targetOrderId}`;
      await db.transaction(async (tx) => {
        const [lockedUser] = await tx
          .select()
          .from(users)
          .where(eq(users.id, caller.id))
          .limit(1)
          .for('update');

        if (!lockedUser) throw new Error('USUARIO_NO_ENCONTRADO');

        const prior = await findLedgerEntry(idempotencyKey, tx);
        if (prior) return; // Idempotent replay

        const available = (lockedUser.totalBunzEarned || 0) - (lockedUser.totalBunzSpent || 0);
        if (available < bunzRequired) {
          throw new Error('SALDO_INSUFICIENTE_BUNZ');
        }

        // Debit user balance
        await tx
          .update(users)
          .set({
            totalBunzSpent: sql`COALESCE(${users.totalBunzSpent}, 0) + ${bunzRequired}`,
            updatedAt: new Date(),
          })
          .where(eq(users.id, lockedUser.id));

        // Dirección canónica ADR-008: el Rabbiter paga (usr_) y el comercio
        // recibe la capacidad (biz_). El respaldo del negocio baja abajo.

        // P0-4: consumir stock del afiliado (condicional, sin sobregiro)
        const consumed = await tx
          .update(ownedBusinesses)
          .set({
            bunzBalance: sql`COALESCE(${ownedBusinesses.bunzBalance}, 0) - ${bunzRequired}`,
          })
          .where(
            and(
              eq(ownedBusinesses.id, businessId),
              sql`COALESCE(${ownedBusinesses.bunzBalance}, 0) >= ${bunzRequired}`
            )
          )
          .returning({ remaining: ownedBusinesses.bunzBalance });

        if (consumed.length === 0) {
          throw new Error('STOCK_INSUFFICIENT');
        }

        await recordLedgerTransaction(
          {
            branchId: paymentBranchId,
            payerSubjectId: `usr_${caller.id}`,
            payeeSubjectId: `biz_${businessId}`,
            amount: bunzRequired,
            type: 'SPEND',
            referenceId: targetOrderId,
            idempotencyKey,
            sandbox: ledgerSandbox,
            metadata: {
              orderId: targetOrderId,
              tableId,
              concept: 'BUNZ_REDEMPTION',
            },
          },
          tx
        );
      });

      // 2. Insert restaurant payment record (con compensación si falla)
      let insertedPaymentId: string | null = null;
      try {
        const [inserted] = await restaurantDb.insert(payments).values({
          orderId: targetOrderId,
          method: "BUNZ",
          amount: totalToPay,
          status: "COMPLETED"
        }).returning({ id: payments.id });
        insertedPaymentId = inserted?.id ?? null;

        const [orderAfter] = await restaurantDb.select().from(orders).where(eq(orders.id, targetOrderId));
        const allPayments = await restaurantDb.select().from(payments).where(eq(payments.orderId, targetOrderId));
        const sumPayments = allPayments.reduce((s, p) => s + p.amount, 0);
        const bunzPaidTotal = allPayments
          .filter((p) => p.method === 'BUNZ' && p.status === 'COMPLETED')
          .reduce((s, p) => s + Number(p.amount || 0), 0);

        // `bunzPaid` se deriva de los pagos BUNZ COMPLETED (idempotente): los
        // reportes de consumo con Bunz leen este campo de la orden.
        if (sumPayments >= orderAfter.total) {
          await restaurantDb
            .update(orders)
            .set({ status: 'PAID', bunzPaid: bunzPaidTotal })
            .where(eq(orders.id, targetOrderId));

          // ── Inventario: la venta ya está cobrada ──
          // Mismo motor que usa el POS (servicio compartido). Un fallo aquí no
          // revierte el cobro: se registra para que el comercio lo ajuste.
          try {
            await restaurantDb.transaction(async (tx) => {
              const deduction = await deductOrderInventory(tx, targetOrderId, paymentBranchId, {
                notes: `Venta desde la app · orden ${targetOrderId}`,
              });
              if (deduction.warnings.length > 0) {
                console.warn('[POS_CHECKOUT] inventario en negativo:', deduction.warnings.join(' · '));
              }
            });
          } catch (invErr) {
            console.error('[POS_CHECKOUT] no se pudo descontar inventario:', invErr);
          }
        } else {
          // Pago parcial con Bunz: la orden sigue pendiente pero el consumo
          // con Bunz ya ocurrió y debe quedar reflejado.
          await restaurantDb
            .update(orders)
            .set({ bunzPaid: bunzPaidTotal })
            .where(eq(orders.id, targetOrderId));
        }
      } catch (paymentErr) {
        console.error('[POS_CHECKOUT_BUNZ] fallo al registrar el pago; compensando:', paymentErr);
        try {
          if (insertedPaymentId) {
            await restaurantDb.update(payments)
              .set({ status: 'REFUNDED' })
              .where(eq(payments.id, insertedPaymentId));
          }
          await db.transaction(async (tx) => {
            await tx.update(users)
              .set({ totalBunzSpent: sql`GREATEST(0, COALESCE(${users.totalBunzSpent}, 0) - ${bunzRequired})` })
              .where(eq(users.id, caller.id));
            await tx.update(ownedBusinesses)
              .set({ bunzBalance: sql`COALESCE(${ownedBusinesses.bunzBalance}, 0) + ${bunzRequired}` })
              .where(eq(ownedBusinesses.id, businessId));
            await recordLedgerTransaction(
              {
                branchId: null,
                payerSubjectId: `biz_${businessId}`,
                payeeSubjectId: `usr_${caller.id}`,
                amount: bunzRequired,
                type: 'REFUND',
                referenceId: targetOrderId,
                idempotencyKey: `bunz_checkout_comp_${targetOrderId}_${caller.id}`,
                metadata: { concept: 'COMPENSACION_CHECKOUT_BUNZ' },
              },
              tx
            );
          });
        } catch (compErr) {
          console.error('[POS_CHECKOUT_BUNZ] compensación falló:', compErr);
        }
        return NextResponse.json(
          { success: false, error: 'No se pudo registrar el pago; tu saldo fue restaurado. Reintenta.' },
          { status: 500 }
        );
      }

      // Notificar al Rabbitter de su consumo con Bunz
      try {
        let restaurantName = 'el restaurante';
        const [ord] = await restaurantDb.select({ branchId: orders.branchId }).from(orders).where(eq(orders.id, targetOrderId)).limit(1);
        const resolvedBranchId = ord?.branchId;
        if (resolvedBranchId) {
          const [branch] = await restaurantDb.select().from(branches).where(eq(branches.id, resolvedBranchId)).limit(1);
          if (branch) {
            const [rest] = await restaurantDb.select().from(restaurants).where(eq(restaurants.id, branch.restaurantId)).limit(1);
            if (rest?.name) restaurantName = rest.name;
          }
        }

        const { sendEcosystemNotification } = await import('@/lib/push/notify');
        await sendEcosystemNotification({
          userId: caller.id,
          title: '💸 Pago con Bunz realizado',
          message: `Has gastado ${bunzRequired.toLocaleString()} Bunz en ${restaurantName}. ¡Disfruta tu visita!`,
          type: 'SYSTEM',
          route: '/profile/wallet',
          pushData: { orderId: targetOrderId, bunzSpent: bunzRequired },
          threadId: 'spending',
        });
      } catch (pushErr) {
        console.warn('Could not send user spending notification:', pushErr);
      }
    }

    return NextResponse.json(
      {
        success: true,
        orderId: targetOrderId,
        deliveryFee,
        deliveryFeeSource: deliveryQuoteSource,
      },
      {
        headers: {
          'x-checkout-shadow': shadowResult,
          'x-checkout-create': checkoutCreate,
        },
      },
    );
  } catch (err: unknown) {
    // H-ORDEN-UX: los errores de SQL/Drizzle (p. ej. el famoso
    // `Failed query: insert into "orders"…` con la query completa) JAMÁS
    // salen al usuario — el detalle queda solo en el log del server.
    const raw = describeError(err);
    let friendly = 'No pudimos registrar tu pedido. Revisa tu conexión e intenta de nuevo.';
    let code = 'UNKNOWN';
    if (raw.includes('SALDO_INSUFICIENTE_BUNZ')) {
      friendly = 'No tienes Bunz suficientes para cubrir esta cuenta.';
      code = 'INSUFFICIENT_BUNZ';
    } else if (raw.includes('STOCK_INSUFFICIENT')) {
      friendly = 'El local no tiene respaldo Bunz suficiente para este pedido. Paga en caja.';
      code = 'NO_BUNZ_BACKING';
    } else if (raw.includes('23503') || raw.includes('foreign key')) {
      friendly = 'No pudimos identificar el local de este pedido. Vuelve a entrar al negocio o escanea el QR del local.';
      code = 'NO_BRANCH';
    }
    console.error('[POS_CHECKOUT]', raw);
    return reject({ code, message: friendly, status: 500, detail: { raw: raw.slice(0, 300) } });
  }
}
