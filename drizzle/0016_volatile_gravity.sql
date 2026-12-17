CREATE TABLE "wholesale_prices" (
	"id" serial PRIMARY KEY NOT NULL,
	"market" text NOT NULL,
	"price" numeric(10, 2) NOT NULL,
	"recorded_at" timestamp NOT NULL,
	"retrieved_at" timestamp,
	"fetch_run_id" integer,
	"source" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wholesale_prices" ADD CONSTRAINT "wholesale_prices_fetch_run_id_fetch_runs_id_fk" FOREIGN KEY ("fetch_run_id") REFERENCES "public"."fetch_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wholesale_prices_market_recorded_at_unique" ON "wholesale_prices" USING btree ("market","recorded_at");