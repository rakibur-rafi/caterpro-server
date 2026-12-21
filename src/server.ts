import "dotenv/config"

import { app } from "./app.js"
import { env } from "./config/env.js"

const server = app.listen(env.port, () => {
  console.info(`CaterPro API listening on port ${env.port} (${env.nodeEnv}).`)
})