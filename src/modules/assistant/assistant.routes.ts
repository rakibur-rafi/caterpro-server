import { Router } from "express"

import { assistantRateLimit } from "../../middleware/assistant-rate-limit.middleware.js"
import { createAssistantReply } from "./assistant.controller.js"

export const assistantRoutes = Router()
assistantRoutes.post("/assistant/recommendations", assistantRateLimit, createAssistantReply)
