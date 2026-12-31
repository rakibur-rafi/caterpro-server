import { Router } from "express"

import { verifyToken } from "../../middleware/verify-token.middleware.js"
import { getProfile, patchProfile } from "./profile.controller.js"

export const profileRoutes = Router()

profileRoutes.use("/users/me", verifyToken)
profileRoutes.get("/users/me", getProfile)
profileRoutes.patch("/users/me", patchProfile)
