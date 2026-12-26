import { loadEnv, defineConfig } from '@medusajs/framework/utils'

loadEnv(process.env.NODE_ENV || 'development', process.cwd())

const redisUrl = process.env.REDIS_URL

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    redisUrl,
    workerMode:
      (process.env.MEDUSA_WORKER_MODE as "shared" | "worker" | "server") ||
      "shared",
    http: {
      storeCors: process.env.STORE_CORS!,
      adminCors: process.env.ADMIN_CORS!,
      authCors: process.env.AUTH_CORS!,
      jwtSecret: process.env.JWT_SECRET,
      cookieSecret: process.env.COOKIE_SECRET,
    }
  },
  admin: {
    disable: process.env.DISABLE_MEDUSA_ADMIN === "true",
    // Left unset so the admin calls the host it was opened on. That keeps it
    // working on both the Railway URL and sales.dieseldrive.co.
    backendUrl: process.env.MEDUSA_ADMIN_BACKEND_URL || undefined,
  },
  modules: [
    { resolve: "./src/modules/parts-catalog" },
    { resolve: "./src/modules/warehouse" },
    { resolve: "./src/modules/company" },
    { resolve: "./src/modules/invoicing" },
    { resolve: "./src/modules/site-content" },
    // Sales tax through Stripe Tax. It uses the same STRIPE_API_KEY as
    // card payments and charges no tax until that key is set.
    {
      resolve: "@medusajs/medusa/tax",
      options: {
        providers: [
          {
            resolve: "./src/modules/stripe-tax",
            id: "dd",
            options: {
              apiKey: process.env.STRIPE_API_KEY,
              taxCode: process.env.STRIPE_TAX_CODE || undefined,
            },
          },
        ],
      },
    },
    // Production Redis modules. Local development omits REDIS_URL and keeps
    // the in-memory event bus, cache, locking, and workflow engine.
    ...(redisUrl
      ? [
          {
            resolve: "@medusajs/medusa/caching",
            options: {
              providers: [
                {
                  resolve: "@medusajs/caching-redis",
                  id: "caching-redis",
                  is_default: true,
                  options: {
                    redisUrl,
                  },
                },
              ],
            },
          },
          {
            resolve: "@medusajs/medusa/event-bus-redis",
            options: {
              redisUrl,
            },
          },
          {
            resolve: "@medusajs/medusa/workflow-engine-redis",
            options: {
              redis: {
                redisUrl,
              },
            },
          },
          {
            resolve: "@medusajs/medusa/locking",
            options: {
              providers: [
                {
                  resolve: "@medusajs/medusa/locking-redis",
                  id: "locking-redis",
                  is_default: true,
                  options: {
                    redisUrl,
                  },
                },
              ],
            },
          },
        ]
      : []),
    // Product image uploads use Vercel Blob when the read-write token is set.
    // Local development keeps the default filesystem provider otherwise.
    ...(process.env.BLOB_READ_WRITE_TOKEN
      ? [
          {
            resolve: "@medusajs/medusa/file",
            options: {
              providers: [
                {
                  resolve: "./src/modules/file-blob",
                  id: "blob",
                  options: {
                    token: process.env.BLOB_READ_WRITE_TOKEN,
                  },
                },
              ],
            },
          },
        ]
      : []),
    // Stripe activates when STRIPE_API_KEY is set; checkout falls back to
    // the system (manual) provider otherwise.
    ...(process.env.STRIPE_API_KEY
      ? [
          {
            resolve: "@medusajs/medusa/payment",
            options: {
              providers: [
                {
                  resolve: "@medusajs/medusa/payment-stripe",
                  id: "stripe",
                  options: {
                    apiKey: process.env.STRIPE_API_KEY,
                    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
                    // Charge the card when the order is placed, so a paid
                    // order produces a PAID invoice straight away.
                    capture: true,
                  },
                },
              ],
            },
          },
        ]
      : []),
  ]
})
