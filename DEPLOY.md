# Diesel Drive — deploy and production checks

Read this before deploying. The store is two separate apps. A Vercel deploy never updates Railway, and a Railway deploy never updates Vercel.

| Piece | Host | Live address | Deploy from |
| --- | --- | --- | --- |
| Storefront (Next.js) | Vercel project `diesel-drive` | `https://www.dieseldrive.co` | repo root |
| Backend + admin (Medusa) | Railway service `backend` | `https://sales.dieseldrive.co/login` (dashboard at `/app`) | repo root |
| Product photos | Vercel Blob | public `*.blob.vercel-storage.com` URLs | uploaded in the admin |

Local code lives in `C:\dev\diesel-drive`. Do not deploy from the OneDrive folder.

## Secrets

- `C:\dev\diesel-drive\.env.donotdelete` holds keys. Never edit, move, delete, print, or commit it.
- Before any `vercel deploy` or `railway up`, confirm it is ignored:
  - `git check-ignore -q .env.donotdelete` must succeed (exit 0).
  - `.vercelignore` and `.railwayignore` must both list `.env.donotdelete` and `.env.*`.
  - `.env.donotdelete` matches the `.env.*` ignore pattern. Keep the file name spelled that way. A rename to `.env` something else can slip past a sloppy ignore list.
- Copy values from that file straight into Railway or Vercel. Do not echo them.

## Typecheck (run from `C:\dev\diesel-drive`)

```powershell
pnpm exec tsc --noEmit -p apps/backend/tsconfig.json
pnpm exec tsc --noEmit -p apps/backend/tsconfig.spec.json
pnpm exec tsc --noEmit -p apps/storefront/tsconfig.json
pnpm exec tsc --noEmit -p apps/backend/src/admin/tsconfig.json
```

All four must exit 0. The Next.js build ignores type errors (`ignoreBuildErrors`), so a green Vercel build is not a typecheck.

Unit tests, from `apps/backend`:

```powershell
$env:TEST_TYPE="unit"; $env:NODE_OPTIONS="--experimental-vm-modules"; pnpm exec jest
```

## Deploy the storefront (Vercel)

From `C:\dev\diesel-drive`:

```powershell
npx --yes vercel deploy --prod --yes --scope team_8M3zkNnUDrif9Q0OiEAXQZqj
```

Required Vercel variable for card checkout: `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (the storefront also accepts `NEXT_PUBLIC_STRIPE_KEY`). This is baked in at build time, so set it and then deploy again.

After the deploy, open `https://www.dieseldrive.co/us` and confirm the page you changed. Product pages are cached for about 60 seconds (`revalidate = 60`). A photo uploaded in the admin can be missing from the HTML for up to a minute. Check the Store API first; if the thumbnail is there, wait and reload the page.

## Deploy the backend (Railway)

From `C:\dev\diesel-drive`:

```powershell
npx --yes @railway/cli up --detach --service backend
```

Then watch the deployment until it is `SUCCESS` or `FAILED`:

```powershell
npx --yes @railway/cli deployment list --service backend --limit 3
```

Confirm:

```powershell
Invoke-WebRequest https://sales.dieseldrive.co/health
```

`/health` must return 200. A failed build leaves the previous successful deployment running, so a 200 after a failure means the old code is still live.

Do not wait in a loop for many minutes. Start the deploy, do other work, then check the status once.

### Railway config (do not recreate `railway.toml`)

Config as Code (`railway.toml` / `railway.json`) is removed. The service is defined in `.railway/railway.ts`. `.gitignore` ignores `.railway/*` except that one file.

The builder must stay **Railpack**, with `railpack.json` at the repo root. That is what the last good builds used.

What went wrong on 26 Dec 2026: `railway config migrate` read the old `railway.toml`, which said `builder = "NIXPACKS"`. Applying that switched production from Railpack to Nixpacks. Nixpacks skipped devDependencies (`NODE_ENV=production`) and `medusa build` failed with `Cannot find module '/app/apps/backend/medusa-config'`. The live site kept serving the previous build.

If a Railway build fails, read the build log before changing code:

```powershell
npx --yes @railway/cli logs --build <deployment-id> --service backend
```

After any change to `.railway/railway.ts`:

```powershell
npx --yes @railway/cli config plan
npx --yes @railway/cli config apply --yes
```

`config plan` must not change `build.builder` away from Railpack. Variables stay unmanaged (`variables: { managed: false }`); secrets stay in the Railway dashboard / CLI, not in the file.

Migrations run in Railway `preDeploy` (`medusa db:migrate` inside `apps/backend/.medusa/server`). The start command only starts the server.

## Production variables (names only)

Railway `backend` must have, in addition to the database and Redis URLs:

