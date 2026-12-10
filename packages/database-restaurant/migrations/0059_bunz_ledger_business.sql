-- ── D2.1 · Libro de Bunz con negocio, reverso y foto por ciclo ─────────────
--
-- Aditiva. No borra ni renombra nada. El libro existente sigue funcionando:
-- las columnas nuevas quedan nulas en los asientos históricos hasta el backfill.
--
-- Regla: el asiento es la fuente del movimiento; `orders.bunzReward/bunzPaid`
-- sigue siendo la fuente de la venta. La conciliación compara ambas.

alter table bunz_ledger_entries add column if not exists "businessId" text;
alter table bunz_ledger_entries add column if not exists "branchId" text;
alter table bunz_ledger_entries add column if not exists "cycleId" text;

create index if not exists bunz_ledger_business_ts_idx
  on bunz_ledger_entries ("businessId", ts);

create index if not exists bunz_ledger_business_ref_idx
  on bunz_ledger_entries ("businessId", "refType", "refId");

-- Foto inmutable por ciclo. `hash` cubre los totales para detectar ediciones.
create table if not exists bunz_cycle_snapshots (
  id text primary key,
  "businessId" text not null,
  "periodStart" timestamp not null,
  "periodEnd" timestamp not null,
  opening real not null default 0,
  emitted real not null default 0,
  redeemed real not null default 0,
  closing real not null default 0,
  movements integer not null default 0,
  hash text not null,
  "createdAt" timestamp not null default now()
);

create unique index if not exists bunz_cycle_snapshots_uidx
  on bunz_cycle_snapshots ("businessId", "periodStart", "periodEnd");
