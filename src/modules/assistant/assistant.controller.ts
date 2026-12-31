import type { RequestHandler } from "express"

import { ApiError } from "../../middleware/api-error.js"
import { getAssistantReply } from "./assistant.service.js"
import type { AssistantInput } from "./assistant.types.js"

export const createAssistantReply: RequestHandler = async (request, response) => {
  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body) || Object.keys(request.body).some((key) => key !== "messages")) throw new ApiError(422, "VALIDATION_ERROR", "Send a valid assistant message history.")
  response.json({ data: await getAssistantReply(request.body as AssistantInput) })
}
