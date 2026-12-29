import { Router } from "express"
import { verifyToken } from "../../middleware/verify-token.middleware.js"
import { createCheckoutSession, listPaymentRecords, stripeWebhook } from "./payment.controller.js"

export const paymentRoutes = Router()
paymentRoutes.post("/bookings/:id/checkout", verifyToken, createCheckoutSession)
paymentRoutes.get("/payments", verifyToken, listPaymentRecords)
paymentRoutes.post("/webhooks/stripe", stripeWebhook)
