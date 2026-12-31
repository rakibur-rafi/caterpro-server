import { Router } from "express"
import { verifyAdmin } from "../../middleware/verify-role.middleware.js"
import { verifyToken } from "../../middleware/verify-token.middleware.js"
import { getAdminPaymentDetails, getAdminPayments } from "./admin-payment.controller.js"

export const adminPaymentRoutes = Router()
adminPaymentRoutes.use("/admin/payments", verifyToken, verifyAdmin)
adminPaymentRoutes.get("/admin/payments", getAdminPayments)
adminPaymentRoutes.get("/admin/payments/:id", getAdminPaymentDetails)
