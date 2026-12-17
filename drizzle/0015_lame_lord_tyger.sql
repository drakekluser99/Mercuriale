CREATE TABLE "household_energy_prices" (
	"id" serial PRIMARY KEY NOT NULL,
	"geo" text NOT NULL,
	"fuel_type" text NOT NULL,
	"tax_included" boolean NOT NULL,
	"price" numeric(8, 4) NOT NULL,
	"period" text NOT NULL,
	"recorded_at" timestamp NOT NULL,
	"retrieved_at" timestamp,
	"fetch_run_id" integer,
	"source" text DEFAULT 'eurostat_energy' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "household_energy_prices" ADD CONSTRAINT "household_energy_prices_fetch_run_id_fetch_runs_id_fk" FOREIGN KEY ("fetch_run_id") REFERENCES "public"."fetch_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "household_energy_prices_geo_fuel_tax_recorded_at_unique" ON "household_energy_prices" USING btree ("geo","fuel_type","tax_included","recorded_at");