import { ObjectId, type Filter } from "mongodb"
import { getDb } from "../../db/mongodb.js"
import { ApiError } from "../../middleware/api-error.js"
import { serializeBooking, type Booking } from "../bookings/booking.types.js"

const bookingStatuses = ["Pending", "Confirmed", "Rejected", "Cancelled", "Preparation", "In Progress", "Completed"] as const
const paymentStatuses = ["Pending", "Paid", "Failed", "Refunded"] as const
function escaped(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") }
function pageValue(value: unknown, fallback: number, maximum: number) {
  if (value === undefined) return fallback
  if (typeof value !== "string" || !/^\d+$/.test(value)) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid.")
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid.")
  return parsed
}

export async function listAdminBookings(query: Record<string, unknown>) {
  const page = pageValue(query.page, 1, Number.MAX_SAFE_INTEGER)
  const limit = pageValue(query.limit, 12, 100)
  const filter: Record<string, unknown> = {}
  if (query.search !== undefined) {
    if (typeof query.search !== "string" || query.search.length > 100) throw new ApiError(422, "VALIDATION_ERROR", "Customer search is invalid.")
    const search = query.search.trim()
    if (search) filter["customerSnapshot.name"] = new RegExp(escaped(search), "i")
  }
  if (query.managerId !== undefined && query.managerId !== "") {
    if (typeof query.managerId !== "string" || !/^[\da-f]{24}$/i.test(query.managerId)) throw new ApiError(422, "VALIDATION_ERROR", "Manager filter is invalid.")
    filter.managerUserId = new ObjectId(query.managerId)
  }
  if (query.bookingStatus !== undefined && query.bookingStatus !== "") {
    if (typeof query.bookingStatus !== "string" || !bookingStatuses.includes(query.bookingStatus as typeof bookingStatuses[number])) throw new ApiError(422, "VALIDATION_ERROR", "Booking status filter is invalid.")
    filter.status = query.bookingStatus
  }
  if (query.paymentStatus !== undefined && query.paymentStatus !== "") {
    if (typeof query.paymentStatus !== "string" || !paymentStatuses.includes(query.paymentStatus as typeof paymentStatuses[number])) throw new ApiError(422, "VALIDATION_ERROR", "Payment status filter is invalid.")
    filter.paymentStatus = query.paymentStatus
  }
  if (query.eventDate !== undefined && query.eventDate !== "") {
    if (typeof query.eventDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(query.eventDate)) throw new ApiError(422, "VALIDATION_ERROR", "Event date filter is invalid.")
    const start = new Date(`${query.eventDate}T00:00:00.000Z`)
    if (Number.isNaN(start.getTime()) || start.toISOString().slice(0, 10) !== query.eventDate) throw new ApiError(422, "VALIDATION_ERROR", "Event date filter is invalid.")
    const end = new Date(start.getTime() + 86_400_000)
    filter["event.date"] = { $gte: start, $lt: end }
  }
  const collection = getDb().collection<Booking>("bookings")
  const [rows, totalItems] = await Promise.all([
    collection.find(filter as Filter<Booking>).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    collection.countDocuments(filter as Filter<Booking>),
  ])
  return { rows: rows.map(serializeBooking), meta: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) } }
}

export async function getAdminBooking(id: string) {
  if (!/^[\da-f]{24}$/i.test(id)) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  const booking = await getDb().collection<Booking>("bookings").findOne({ _id: new ObjectId(id) })
  if (!booking) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  return serializeBooking(booking)
}

export async function cancelAdminBooking(id: string, actorId: string, noteValue: unknown) {
  if (!/^[\da-f]{24}$/i.test(id)) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  if (typeof noteValue !== "string" || noteValue.trim().length < 5 || noteValue.trim().length > 500) throw new ApiError(422, "VALIDATION_ERROR", "Provide a cancellation reason between 5 and 500 characters.")
  const bookingId = new ObjectId(id)
  const current = await getDb().collection<Booking>("bookings").findOne({ _id: bookingId })
  if (!current) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  if (current.paymentStatus === "Paid" || ["Completed", "Rejected", "Cancelled"].includes(current.status)) throw new ApiError(409, "CONFLICT", "Paid or closed bookings cannot be cancelled by an administrator.")
  const actor = /^[\da-f]{24}$/i.test(actorId) ? new ObjectId(actorId) : actorId
  const now = new Date()
  const updated = await getDb().collection<Booking>("bookings").findOneAndUpdate(
    { _id: bookingId, status: current.status, paymentStatus: { $ne: "Paid" } },
    { $set: { status: "Cancelled", updatedAt: now, "statusTimestamps.Cancelled": now }, $push: { statusHistory: { from: current.status, to: "Cancelled", actorId: actor as ObjectId, at: now, note: noteValue.trim() } } },
    { returnDocument: "after" },
  )
  if (!updated) throw new ApiError(409, "CONFLICT", "The booking changed. Refresh and try again.")
  return serializeBooking(updated)
}
