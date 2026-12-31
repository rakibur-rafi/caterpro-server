import { Router } from "express"

import { verifyManager } from "../../middleware/verify-role.middleware.js"
import { verifyToken } from "../../middleware/verify-token.middleware.js"
import { getManagerDashboardRecord } from "./manager-dashboard.controller.js"

export const managerDashboardRoutes = Router()
managerDashboardRoutes.get("/dashboard/manager", verifyToken, verifyManager, getManagerDashboardRecord)
