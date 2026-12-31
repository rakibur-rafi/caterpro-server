import type { RequestHandler } from "express"

import { ApiError } from "../../middleware/api-error.js"
import { getManagerDashboard } from "./manager-dashboard.service.js"

export const getManagerDashboardRecord: RequestHandler = async (request, response) => {
  if (!request.authUser || request.authUser.role !== "manager") throw new ApiError(request.authUser ? 403 : 401, request.authUser ? "FORBIDDEN" : "UNAUTHENTICATED", "Sign in as a catering manager to continue.")
  response.json({ data: await getManagerDashboard(request.authUser.id) })
}
