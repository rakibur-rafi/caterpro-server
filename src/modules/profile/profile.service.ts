import { ObjectId } from "mongodb"

import { getDb } from "../../db/mongodb.js"
import { ApiError } from "../../middleware/api-error.js"
import type { ProfileInput, ProfileUser } from "./profile.types.js"

const users = () => getDb().collection<ProfileUser>("user")

export async function getMyProfile(userId: string) {
  const id = /^[\da-f]{24}$/i.test(userId) ? new ObjectId(userId) : userId
  const user = await users().findOne({ _id: id })
  if (!user) throw new ApiError(404, "NOT_FOUND", "Profile not found.")
  return user
}

function text(value: unknown, field: string, maxLength: number, required = false) {
  if (typeof value !== "string") throw new ApiError(422, "VALIDATION_ERROR", `${field} must be text.`)
  const normalized = value.trim()
  if (normalized.length > maxLength || (required && normalized.length === 0)) {
    throw new ApiError(422, "VALIDATION_ERROR", `${field} is invalid.`, [{ field, message: required ? `Enter a value up to ${maxLength} characters.` : `Use ${maxLength} characters or fewer.` }])
  }
  return normalized
}

export async function updateMyProfile(userId: string, input: ProfileInput) {
  if (typeof input !== "object" || input === null || Array.isArray(input)) throw new ApiError(422, "VALIDATION_ERROR", "Provide profile fields as a JSON object.")
  const keys = Object.keys(input)
  const allowed = new Set(["name", "phone", "address", "image"])
  if (!keys.length || keys.some((key) => !allowed.has(key))) throw new ApiError(422, "VALIDATION_ERROR", "Only name, phone, address, and profile image can be updated.")

  const set: Record<string, unknown> = { updatedAt: new Date() }
  const unset: Record<string, ""> = {}
  if (Object.hasOwn(input, "name")) set.name = text(input.name, "name", 100, true)
  if (Object.hasOwn(input, "phone")) {
    const phone = text(input.phone, "phone", 30)
    if (phone) set.phone = phone
    else unset.phone = ""
  }
  if (Object.hasOwn(input, "address")) {
    const address = text(input.address, "address", 300)
    if (address) set.address = address
    else unset.address = ""
  }
  if (Object.hasOwn(input, "image")) {
    if (input.image === null || input.image === "") unset.image = ""
    else {
      const image = text(input.image, "image", 2048, true)
      let valid = false
      try {
        const url = new URL(image)
        valid = url.protocol === "https:" && url.hostname === "i.ibb.co"
      } catch { /* rejected below */ }
      if (!valid) throw new ApiError(422, "VALIDATION_ERROR", "Profile image must be uploaded through CaterPro.", [{ field: "image", message: "Choose an image uploaded through CaterPro." }])
      set.image = image
    }
  }

  const id = /^[\da-f]{24}$/i.test(userId) ? new ObjectId(userId) : userId
  const update: { $set: Record<string, unknown>; $unset?: Record<string, ""> } = { $set: set }
  if (Object.keys(unset).length) update.$unset = unset
  const user = await users().findOneAndUpdate({ _id: id }, update, { returnDocument: "after" })
  if (!user) throw new ApiError(404, "NOT_FOUND", "Profile not found.")
  return user
}
