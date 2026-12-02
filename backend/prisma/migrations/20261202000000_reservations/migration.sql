
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "flights";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "reservations";

-- CreateEnum
CREATE TYPE "flights"."flight_status" AS ENUM ('SCHEDULED', 'DELAYED', 'CANCELLED', 'SOLD_OUT');

-- CreateEnum
CREATE TYPE "reservations"."seat_status" AS ENUM ('AVAILABLE', 'HELD', 'BOOKED');

-- CreateTable
CREATE TABLE "flights"."flights" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "departs_at" TIMESTAMPTZ(6) NOT NULL,
    "arrives_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "flights"."flight_status" NOT NULL DEFAULT 'SCHEDULED',

    CONSTRAINT "flights_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flights"."fares" (
    "id" UUID NOT NULL,
    "flight_id" UUID NOT NULL,
    "cabin" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,

    CONSTRAINT "fares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservations"."seats" (
    "id" UUID NOT NULL,
    "flight_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "row" INTEGER NOT NULL,
    "status" "reservations"."seat_status" NOT NULL DEFAULT 'AVAILABLE',
    "held_by" UUID,
    "held_until" TIMESTAMPTZ(6),

    CONSTRAINT "seats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservations"."bookings" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "flight_id" UUID NOT NULL,
    "seat_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "passenger_name" TEXT NOT NULL,
    "payment_ref" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "flights_origin_destination_departs_at_idx" ON "flights"."flights"("origin", "destination", "departs_at");

-- CreateIndex
CREATE INDEX "fares_flight_id_idx" ON "flights"."fares"("flight_id");

-- CreateIndex
CREATE INDEX "seats_status_held_until_idx" ON "reservations"."seats"("status", "held_until");

-- CreateIndex
CREATE UNIQUE INDEX "seats_flight_id_label_key" ON "reservations"."seats"("flight_id", "label");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_code_key" ON "reservations"."bookings"("code");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_seat_id_key" ON "reservations"."bookings"("seat_id");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_user_id_idempotency_key_key" ON "reservations"."bookings"("user_id", "idempotency_key");

-- AddForeignKey
ALTER TABLE "flights"."fares" ADD CONSTRAINT "fares_flight_id_fkey" FOREIGN KEY ("flight_id") REFERENCES "flights"."flights"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations"."bookings" ADD CONSTRAINT "bookings_seat_id_fkey" FOREIGN KEY ("seat_id") REFERENCES "reservations"."seats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Permisos del rol de la app y cierre de la API de datos de Supabase (mismo criterio que identity).
GRANT USAGE ON SCHEMA flights, reservations TO app_rw;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA flights, reservations TO app_rw;
ALTER DEFAULT PRIVILEGES IN SCHEMA flights GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_rw;
ALTER DEFAULT PRIVILEGES IN SCHEMA reservations GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_rw;

DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA flights, reservations FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA flights, reservations FROM %I', r);
    END IF;
  END LOOP;
END
$$;

ALTER TABLE flights.flights ENABLE ROW LEVEL SECURITY;
ALTER TABLE flights.fares ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations.seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations.bookings ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_rw_all ON flights.flights FOR ALL TO app_rw USING (true) WITH CHECK (true);
CREATE POLICY app_rw_all ON flights.fares FOR ALL TO app_rw USING (true) WITH CHECK (true);
CREATE POLICY app_rw_all ON reservations.seats FOR ALL TO app_rw USING (true) WITH CHECK (true);
CREATE POLICY app_rw_all ON reservations.bookings FOR ALL TO app_rw USING (true) WITH CHECK (true);
