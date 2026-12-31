import type { RequestHandler } from "express"
import { ApiError } from "../../middleware/api-error.js"
import { cancelBooking, createBooking, getBookingForUser, getCustomerDashboard, listBookings, transitionBooking } from "./booking.service.js"
import { serializeBooking, type BookingCreateInput } from "./booking.types.js"

function identity(user: { id: string; role: "customer" | "manager" | "admin" } | undefined, role?: "customer" | "manager") {
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.")
  if (role && user.role !== role) throw new ApiError(403, "FORBIDDEN", "You do not have permission to perform this action.")
  return user
}
function routeId(value: string | string[] | undefined) {
  if (typeof value !== "string") throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  return value
}
function pagination(query: Record<string, unknown>) {
  const page = Number(query.page ?? 1)
  const limit = Number(query.limit ?? 12)
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid.")
  return { page, limit }
}

export const createBookingRecord: RequestHandler = async (request, response) => {
  const user = identity(response.locals.authUser, "customer")
  const booking = await createBooking(user.id, request.body as BookingCreateInput)
  response.status(201).json({ data: serializeBooking(booking) })
}
export const listBookingRecords: RequestHandler = async (request, response) => {
  const user = identity(response.locals.authUser)
  if (user.role !== "customer" && user.role !== "manager") throw new ApiError(403, "FORBIDDEN", "You do not have permission to view bookings.")
  const { page, limit } = pagination(request.query)
  const result = await listBookings(user.id, user.role, page, limit)
  response.json({ data: result.rows.map(serializeBooking), meta: result.meta })
}
export const getBookingRecord: RequestHandler = async (request, response) => {
  const user = identity(response.locals.authUser)
  if (user.role !== "customer" && user.role !== "manager") throw new ApiError(403, "FORBIDDEN", "You do not have permission to view bookings.")
  const booking = await getBookingForUser(routeId(request.params.id), user.id, user.role)
  response.json({ data: serializeBooking(booking) })
}
export const cancelBookingRecord: RequestHandler = async (request, response) => {
  const user = identity(response.locals.authUser, "customer")
  const booking = await cancelBooking(routeId(request.params.id), user.id)
  response.json({ data: serializeBooking(booking) })
}
export const transitionBookingRecord: RequestHandler = async (request, response) => {
  const user = identity(response.locals.authUser, "manager")
  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body) || Object.keys(request.body).some((key) => !["toStatus", "note"].includes(key))) throw new ApiError(422, "VALIDATION_ERROR", "Provide a valid booking status change.")
  const booking = await transitionBooking(routeId(request.params.id), user.id, request.body.toStatus, request.body.note)
  response.json({ data: serializeBooking(booking) })
}
export const listManagerEvents: RequestHandler = async (request, response) => {
  const user = identity(response.locals.authUser, "manager")
  const { page, limit } = pagination(request.query)
  const result = await listBookings(user.id, "manager", page, limit, true)
  response.json({ data: result.rows.map(serializeBooking), meta: result.meta })
}
export const getCustomerDashboardRecord: RequestHandler = async (request, response) => {
  const user = identity(response.locals.authUser, "customer")
  const result = await getCustomerDashboard(user.id)
  response.json({ data: { ...result, recentBookings: result.recentBookings.map(serializeBooking) } })
}
