import { randomUUID } from "node:crypto"
import type { RequestHandler } from "express"

export const requestId: RequestHandler = (request, response, next) => {
  request.requestId = randomUUID()
  response.setHeader("x-request-id", request.requestId)
  next()
}
