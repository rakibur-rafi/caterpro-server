import type { RequestHandler } from "express"

import { ApiError } from "../../middleware/api-error.js"
import { listManagerPaymentOverview } from "./manager-payment.service.js"

export const listManagerPaymentOverviewRecord: RequestHandler = async (request, response) => {
  if (!response.locals.authUser || response.locals.authUser.role !== "manager") throw new ApiError(response.locals.authUser ? 403 : 401, response.locals.authUser ? "FORBIDDEN" : "UNAUTHENTICATED", "Sign in as a catering manager to continue.")
  response.json({ data: await listManagerPaymentOverview(response.locals.authUser.id, request.query as Record<string, unknown>) })
}
