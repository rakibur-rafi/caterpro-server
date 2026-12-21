import { ObjectId, type Filter } from "mongodb"

import { getDb } from "../../db/mongodb.js"
import { ApiError } from "../../middleware/api-error.js"
import type { AccountUser, UserRoleInput } from "./admin-user.types.js"

const accountUsers = () => getDb().collection<AccountUser>("user")

function queryString(value: unknown, field: string, maxLength: number) {
  if (value === undefined) return ""
  if (typeof value !== "string" || value.length > maxLength) {
    throw new ApiError(422, "VALIDATION_ERROR", `${field} is invalid.`)
  }
  return value.trim()
}

function positiveInteger(value: unknown, field: string, fallback: number, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) return fallback
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw new ApiError(422, "VALIDATION_ERROR", `${field} must be a positive integer.`)
  }
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new ApiError(422, "VALIDATION_ERROR", `${field} is outside the supported range.`)
  }
  return parsed
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function userIdFilter(id: string): Filter<AccountUser> {
  if (!/^[\da-f]{24}$/i.test(id)) throw new ApiError(422, "VALIDATION_ERROR", "User ID is invalid.")
  return { _id: new ObjectId(id) }
}

export async function listCustomers(query: Record<string, unknown>) {
  const search = queryString(query.search, "search", 100)
  const page = positiveInteger(query.page, "page", 1)
  const limit = positiveInteger(query.limit, "limit", 12, 100)
  const filter: Filter<AccountUser> = { role: "customer" }
  if (search) {
    const term = new RegExp(escapeRegex(search), "i")
    filter.$or = [{ name: term }, { email: term }]
  }

  const collection = accountUsers()
  const [users, totalItems] = await Promise.all([
    collection.find(filter, {
      projection: { name: 1, email: 1, image: 1, emailVerified: 1, phone: 1, role: 1, status: 1, createdAt: 1 },
    }).sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).toArray(),
    collection.countDocuments(filter),
  ])

  return {
    users,
    meta: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
  }
}

export async function getCustomer(id: string) {
  const user = await accountUsers().findOne(
    { ...userIdFilter(id), role: "customer" },
    { projection: { name: 1, email: 1, image: 1, emailVerified: 1, phone: 1, role: 1, status: 1, createdAt: 1 } },
  )
  if (!user) throw new ApiError(404, "NOT_FOUND", "Customer not found.")
  return user
}

export async function promoteCustomer(id: string, actorId: string, input: UserRoleInput) {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ApiError(422, "VALIDATION_ERROR", "Provide a role as a JSON object.")
  }
  const keys = Object.keys(input)
  if (keys.length !== 1 || keys[0] !== "role") {
    throw new ApiError(422, "VALIDATION_ERROR", "Only the role field can be updated.")
  }
  if (input.role !== "manager" && input.role !== "admin") {
    throw new ApiError(422, "VALIDATION_ERROR", "Customers can be promoted to manager or admin.", [
      { field: "role", message: "Choose Manager or Admin." },
    ])
  }

  const target = userIdFilter(id)
  const now = new Date()
  const actorObjectId = /^[\da-f]{24}$/i.test(actorId) ? new ObjectId(actorId) : actorId
  const updated = await accountUsers().findOneAndUpdate(
    { ...target, role: "customer" },
    {
      $set: { role: input.role, updatedAt: now },
      $push: { roleHistory: { fromRole: "customer", toRole: input.role, actorId: actorObjectId, changedAt: now } },
    },
    { returnDocument: "after", projection: { name: 1, email: 1, image: 1, emailVerified: 1, phone: 1, role: 1, status: 1, createdAt: 1 } },
  )
  if (!updated) throw new ApiError(409, "CONFLICT", "This account is no longer a customer. Refresh the list and try again.")
  return updated
}
