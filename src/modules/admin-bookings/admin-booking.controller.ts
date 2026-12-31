import type { RequestHandler } from "express"
import { ApiError } from "../../middleware/api-error.js"
import { cancelAdminBooking, getAdminBooking, listAdminBookings } from "./admin-booking.service.js"

export const getAdminBookings: RequestHandler = async (request, response) => {
  const result = await listAdminBookings(request.query as Record<string, unknown>)
  response.json({ data: result.rows, meta: result.meta })
}
export const getAdminBookingDetails: RequestHandler = async (request, response) => {
  if (typeof request.params.id !== "string") throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  response.json({ data: await getAdminBooking(request.params.id) })
}
export const cancelBookingAsAdmin: RequestHandler = async (request, response) => {
  if (!response.locals.authUser) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.")
  if (typeof request.params.id !== "string" || !request.body || typeof request.body !== "object" || Array.isArray(request.body) || Object.keys(request.body).length !== 1 || !Object.hasOwn(request.body, "reason")) throw new ApiError(422, "VALIDATION_ERROR", "Provide a cancellation reason.")
  response.json({ data: await cancelAdminBooking(request.params.id, response.locals.authUser.id, request.body.reason) })
}
