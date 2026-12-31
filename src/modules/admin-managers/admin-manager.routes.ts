import { Router } from "express"
import { verifyAdmin } from "../../middleware/verify-role.middleware.js"
import { verifyToken } from "../../middleware/verify-token.middleware.js"
import { getAdminManager, getAdminManagers, updateAdminManagerStatus } from "./admin-manager.controller.js"

export const adminManagerRoutes = Router()
adminManagerRoutes.use("/admin/managers", verifyToken, verifyAdmin)
adminManagerRoutes.get("/admin/managers", getAdminManagers)
adminManagerRoutes.get("/admin/managers/:id", getAdminManager)
adminManagerRoutes.patch("/admin/managers/:id/status", updateAdminManagerStatus)
