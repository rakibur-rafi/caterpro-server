import { Router } from "express"

import { verifyAdmin } from "../../middleware/verify-role.middleware.js"
import { verifyToken } from "../../middleware/verify-token.middleware.js"
import { getCategories, patchCategory, postCategory, removeCategory } from "./category.controller.js"

export const categoryRoutes = Router()

categoryRoutes.get("/categories", getCategories)
categoryRoutes.use("/admin/categories", verifyToken, verifyAdmin)
categoryRoutes.get("/admin/categories", getCategories)
categoryRoutes.post("/admin/categories", postCategory)
categoryRoutes.patch("/admin/categories/:id", patchCategory)
categoryRoutes.delete("/admin/categories/:id", removeCategory)
