import { Router } from "express"

import { verifyManager } from "../../middleware/verify-role.middleware.js"
import { verifyToken } from "../../middleware/verify-token.middleware.js"
import { listManagerPaymentOverviewRecord } from "./manager-payment.controller.js"

export const managerPaymentRoutes = Router()
managerPaymentRoutes.get("/manager/payments", verifyToken, verifyManager, listManagerPaymentOverviewRecord)
