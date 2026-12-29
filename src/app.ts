import cors from "cors"
import express from "express"
import helmet from "helmet"

import { env } from "./config/env.js"
import { errorHandler } from "./middleware/error-handler.middleware.js"
import { notFoundHandler } from "./middleware/not-found.middleware.js"
import { apiRoutes } from "./routes/index.js"
import { requestId } from "./middleware/request-id.middleware.js"

export const app = express()

app.disable("x-powered-by")
app.use(helmet())
app.use(cors({ origin: env.clientOrigin }))
app.use(requestId)
app.use("/api/v1/webhooks/stripe", express.raw({ type: "application/json", limit: "1mb" }))
app.use(express.json({ limit: "1mb" }))

app.use("/api/v1", apiRoutes)
app.use(notFoundHandler)
app.use(errorHandler)
