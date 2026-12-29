import { ObjectId, type Filter } from "mongodb"
import { getDb } from "../../db/mongodb.js"
import { ApiError } from "../../middleware/api-error.js"
import type { AccountUser } from "../admin-users/admin-user.types.js"
import type { CateringPackage, MenuItem } from "../packages/package.types.js"
import { serializePackageWithCategory } from "../packages/package.service.js"
import type { Booking, BookingCreateInput, BookingStatus } from "./booking.types.js"

const bookings = () => getDb().collection<Booking>("bookings")
const transitions: Partial<Record<BookingStatus, BookingStatus[]>> = {
  Pending: ["Confirmed", "Rejected"],
  Confirmed: ["Preparation"],
  Preparation: ["In Progress"],
  "In Progress": ["Completed"],
}

function accountId(id: string) {
  if (!ObjectId.isValid(id)) throw new ApiError(401, "UNAUTHENTICATED", "Account identity is invalid.")
  return new ObjectId(id)
}
function requiredText(value: unknown, field: string, min: number, max: number) {
  if (typeof value !== "string") throw new ApiError(422, "VALIDATION_ERROR", `${field} is required.`)
  const result = value.trim()
  if (result.length < min || result.length > max) throw new ApiError(422, "VALIDATION_ERROR", `${field} is invalid.`)
  return result
}

function parseEvent(value: unknown, minimumGuests: number) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ApiError(422, "VALIDATION_ERROR", "Provide event details.")
  const input = value as Record<string, unknown>
  const allowed = new Set(["date", "timeZone", "location", "guestCount", "type", "contact", "instructions"])
  if (Object.keys(input).some((key) => !allowed.has(key))) throw new ApiError(422, "VALIDATION_ERROR", "An event field is not supported.")
  if (typeof input.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new ApiError(422, "VALIDATION_ERROR", "Choose a valid event date.")
  const date = new Date(`${input.date}T00:00:00.000Z`)
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== input.date) throw new ApiError(422, "VALIDATION_ERROR", "Choose a valid event date.")
  const timeZone = requiredText(input.timeZone ?? "Asia/Dhaka", "Time zone", 1, 100)
  try { new Intl.DateTimeFormat("en", { timeZone }).format(date) } catch { throw new ApiError(422, "VALIDATION_ERROR", "Choose a valid time zone.") }
  const guestCount = Number(input.guestCount)
  if (!Number.isSafeInteger(guestCount) || guestCount < minimumGuests || guestCount > 100000) throw new ApiError(422, "VALIDATION_ERROR", `Guest count must be at least ${minimumGuests}.`)
  const location = requiredText(input.location, "Event location", 3, 500)
  const type = input.type === undefined || input.type === "" ? undefined : requiredText(input.type, "Event type", 1, 80)
  const contact = input.contact === undefined || input.contact === "" ? undefined : requiredText(input.contact, "Contact details", 3, 160)
  const instructions = input.instructions === undefined || input.instructions === "" ? undefined : requiredText(input.instructions, "Special instructions", 1, 2000)
  return { date, timeZone, location, guestCount, ...(type ? { type } : {}), ...(contact ? { contact } : {}), ...(instructions ? { instructions } : {}) }
}

export async function createBooking(customerId: string, input: BookingCreateInput) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new ApiError(422, "VALIDATION_ERROR", "Provide booking details.")
  if (Object.keys(input).some((key) => !["packageId", "event"].includes(key))) throw new ApiError(422, "VALIDATION_ERROR", "Booking totals and status are calculated by CaterPro.")
  if (typeof input.packageId !== "string" || !ObjectId.isValid(input.packageId)) throw new ApiError(422, "VALIDATION_ERROR", "Choose a valid package.")

  const db = getDb()
  const pkg = await db.collection<CateringPackage>("packages").findOne({ _id: new ObjectId(input.packageId), status: "published", deletedAt: { $exists: false } })
  if (!pkg) throw new ApiError(404, "NOT_FOUND", "This package is not available for booking.")
  const [customer, manager] = await Promise.all([
    db.collection<AccountUser>("user").findOne({ _id: accountId(customerId), role: "customer", $or: [{ status: "active" }, { status: { $exists: false } }] }, { projection: { name: 1, email: 1 } }),
    db.collection<AccountUser>("user").findOne({ _id: accountId(String(pkg.managerUserId)), role: "manager", $or: [{ status: "active" }, { status: { $exists: false } }] }, { projection: { name: 1 } }),
  ])
  if (!customer || !manager) throw new ApiError(404, "NOT_FOUND", "This package is not available for booking.")

  const event = parseEvent(input.event, pkg.minimumGuests)
  const packageView = await serializePackageWithCategory(pkg)
  const pricePerPersonMinor = Math.round(pkg.pricePerPerson * 100)
  const totalAmountMinor = pricePerPersonMinor * event.guestCount
  if (!Number.isSafeInteger(totalAmountMinor)) throw new ApiError(422, "VALIDATION_ERROR", "This booking amount is outside the supported range.")

  const now = new Date()
  const booking: Booking = {
    _id: new ObjectId(),
    customerUserId: accountId(customerId) as ObjectId,
    managerUserId: accountId(String(pkg.managerUserId)),
    packageId: pkg._id,
    packageSnapshot: {
      id: packageView.id,
      name: packageView.name,
      description: packageView.description,
      categoryName: packageView.categoryName,
      images: packageView.images,
      pricePerPerson: packageView.pricePerPerson,
      currency: packageView.currency,
      minimumGuests: packageView.minimumGuests,
      menuItems: packageView.menuItems,
      ...(packageView.additionalInfo ? { additionalInfo: packageView.additionalInfo } : {}),
    },
    customerSnapshot: { name: customer.name, email: customer.email },
    managerSnapshot: { name: manager.name },
    event,
    currency: "BDT",
    pricePerPersonMinor,
    totalAmountMinor,
    status: "Pending",
    paymentStatus: "Pending",
    statusHistory: [{ to: "Pending", actorId: accountId(customerId) as ObjectId, at: now }],
    statusTimestamps: { Pending: now },
    createdAt: now,
    updatedAt: now,
  }
  await bookings().insertOne(booking)
  return booking
}

