import type { RequestHandler } from "express"

import { ApiError } from "../../middleware/api-error.js"
import { listManagerPaymentOverview } from "./manager-payment.service.js"

export const listManagerPaymentOverviewRecord: RequestHandler = async (request, response) => {
  if (!request.authUser || request.authUser.role !== "manager") throw new ApiError(request.authUser ? 403 : 401, request.authUser ? "FORBIDDEN" : "UNAUTHENTICATED", "Sign in as a catering manager to continue.")
  response.json({ data: await listManagerPaymentOverview(request.authUser.id, request.query as Record<string, unknown>) })
}
