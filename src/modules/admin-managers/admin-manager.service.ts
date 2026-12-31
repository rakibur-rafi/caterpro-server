import { ObjectId, type Filter } from "mongodb"
import { getDb } from "../../db/mongodb.js"
import { ApiError } from "../../middleware/api-error.js"
import { serializeBooking, type Booking } from "../bookings/booking.types.js"
import { serializePackageWithCategory } from "../packages/package.service.js"
import type { CateringPackage } from "../packages/package.types.js"
import type { AccountUser } from "../admin-users/admin-user.types.js"
import { serializeAdminUser } from "../admin-users/admin-user.types.js"

function parsePage(value: unknown, fallback: number, max = 100) {
  if (value === undefined) return fallback
  if (typeof value !== "string" || !/^\d+$/.test(value)) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid.")
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid.")
  return parsed
}
function managerId(value: string) {
  if (!/^[\da-f]{24}$/i.test(value)) throw new ApiError(422, "VALIDATION_ERROR", "Manager ID is invalid.")
  return new ObjectId(value)
}
function escaped(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") }

export async function listManagers(query: Record<string, unknown>) {
  const page = parsePage(query.page, 1)
  const limit = parsePage(query.limit, 12, 100)
  const search = query.search === undefined ? "" : typeof query.search === "string" && query.search.length <= 100 ? query.search.trim() : (() => { throw new ApiError(422, "VALIDATION_ERROR", "Search is invalid.") })()
  const status = query.status === undefined || query.status === "all" ? undefined : query.status
  if (status !== undefined && status !== "active" && status !== "inactive" && status !== "suspended") throw new ApiError(422, "VALIDATION_ERROR", "Manager status is invalid.")
  const filter: Filter<AccountUser> = { role: "manager" }
  const conditions: Filter<AccountUser>[] = []
  if (status === "active") conditions.push({ $or: [{ status: "active" }, { status: { $exists: false } }] })
  else if (status) conditions.push({ status })
  if (search) { const term = new RegExp(escaped(search), "i"); conditions.push({ $or: [{ name: term }, { email: term }] }) }
  if (conditions.length) filter.$and = conditions
  const db = getDb()
  const [rows, totalItems] = await Promise.all([
    db.collection<AccountUser>("user").aggregate([
      { $match: filter },
      { $sort: { name: 1, _id: 1 } },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      { $lookup: { from: "packages", let: { managerId: "$_id" }, pipeline: [{ $match: { $expr: { $eq: ["$managerUserId", "$$managerId"] }, deletedAt: { $exists: false } } }, { $count: "count" }], as: "packageTotals" } },
      { $lookup: { from: "bookings", let: { managerId: "$_id" }, pipeline: [{ $match: { $expr: { $eq: ["$managerUserId", "$$managerId"] } } }, { $count: "count" }], as: "bookingTotals" } },
      { $project: { name: 1, email: 1, image: 1, phone: 1, emailVerified: 1, role: 1, status: 1, createdAt: 1, packageCount: { $ifNull: [{ $arrayElemAt: ["$packageTotals.count", 0] }, 0] }, bookingCount: { $ifNull: [{ $arrayElemAt: ["$bookingTotals.count", 0] }, 0] } } },
    ]).toArray(),
    db.collection<AccountUser>("user").countDocuments(filter),
  ])
  return { managers: rows.map((row) => ({ ...serializeAdminUser(row as AccountUser), packageCount: row.packageCount as number, bookingCount: row.bookingCount as number })), meta: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) } }
}

export async function getManager(id: string) {
  const _id = managerId(id)
  const db = getDb()
  const [manager, packageCount, bookingCount, packages, bookings] = await Promise.all([
    db.collection<AccountUser>("user").findOne({ _id, role: "manager" }, { projection: { name: 1, email: 1, image: 1, phone: 1, emailVerified: 1, role: 1, status: 1, createdAt: 1, statusHistory: 1 } }),
    db.collection<CateringPackage>("packages").countDocuments({ managerUserId: _id, deletedAt: { $exists: false } }),
    db.collection<Booking>("bookings").countDocuments({ managerUserId: _id }),
    db.collection<CateringPackage>("packages").find({ managerUserId: _id, deletedAt: { $exists: false } }).sort({ updatedAt: -1 }).limit(8).toArray(),
    db.collection<Booking>("bookings").find({ managerUserId: _id }).sort({ createdAt: -1 }).limit(8).toArray(),
  ])
  if (!manager) throw new ApiError(404, "NOT_FOUND", "Manager not found.")
  const packageRows = await Promise.all(packages.map(serializePackageWithCategory))
  return { manager: serializeAdminUser(manager), packageCount, bookingCount, packages: packageRows, bookings: bookings.map(serializeBooking) }
}

export async function setManagerStatus(id: string, actorId: string, status: unknown) {
  if (status !== "active" && status !== "inactive") throw new ApiError(422, "VALIDATION_ERROR", "Manager status must be active or inactive.")
  const _id = managerId(id)
  const actor = /^[\da-f]{24}$/i.test(actorId) ? new ObjectId(actorId) : actorId
  const now = new Date()
  const collection = getDb().collection<AccountUser>("user")
  const current = await collection.findOne({ _id, role: "manager" }, { projection: { name: 1, email: 1, image: 1, phone: 1, emailVerified: 1, role: 1, status: 1, createdAt: 1 } })
  if (!current) throw new ApiError(404, "NOT_FOUND", "Manager not found.")
  const fromStatus = current.status === "inactive" || current.status === "suspended" ? current.status : "active"
  if (fromStatus === status) return serializeAdminUser(current)
  const currentStatusFilter = current.status === undefined ? { status: { $exists: false } } : { status: current.status }
  const result = await getDb().collection<AccountUser>("user").findOneAndUpdate(
    { _id, role: "manager", ...currentStatusFilter },
    { $set: { status, updatedAt: now }, $push: { statusHistory: { fromStatus, toStatus: status, actorId: actor, changedAt: now } } },
    { returnDocument: "after", projection: { name: 1, email: 1, image: 1, phone: 1, emailVerified: 1, role: 1, status: 1, createdAt: 1 } },
  )
  if (!result) throw new ApiError(409, "CONFLICT", "This manager account changed. Refresh and try again.")
  return serializeAdminUser(result)
}
