-- 0060_reservations_legacy_nullable.sql
--
-- La tabla `reservations` es compartida por dos dominios:
--   * Cupones Bunz del miniapp (userId, businessId, title, bunzCost).
--   * Reservaciones de mesa del admin (branchId, tableId, customerName,
--     customerPhone, partySize, reservationTime, notes).
--
-- Las columnas legacy seguían NOT NULL, así que `reservations.create` del admin
-- fallaba al insertar sin ellas (columnas desconocidas para su esquema Drizzle).
-- Las dejamos opcionales: el miniapp las sigue escribiendo y filtrando; el
-- admin puede crear reservas sin inventar cupones Bunz.

ALTER TABLE "reservations" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE "reservations" ALTER COLUMN "businessId" DROP NOT NULL;
ALTER TABLE "reservations" ALTER COLUMN "title" DROP NOT NULL;
ALTER TABLE "reservations" ALTER COLUMN "bunzCost" DROP NOT NULL;
