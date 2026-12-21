import type { ObjectId } from "mongodb"

export type PackageStatus = "published" | "unpublished"
export type MenuItem = { _id: ObjectId; name: string; description?: string; foodCategory: string; imageUrl?: string }
export type CateringPackage = {
  _id: ObjectId; managerUserId: ObjectId | string; name: string; description: string
  categoryId: ObjectId; images: string[]; pricePerPersonMinor: number; currency: "BDT"; minimumGuests: number
  menuItems: MenuItem[]; additionalInfo?: string; status: PackageStatus; createdAt: Date; updatedAt: Date; deletedAt?: Date
}
export type PackageInput = Record<string, unknown>

export function serializePackage(value: CateringPackage) {
  return {
    id: value._id.toHexString(), name: value.name,
    description: value.description, categoryId: value.categoryId.toHexString(), images: value.images,
    pricePerPersonMinor: value.pricePerPersonMinor, currency: value.currency, minimumGuests: value.minimumGuests,
    menuItems: value.menuItems.map(item => ({ id: item._id.toHexString(), name: item.name,
      ...(item.description ? { description: item.description } : {}), foodCategory: item.foodCategory,
      ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}) })),
    ...(value.additionalInfo ? { additionalInfo: value.additionalInfo } : {}), status: value.status,
    createdAt: value.createdAt.toISOString(), updatedAt: value.updatedAt.toISOString(),
  }
}
