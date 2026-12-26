import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261226113000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "invoice_return" ("id" text not null, "return_number" text not null, "invoice_id" text not null, "order_id" text null, "sku" text not null, "title" text null, "quantity" integer not null, "unit_price" real not null default 0, "refund_amount" real not null default 0, "reason" text not null, "item_condition" text check ("item_condition" in ('RESELLABLE', 'DAMAGED', 'DEFECTIVE')) not null default 'RESELLABLE', "restock" boolean not null default true, "refund_method" text null, "notes" text null, "processed_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "invoice_return_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_invoice_return_deleted_at" ON "invoice_return" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_invoice_return_return_number_unique" ON "invoice_return" ("return_number") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_invoice_return_invoice_id" ON "invoice_return" ("invoice_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_invoice_return_sku" ON "invoice_return" ("sku") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "invoice_return" cascade;`);
  }

}
