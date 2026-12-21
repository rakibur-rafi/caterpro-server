import type { ObjectId } from "mongodb"

export type Category = {
  _id: ObjectId
  name: string
  slug: string
  description?: string
  imageUrl?: string
  active: boolean
  createdAt: Date
  updatedAt: Date
}

export type CategoryInput = {
  name?: unknown
  slug?: unknown
  description?: unknown
  imageUrl?: unknown
  active?: unknown
}

export function serializeCategory(category: Category) {
  return {
    id: category._id.toHexString(),
    name: category.name,
    slug: category.slug,
    ...(category.description ? { description: category.description } : {}),
    ...(category.imageUrl ? { imageUrl: category.imageUrl } : {}),
    active: category.active,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
  }
}
