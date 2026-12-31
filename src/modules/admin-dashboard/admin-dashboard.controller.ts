import type { RequestHandler } from "express"
import { getAdminDashboard } from "./admin-dashboard.service.js"

export const getAdminDashboardRecord: RequestHandler = async (_request, response) => {
  response.json({ data: await getAdminDashboard() })
}
