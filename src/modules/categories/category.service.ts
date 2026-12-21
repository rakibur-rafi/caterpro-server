import { ObjectId, type Collection } from "mongodb"

import { ApiError } from "../../middleware/api-error.js"
import { getDb } from "../../db/mongodb.js"
import type { Category, CategoryInput } from "./category.types.js"

const text = (value: unknown, field: string, max: number, required = false) => {
  if (value === undefined && !required) return undefined
  if (typeof value !== "string") throw new ApiError(422, "VALIDATION_ERROR", `${field} must be text.`, [{ field, message: "Enter text." }])
  const cleaned = value.trim()
  if ((required && !cleaned) || cleaned.length > max) {
    throw new ApiError(422, "VALIDATION_ERROR", `${field} is invalid.`, [{ field, message: required && !cleaned ? "This field is required." : `Use ${max} characters or fewer.` }])
  }
  return cleaned
}

function parseInput(input: CategoryInput, partial: boolean) {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ApiError(422, "VALIDATION_ERROR", "Provide category fields as a JSON object.")
  }
  const allowedFields = new Set(["name", "slug", "description", "imageUrl", "active"])
  const unknownField = Object.keys(input).find((field) => !allowedFields.has(field))
  if (unknownField) throw new ApiError(422, "VALIDATION_ERROR", `The ${unknownField} field is not supported.`)
  const name = text(input.name, "name", 80, !partial)
  const rawSlug = text(input.slug, "slug", 90, !partial)
  const slug = rawSlug?.toLowerCase()
  if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new ApiError(422, "VALIDATION_ERROR", "Slug is invalid.", [{ field: "slug", message: "Use lowercase letters, numbers, and hyphens." }])
  }
  const description = text(input.description, "description", 500)
  const imageUrl = text(input.imageUrl, "imageUrl", 2048)
  if (imageUrl) {
    let valid = false
    try {
      const url = new URL(imageUrl)
      valid = url.protocol === "https:" && url.hostname === "i.ibb.co"
    } catch { /* invalid URL */ }
    if (!valid) throw new ApiError(422, "VALIDATION_ERROR", "Image URL is invalid.", [{ field: "imageUrl", message: "Choose an image uploaded through CaterPro." }])
  }
  if (input.active !== undefined && typeof input.active !== "boolean") {
    throw new ApiError(422, "VALIDATION_ERROR", "Active must be true or false.", [{ field: "active", message: "Choose a valid status." }])
  }
  return {
    ...(name !== undefined ? { name } : {}),
    ...(slug !== undefined ? { slug } : {}),
    ...(description !== undefined ? { description } : {}),
    ...(imageUrl !== undefined ? { imageUrl } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
  }
}

function categories() {
  return getDb().collection<Category>("categories")
}

function mapWriteError(error: unknown): never {
  if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
    throw new ApiError(409, "CONFLICT", "A category with this slug already exists.", [{ field: "slug", message: "Choose a different slug." }])
  }
  throw error
}

export async function listCategories(activeOnly: boolean) {
  return categories().find(activeOnly ? { active: true } : {}).sort({ name: 1 }).toArray()
}

export async function createCategory(input: CategoryInput) {
  const values = parseInput(input, false)
  const now = new Date()
  const category: Omit<Category, "_id"> = { name: values.name!, slug: values.slug!, active: true, createdAt: now, updatedAt: now, ...values }
  try {
    const result = await categories().insertOne(category as Category)
    return { ...category, _id: result.insertedId }
  } catch (error) { mapWriteError(error) }
}

export async function updateCategory(id: string, input: CategoryInput) {
  if (!ObjectId.isValid(id)) throw new ApiError(422, "VALIDATION_ERROR", "Category ID is invalid.")
  const values = parseInput(input, true)
  if (!Object.keys(values).length) throw new ApiError(422, "VALIDATION_ERROR", "Provide at least one category field to update.")
  try {
    const result = await categories().findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { ...values, updatedAt: new Date() } },
      { returnDocument: "after" },
    )
    if (!result) throw new ApiError(404, "NOT_FOUND", "Category not found.")
    return result
  } catch (error) { mapWriteError(error) }
}

export async function deleteCategory(id: string) {
  if (!ObjectId.isValid(id)) throw new ApiError(422, "VALIDATION_ERROR", "Category ID is invalid.")
  const categoryId = new ObjectId(id)
  const db = getDb()
  const reference = await db.collection("packages").findOne({ categoryId }, { projection: { _id: 1 } })
  if (reference) {
    const result = await categories().findOneAndUpdate(
      { _id: categoryId },
      { $set: { active: false, updatedAt: new Date() } },
      { returnDocument: "after" },
    )
    if (!result) throw new ApiError(404, "NOT_FOUND", "Category not found.")
    return { category: result, deactivated: true }
  }
  const result = await categories().findOneAndDelete({ _id: categoryId })
  if (!result) throw new ApiError(404, "NOT_FOUND", "Category not found.")
  return { category: result, deactivated: false }
}
