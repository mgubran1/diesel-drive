import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261226091139 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "company_profile" drop constraint if exists "company_profile_customer_id_unique";`);
    this.addSql(`create table if not exists "company_profile" ("id" text not null, "customer_id" text not null, "customer_email" text null, "company_name" text not null, "ein" text null, "contact_name" text null, "phone" text null, "address" text null, "city" text null, "state" text null, "zip_code" text null, "country" text not null default 'USA', "requested_tier" text check ("requested_tier" in ('DEALER', 'DISTRIBUTOR')) not null default 'DEALER', "tier" text check ("tier" in ('DEALER', 'DISTRIBUTOR')) null, "status" text check ("status" in ('PENDING', 'APPROVED', 'REJECTED')) not null default 'PENDING', "is_tax_exempt" boolean not null default false, "tax_exempt_reason" text check ("tax_exempt_reason" in ('RESALE', 'NONPROFIT', 'GOVERNMENT', 'OTHER')) null, "resale_cert_number" text null, "allow_pay_on_invoice" boolean not null default false, "notes" text null, "decided_by" text null, "decided_at" timestamptz null, "rejection_reason" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "company_profile_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_company_profile_deleted_at" ON "company_profile" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_company_profile_customer_id_unique" ON "company_profile" ("customer_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_company_profile_status" ON "company_profile" ("status") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "company_profile" cascade;`);
  }

}