export async function listBookings(userId: string, role: "customer" | "manager", page: number, limit: number, events = false) {
  const field = role === "customer" ? "customerUserId" : "managerUserId"
  const filter: Filter<Booking> = { [field]: accountId(userId) } as Filter<Booking>
  if (events) filter.status = { $in: ["Confirmed", "Preparation", "In Progress", "Completed"] }
  const [totalItems, rows] = await Promise.all([
    bookings().countDocuments(filter),
    bookings().find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
  ])
  return { rows, meta: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) } }
}

export async function getBookingForUser(id: string, userId: string, role: "customer" | "manager") {
  if (!ObjectId.isValid(id)) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  const ownerField = role === "customer" ? "customerUserId" : "managerUserId"
  const booking = await bookings().findOne({ _id: new ObjectId(id), [ownerField]: accountId(userId) } as Filter<Booking>)
  if (!booking) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  return booking
}

export async function cancelBooking(id: string, customerId: string) {
  if (!ObjectId.isValid(id)) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  const now = new Date()
  const result = await bookings().findOneAndUpdate(
    { _id: new ObjectId(id), customerUserId: accountId(customerId), status: "Pending" },
    { $set: { status: "Cancelled", updatedAt: now, "statusTimestamps.Cancelled": now }, $push: { statusHistory: { from: "Pending", to: "Cancelled", actorId: accountId(customerId) as ObjectId, at: now } } },
    { returnDocument: "after" },
  )
  if (result) return result
  const exists = await bookings().findOne({ _id: new ObjectId(id), customerUserId: accountId(customerId) }, { projection: { status: 1 } })
  if (!exists) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  throw new ApiError(409, "CONFLICT", "Only pending booking requests can be cancelled.")
}

export async function transitionBooking(id: string, managerId: string, toStatus: unknown, noteValue?: unknown) {
  if (!ObjectId.isValid(id)) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  if (typeof toStatus !== "string" || !["Confirmed", "Rejected", "Preparation", "In Progress", "Completed"].includes(toStatus)) throw new ApiError(422, "VALIDATION_ERROR", "Choose a valid next booking status.")
  const note = noteValue === undefined || noteValue === "" ? undefined : requiredText(noteValue, "Note", 1, 500)
  const bookingId = new ObjectId(id)
  const managerObjectId = accountId(managerId)
  const current = await bookings().findOne({ _id: bookingId, managerUserId: managerObjectId })
  if (!current) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  const allowed = transitions[current.status] ?? []
  if (!allowed.includes(toStatus as BookingStatus)) throw new ApiError(409, "CONFLICT", `A booking in ${current.status} cannot move to ${toStatus}.`)
  const now = new Date()
  const result = await bookings().findOneAndUpdate(
    { _id: bookingId, managerUserId: managerObjectId, status: current.status },
    { $set: { status: toStatus as BookingStatus, updatedAt: now, [`statusTimestamps.${toStatus}`]: now }, $push: { statusHistory: { from: current.status, to: toStatus as BookingStatus, actorId: managerObjectId as ObjectId, at: now, ...(note ? { note } : {}) } } },
    { returnDocument: "after" },
  )
  if (!result) throw new ApiError(409, "CONFLICT", "The booking changed. Refresh and try again.")
  return result
}

export async function getCustomerDashboard(customerId: string) {
  const rows = await bookings().find({ customerUserId: accountId(customerId) }).sort({ createdAt: -1 }).limit(1000).toArray()
  const totalAmountPaidMinor = rows.filter((booking) => booking.paymentStatus === "Paid").reduce((sum, booking) => sum + booking.totalAmountMinor, 0)
  return {
    totalBookings: rows.length,
    pendingRequests: rows.filter((booking) => booking.status === "Pending").length,
    confirmedBookings: rows.filter((booking) => ["Confirmed", "Preparation", "In Progress"].includes(booking.status)).length,
    completedEvents: rows.filter((booking) => booking.status === "Completed").length,
    totalAmountPaidMinor,
    recentBookings: rows.slice(0, 5),
  }
}
