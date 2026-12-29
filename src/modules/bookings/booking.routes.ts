import { Router } from "express"
import { verifyCustomer, verifyManager } from "../../middleware/verify-role.middleware.js"
import { verifyToken } from "../../middleware/verify-token.middleware.js"
import { cancelBookingRecord, createBookingRecord, getBookingRecord, getCustomerDashboardRecord, listBookingRecords, listManagerEvents, transitionBookingRecord } from "./booking.controller.js"

export const bookingRoutes = Router()
bookingRoutes.post("/bookings", verifyToken, verifyCustomer, createBookingRecord)
bookingRoutes.get("/bookings", verifyToken, listBookingRecords)
bookingRoutes.get("/bookings/:id", verifyToken, getBookingRecord)
bookingRoutes.post("/bookings/:id/cancel", verifyToken, verifyCustomer, cancelBookingRecord)
bookingRoutes.post("/manager/bookings/:id/transition", verifyToken, verifyManager, transitionBookingRecord)
bookingRoutes.get("/manager/bookings", verifyToken, verifyManager, listBookingRecords)
bookingRoutes.get("/manager/events", verifyToken, verifyManager, listManagerEvents)
bookingRoutes.get("/dashboard/customer", verifyToken, verifyCustomer, getCustomerDashboardRecord)
