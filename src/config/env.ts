const port = Number.parseInt(process.env.PORT ?? "5000", 10)

if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error("PORT must be a valid TCP port number.")
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port,
  clientOrigin: process.env.CLIENT_ORIGIN ?? "http://localhost:3000",
  mongoUri: process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017",
  mongoDbName: process.env.MONGODB_DB_NAME ?? "caterpro",
  jwksUrl: process.env.JWKS_URL ?? "http://localhost:3000/api/auth/jwks",
  authIssuer: process.env.BETTER_AUTH_ISSUER ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  authAudience: process.env.BETTER_AUTH_AUDIENCE ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY ?? "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite",
} as const
