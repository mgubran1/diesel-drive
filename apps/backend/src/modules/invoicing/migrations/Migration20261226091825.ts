import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261226091825 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "invoice" drop constraint if exists "invoice_invoice_number_unique";`);
    this.addSql(`create table if not exists "invoice" ("id" text not null, "invoice_number" text not null, "order_id" text not null, "order_display_id" integer null, "fulfillment_id" text null, "customer_id" text null, "customer_email" text null, "customer_name" text null, "company_name" text null, "subtotal" real not null default 0, "shipping_total" real not null default 0, "tax_total" real not null default 0, "total" real not null default 0, "paid_amount" real not null default 0, "payment_status" text check ("payment_status" in ('PENDING', 'PARTIAL', 'PAID', 'REFUNDED', 'VOID')) not null default 'PENDING', "payment_method" text null, "due_date" timestamptz null, "lines" jsonb not null, "bill_to" jsonb null, "ship_to" jsonb null, "notes" text null, "voided_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "invoice_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_invoice_deleted_at" ON "invoice" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_invoice_invoice_number_unique" ON "invoice" ("invoice_number") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_invoice_order_id" ON "invoice" ("order_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_invoice_payment_status" ON "invoice" ("payment_status") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_invoice_customer_id" ON "invoice" ("customer_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "invoice_payment" ("id" text not null, "invoice_id" text not null, "amount" real not null, "method" text check ("method" in ('CASH', 'CHECK', 'CARD', 'WIRE', 'STRIPE', 'OTHER')) not null default 'OTHER', "reference" text null, "received_at" timestamptz null, "recorded_by" text null, "notes" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "invoice_payment_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_invoice_payment_invoice_id" ON "invoice_payment" ("invoice_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_invoice_payment_deleted_at" ON "invoice_payment" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`alter table if exists "invoice_payment" add constraint "invoice_payment_invoice_id_foreign" foreign key ("invoice_id") references "invoice" ("id") on update cascade on delete cascade;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "invoice_payment" drop constraint if exists "invoice_payment_invoice_id_foreign";`);

    this.addSql(`drop table if exists "invoice" cascade;`);

    this.addSql(`drop table if exists "invoice_payment" cascade;`);
  }

}
