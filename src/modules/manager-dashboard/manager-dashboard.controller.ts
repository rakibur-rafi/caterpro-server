import type { RequestHandler } from "express"

import { ApiError } from "../../middleware/api-error.js"
import { getManagerDashboard } from "./manager-dashboard.service.js"

export const getManagerDashboardRecord: RequestHandler = async (request, response) => {
  if (!response.locals.authUser || response.locals.authUser.role !== "manager") throw new ApiError(response.locals.authUser ? 403 : 401, response.locals.authUser ? "FORBIDDEN" : "UNAUTHENTICATED", "Sign in as a catering manager to continue.")
  response.json({ data: await getManagerDashboard(response.locals.authUser.id) })
}
