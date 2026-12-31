import { randomUUID } from "node:crypto"
import type { RequestHandler } from "express"

export const requestId: RequestHandler = (request, response, next) => {
  response.locals.requestId = randomUUID()
  response.setHeader("x-request-id", response.locals.requestId)
  next()
}
