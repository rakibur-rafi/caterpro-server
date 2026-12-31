import { Router } from "express"
import { verifyAdmin } from "../../middleware/verify-role.middleware.js"
import { verifyToken } from "../../middleware/verify-token.middleware.js"
import { cancelBookingAsAdmin, getAdminBookingDetails, getAdminBookings } from "./admin-booking.controller.js"

export const adminBookingRoutes = Router()
adminBookingRoutes.use("/admin/bookings", verifyToken, verifyAdmin)
adminBookingRoutes.get("/admin/bookings", getAdminBookings)
adminBookingRoutes.get("/admin/bookings/:id", getAdminBookingDetails)
adminBookingRoutes.post("/admin/bookings/:id/cancel", cancelBookingAsAdmin)
