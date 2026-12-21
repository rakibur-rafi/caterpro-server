import { Router } from "express"

import { verifyAdmin } from "../../middleware/verify-role.middleware.js"
import { verifyToken } from "../../middleware/verify-token.middleware.js"
import { getAdminCustomer, getAdminCustomers, updateAdminCustomerRole } from "./admin-user.controller.js"

export const adminUserRoutes = Router()

adminUserRoutes.use("/admin/users", verifyToken, verifyAdmin)
adminUserRoutes.get("/admin/users", getAdminCustomers)
adminUserRoutes.get("/admin/users/:id", getAdminCustomer)
adminUserRoutes.patch("/admin/users/:id", updateAdminCustomerRole)
