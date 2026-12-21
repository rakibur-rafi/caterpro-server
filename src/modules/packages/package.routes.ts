import { Router } from "express"
import { verifyAdmin, verifyManager } from "../../middleware/verify-role.middleware.js"
import { verifyToken } from "../../middleware/verify-token.middleware.js"
import { createPackage, deleteAdminPackageRecord, deletePackage, getAdminPackageRecord, getPackage, listAdminPackageRecords, listPackages, patchAdminPackage, updatePackage } from "./package.controller.js"

export const packageRoutes = Router()
packageRoutes.use("/manager/packages", verifyToken, verifyManager)
packageRoutes.get("/manager/packages", listPackages)
packageRoutes.post("/manager/packages", createPackage)
packageRoutes.get("/manager/packages/:id", getPackage)
packageRoutes.patch("/manager/packages/:id", updatePackage)
packageRoutes.delete("/manager/packages/:id", deletePackage)
packageRoutes.use("/admin/packages", verifyToken, verifyAdmin)
packageRoutes.get("/admin/packages", listAdminPackageRecords)
packageRoutes.get("/admin/packages/:id", getAdminPackageRecord)
packageRoutes.patch("/admin/packages/:id", patchAdminPackage)
packageRoutes.delete("/admin/packages/:id", deleteAdminPackageRecord)
