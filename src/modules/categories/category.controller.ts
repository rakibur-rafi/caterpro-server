import type { RequestHandler } from "express"

import { ApiError } from "../../middleware/api-error.js"
import { createCategory, deleteCategory, listCategories, updateCategory } from "./category.service.js"
import { serializeCategory, type CategoryInput } from "./category.types.js"

function categoryId(value: string | string[] | undefined) {
  if (typeof value !== "string") throw new ApiError(422, "VALIDATION_ERROR", "Category ID is invalid.")
  return value
}

export const getCategories: RequestHandler = async (request, response) => {
  const rows = await listCategories(request.path.startsWith("/admin/"))
  response.json({ data: rows.map(serializeCategory) })
}

export const postCategory: RequestHandler = async (request, response) => {
  const category = await createCategory(request.body as CategoryInput)
  response.status(201).json({ data: serializeCategory(category) })
}

export const patchCategory: RequestHandler = async (request, response) => {
  const category = await updateCategory(categoryId(request.params.id), request.body as CategoryInput)
  response.json({ data: serializeCategory(category) })
}

export const removeCategory: RequestHandler = async (request, response) => {
  const result = await deleteCategory(categoryId(request.params.id))
  response.json({ data: { category: serializeCategory(result.category), deactivated: result.deactivated } })
}
