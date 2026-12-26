import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261226085033 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "cross_reference" ("id" text not null, "part_sku" text not null, "ref_number" text not null, "ref_number_normalized" text not null, "ref_brand" text null, "ref_type" text check ("ref_type" in ('OEM', 'AFTERMARKET', 'SUPERSEDED')) not null default 'OEM', "notes" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "cross_reference_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_cross_reference_deleted_at" ON "cross_reference" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_cross_reference_ref_number_normalized" ON "cross_reference" ("ref_number_normalized") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_cross_reference_part_sku" ON "cross_reference" ("part_sku") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "fitment" ("id" text not null, "part_sku" text not null, "make" text not null, "truck_model" text not null, "year_start" integer null, "year_end" integer null, "engine" text null, "notes" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "fitment_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_fitment_deleted_at" ON "fitment" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_fitment_part_sku" ON "fitment" ("part_sku") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_fitment_make_truck_model" ON "fitment" ("make", "truck_model") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "cross_reference" cascade;`);

    this.addSql(`drop table if exists "fitment" cascade;`);
  }

}
