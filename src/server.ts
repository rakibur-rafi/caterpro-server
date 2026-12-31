import "dotenv/config"
import type {} from "./types/express.js"

import { app } from "./app.js"
import { env } from "./config/env.js"
import { closeMongo, connectMongo } from "./db/mongodb.js"

await connectMongo()
const server = app.listen(env.port, () => console.info(`CaterPro API listening on port ${env.port} (${env.nodeEnv}).`))

async function shutdown() {
  server.close(async () => {
    await closeMongo()
    process.exit(0)
  })
}

process.on("SIGINT", () => void shutdown())
process.on("SIGTERM", () => void shutdown())
