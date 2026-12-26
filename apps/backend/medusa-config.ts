import { loadEnv, defineConfig } from '@medusajs/framework/utils'

loadEnv(process.env.NODE_ENV || 'development', process.cwd())

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    http: {
      storeCors: process.env.STORE_CORS!,
      adminCors: process.env.ADMIN_CORS!,
      authCors: process.env.AUTH_CORS!,
      jwtSecret: process.env.JWT_SECRET,
      cookieSecret: process.env.COOKIE_SECRET,
    }
  },
  modules: [
    { resolve: "./src/modules/parts-catalog" },
    { resolve: "./src/modules/warehouse" },
    { resolve: "./src/modules/company" },
    { resolve: "./src/modules/invoicing" },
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
                  },
                },
              ],
            },
          },
        ]
      : []),
  ]
})
