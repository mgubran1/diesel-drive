import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261226085035 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "supplier" drop constraint if exists "supplier_name_unique";`);
    this.addSql(`alter table if exists "shipment" drop constraint if exists "shipment_shipment_number_unique";`);
    this.addSql(`alter table if exists "part_profile" drop constraint if exists "part_profile_part_sku_unique";`);
    this.addSql(`alter table if exists "import_batch" drop constraint if exists "import_batch_batch_number_unique";`);
    this.addSql(`create table if not exists "import_batch" ("id" text not null, "batch_number" text not null, "batch_type" text check ("batch_type" in ('PARTS', 'CROSS_REFERENCES', 'FITMENT', 'SALES')) not null default 'PARTS', "file_name" text null, "created_count" integer not null default 0, "updated_count" integer not null default 0, "skipped_count" integer not null default 0, "error_count" integer not null default 0, "status" text check ("status" in ('COMPLETED', 'PARTIAL', 'REVERTED')) not null default 'COMPLETED', "reverted_at" timestamptz null, "reverted_by" text null, "revert_reason" text null, "changes" jsonb null, "error_messages" jsonb null, "shipment_id" text null, "imported_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "import_batch_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_import_batch_deleted_at" ON "import_batch" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_import_batch_batch_number_unique" ON "import_batch" ("batch_number") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_import_batch_status" ON "import_batch" ("status") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "part_profile" ("id" text not null, "part_sku" text not null, "cost_price" real not null default 0, "last_landed_cost" real null, "avg_landed_cost" real null, "bin_location" text null, "min_stock_level" integer not null default 0, "reorder_point" integer not null default 5, "supplier_id" text null, "supplier_part_no" text null, "lead_time_days" integer null, "brand" text null, "make" text null, "status" text check ("status" in ('ACTIVE', 'DISCONTINUED')) not null default 'ACTIVE', "weight_lbs" real null, "dimensions" text null, "freight_only" boolean not null default false, "notes" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "part_profile_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_part_profile_deleted_at" ON "part_profile" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_part_profile_part_sku_unique" ON "part_profile" ("part_sku") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_part_profile_supplier_id" ON "part_profile" ("supplier_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_part_profile_make" ON "part_profile" ("make") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "shipment" ("id" text not null, "shipment_type" text check ("shipment_type" in ('IMPORT', 'DOMESTIC')) not null, "shipment_number" text not null, "container_number" text null, "reference_number" text null, "tracking_number" text null, "supplier_id" text null, "supplier_name" text null, "origin_country" text null, "origin_port" text null, "origin_address" text null, "destination_port" text null, "delivery_address" text null, "carrier_name" text null, "carrier_service" text null, "order_date" timestamptz null, "ship_date" timestamptz null, "arrival_date" timestamptz null, "delivery_date" timestamptz null, "currency" text not null default 'USD', "exchange_rate" real not null default 1, "total_fob_value" real not null default 0, "total_fees" real not null default 0, "total_landed_cost" real not null default 0, "status" text check ("status" in ('DRAFT', 'PENDING', 'PICKED_UP', 'IN_TRANSIT', 'AT_PORT', 'CUSTOMS', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CLOSED')) not null default 'DRAFT', "notes" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "shipment_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_shipment_deleted_at" ON "shipment" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_shipment_shipment_number_unique" ON "shipment" ("shipment_number") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_shipment_shipment_type_status" ON "shipment" ("shipment_type", "status") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_shipment_supplier_id" ON "shipment" ("supplier_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "shipment_fee" ("id" text not null, "shipment_id" text not null, "fee_type" text check ("fee_type" in ('CUSTOMS', 'FREIGHT', 'DELIVERY', 'BROKERAGE', 'WIRE', 'DEMURRAGE', 'STORAGE', 'INSURANCE', 'INSPECTION', 'OTHER')) not null, "fee_name" text not null, "description" text null, "amount" real not null default 0, "currency" text not null default 'USD', "invoice_number" text null, "vendor_name" text null, "paid_date" timestamptz null, "payment_method" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "shipment_fee_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_shipment_fee_shipment_id" ON "shipment_fee" ("shipment_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_shipment_fee_deleted_at" ON "shipment_fee" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "shipment_item" ("id" text not null, "shipment_id" text not null, "part_sku" text not null, "item_name" text not null, "ordered_qty" integer not null default 0, "received_qty" integer not null default 0, "damaged_qty" integer not null default 0, "unit_fob_price" real not null default 0, "total_fob_value" real not null default 0, "allocated_fees" real not null default 0, "unit_landed_cost" real not null default 0, "total_landed_cost" real not null default 0, "unit_weight" real null, "status" text check ("status" in ('PENDING', 'PARTIAL', 'RECEIVED', 'DAMAGED')) not null default 'PENDING', "notes" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "shipment_item_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_shipment_item_shipment_id" ON "shipment_item" ("shipment_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_shipment_item_deleted_at" ON "shipment_item" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_shipment_item_part_sku" ON "shipment_item" ("part_sku") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "stock_movement" ("id" text not null, "part_sku" text not null, "movement_type" text check ("movement_type" in ('RECEIVE', 'SALE', 'RETURN', 'DAMAGE', 'COUNT', 'TRANSFER')) not null, "quantity_change" integer not null, "quantity_before" integer not null, "quantity_after" integer not null, "reference_type" text null, "reference_id" text null, "reason" text null, "notes" text null, "created_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "stock_movement_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_stock_movement_deleted_at" ON "stock_movement" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_stock_movement_part_sku" ON "stock_movement" ("part_sku") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_stock_movement_movement_type" ON "stock_movement" ("movement_type") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_stock_movement_reference_type_reference_id" ON "stock_movement" ("reference_type", "reference_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "supplier" ("id" text not null, "name" text not null, "contact_person" text null, "email" text null, "phone" text null, "address" text null, "city" text null, "state" text null, "country" text not null default 'China', "website" text null, "payment_terms" text null, "default_lead_time_days" integer null, "currency" text not null default 'USD', "bank_info" jsonb null, "is_active" boolean not null default true, "notes" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "supplier_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_supplier_deleted_at" ON "supplier" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_supplier_name_unique" ON "supplier" ("name") WHERE deleted_at IS NULL;`);

    this.addSql(`alter table if exists "shipment_fee" add constraint "shipment_fee_shipment_id_foreign" foreign key ("shipment_id") references "shipment" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table if exists "shipment_item" add constraint "shipment_item_shipment_id_foreign" foreign key ("shipment_id") references "shipment" ("id") on update cascade on delete cascade;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "shipment_fee" drop constraint if exists "shipment_fee_shipment_id_foreign";`);

    this.addSql(`alter table if exists "shipment_item" drop constraint if exists "shipment_item_shipment_id_foreign";`);

    this.addSql(`drop table if exists "import_batch" cascade;`);

    this.addSql(`drop table if exists "part_profile" cascade;`);

    this.addSql(`drop table if exists "shipment" cascade;`);

    this.addSql(`drop table if exists "shipment_fee" cascade;`);

    this.addSql(`drop table if exists "shipment_item" cascade;`);

    this.addSql(`drop table if exists "stock_movement" cascade;`);

    this.addSql(`drop table if exists "supplier" cascade;`);
  }

}