- `BLOB_READ_WRITE_TOKEN` — copy from the Vercel project. Without it, admin uploads stay on the container disk and disappear on the next deploy.
- `STRIPE_API_KEY` — sandbox secret key (`sk_test_...`).
- `STRIPE_WEBHOOK_SECRET` — signing secret of the webhook below.

Vercel must have `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (`pk_test_...`).

Stripe webhook (sandbox):

- URL: `https://sales.dieseldrive.co/hooks/payment/stripe_stripe`
- Events used by Medusa: `payment_intent.succeeded`, `payment_intent.amount_capturable_updated`, `payment_intent.payment_failed`, `payment_intent.partially_funded`

Card payments are captured when the order is placed (`capture: true` on the Stripe provider in `apps/backend/medusa-config.ts`). The migration script `stripe-region.ts` adds `pp_stripe_stripe` to each region when Stripe is enabled. Pay-on-invoice (`pp_system_default`) stays for approved wholesale accounts.

Sandbox tax: Stripe Tax settings use the Detroit head office, and a Michigan registration is active, so a Detroit ship-to calculates 6%. Which states to register for live charges is a decision for the owner and the accountant. Live Stripe keys are not part of this setup.

## Checks after a production deploy

1. `https://sales.dieseldrive.co/health` is 200.
2. `https://www.dieseldrive.co/us` is 200, header is white, Menu / Search / Log in / Cart look like buttons, and Quick Order is gone (`/us/quick-order` is 404).
   Staff sign in at `https://sales.dieseldrive.co/login`. That address redirects to `/app/login`, and the login heading is “Welcome to Diesel Drive”.
3. Content pages load: `/us/shipping`, `/us/returns`, `/us/terms`, `/us/privacy`, `/us/contact`, `/us/customer-service`.
4. Photo: upload in the admin, confirm the Store API thumbnail, wait up to a minute, confirm the product page, redeploy the backend, confirm the photo is still there, then remove the test photo.
5. Catalog: import one clearly named test part from the admin CSV import, confirm it on the store and in search, then revert the batch and delete the product.
6. Payment: one sandbox purchase with Stripe test card `4242 4242 4242 4242`. Confirm the order, captured payment, tax line, and a PAID invoice. Refund or cancel the test order afterwards if it should not stay in the books.

## Mistakes that already cost a deploy

- Run the four typecheck commands before deploying. A successful Vercel build can still ship TypeScript errors because the storefront build ignores them.
- A storefront change is invisible on `www.dieseldrive.co` until Vercel is deployed. A backend change is invisible on `sales.dieseldrive.co` until Railway is deployed. One host never updates the other.
- Keep the shell working directory at `C:\dev\diesel-drive`. A previous command can leave the shell in `apps/backend`, and `railway up` or `vercel deploy` from the wrong folder uploads the wrong tree.
- Do not recreate `railway.toml`. Do not let `railway config migrate` switch the builder to Nixpacks. `config plan` must keep Railpack.
- Product pages are cached for about 60 seconds. After attaching or removing a photo, check the Store API first, then wait and reload the product page. The HTML can still contain the old image address after the Store API has already changed.
- The search page repeats the query in the input. A hit on the part number in the HTML is not proof the product is listed. Confirm the product title.
- On Windows PowerShell, do not pass a multi-line script to `node -e` with escaped quotes. Write a `.mjs` file and run that file.
- If an admin check needs the production password, keep it in a temp file and delete that file only after the last admin check. Deleting it early forces another recovery.
- Do not wait in a long loop on a deploy. Start it, do other work, then read the deployment status once. A `/health` 200 after a failed build means the previous deployment is still serving.

## Site text

Staff edit address, phone, email, hours, and the shipping / returns / terms / privacy / contact / customer-service pages in the admin under **Site content**. The storefront reads `GET /store/site-content` and caches it for about a minute. Terms and privacy were seeded as drafts and need the owner's review. Hours already show on the live footer; leave them only if the owner wants those hours published.

## Backups and monitoring

- Production Postgres is Neon. Neon keeps a history window for instant restore. Confirm the window in the Neon console under the production branch. A longer window is a plan setting, not an app deploy.
- Redis is Upstash and is a cache. The catalog, orders, and inventory live in Postgres.
- Railway checks `https://sales.dieseldrive.co/health` and keeps the last healthy backend deploy if a new build fails.
- Vercel Web Analytics is enabled on the storefront project. The public store is `https://www.dieseldrive.co`.
- Old Squarespace product links under `/shop/p/...` redirect to search. When the slug ends in a part number, search uses that number. The fuel/water separator slug has no number, so it searches `FS19551`. `/about` redirects to contact.

## Catalog import

The warehouse export `ALL PARTS COMBINE` has item number, name, category, quantity, and cost. It has no retail, dealer, distributor, MPN, fitment, or photo columns. The importer sets retail to cost times 1.3 when no selling price is present. Do not invent manufacturer numbers, fitment rows, or photos.
