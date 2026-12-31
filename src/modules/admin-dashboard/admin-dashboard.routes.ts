import { Router } from "express"
import { verifyAdmin } from "../../middleware/verify-role.middleware.js"
import { verifyToken } from "../../middleware/verify-token.middleware.js"
import { getAdminDashboardRecord } from "./admin-dashboard.controller.js"

export const adminDashboardRoutes = Router()
adminDashboardRoutes.get("/dashboard/admin", verifyToken, verifyAdmin, getAdminDashboardRecord)
