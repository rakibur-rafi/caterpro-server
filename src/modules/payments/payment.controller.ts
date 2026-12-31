import type { RequestHandler } from "express"
import { ApiError } from "../../middleware/api-error.js"
import { createCheckout, listPayments, processStripeWebhook, refreshBookingPayment } from "./payment.service.js"
import { serializePayment } from "./payment.types.js"

export const createCheckoutSession: RequestHandler = async (request, response) => {
  const user = response.locals.authUser
  if (!user || user.role !== "customer") throw new ApiError(user ? 403 : 401, user ? "FORBIDDEN" : "UNAUTHENTICATED", "Sign in as a customer to continue.")
  if (typeof request.params.id !== "string") throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  response.json({ data: await createCheckout(user.id, request.params.id) })
}

export const listPaymentRecords: RequestHandler = async (request, response) => {
  const user = response.locals.authUser
  if (!user || (user.role !== "customer" && user.role !== "manager")) throw new ApiError(user ? 403 : 401, user ? "FORBIDDEN" : "UNAUTHENTICATED", "Sign in to view payment history.")
  const rows = await listPayments(user.id, user.role)
  response.json({ data: rows.map(serializePayment) })
}

export const refreshBookingPaymentStatus: RequestHandler = async (request, response) => {
  const user = response.locals.authUser
  if (!user || user.role !== "customer") throw new ApiError(user ? 403 : 401, user ? "FORBIDDEN" : "UNAUTHENTICATED", "Sign in as a customer to check payment status.")
  if (typeof request.params.id !== "string") throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  response.json({ data: await refreshBookingPayment(user.id, request.params.id) })
}

export const stripeWebhook: RequestHandler = async (request, response) => {
  if (!Buffer.isBuffer(request.body)) throw new ApiError(400, "INVALID_WEBHOOK", "Stripe webhook body is invalid.")
  const result = await processStripeWebhook(request.body, request.get("stripe-signature"))
  response.json({ data: result })
}
