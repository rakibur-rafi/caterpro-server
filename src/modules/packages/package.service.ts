import { ObjectId } from "mongodb"
import { ApiError } from "../../middleware/api-error.js"
import { getDb } from "../../db/mongodb.js"
import type { CateringPackage, MenuItem, PackageInput, PackageStatus } from "./package.types.js"

const foodCategories = new Set(["Main Course", "Appetizer", "Dessert", "Beverage", "Side Dish", "Other"])
const statuses = new Set<PackageStatus>(["published", "unpublished"])
const text = (v: unknown, field: string, max: number, required = false): string | undefined => {
  if (v === undefined && !required) return undefined
  if (typeof v !== "string") throw new ApiError(422, "VALIDATION_ERROR", `${field} must be text.`)
  const s = v.trim()
  if ((required && !s) || s.length > max) throw new ApiError(422, "VALIDATION_ERROR", `${field} is invalid.`)
  return s
}
function imageUrl(v: unknown, field: string) {
  const s = text(v, field, 2048)
  if (s) { try { const u = new URL(s); if (u.protocol !== "https:" || u.hostname !== "i.ibb.co") throw 0 } catch { throw new ApiError(422, "VALIDATION_ERROR", `${field} must be an uploaded CaterPro image.`) } }
  return s
}
function parse(input: PackageInput, partial: boolean) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new ApiError(422, "VALIDATION_ERROR", "Provide package fields as a JSON object.")
  const allowed = new Set(["name", "description", "categoryId", "imageUrl", "pricePerPerson", "minimumGuests", "menuItems", "additionalInfo"])
  const unknown = Object.keys(input).find(k => !allowed.has(k)); if (unknown) throw new ApiError(422, "VALIDATION_ERROR", `The ${unknown} field is not supported.`)
  const name = text(input.name, "name", 120, !partial)
  const description = text(input.description, "description", 3000, !partial)
  let categoryId: ObjectId | undefined
  if (input.categoryId !== undefined || !partial) { if (typeof input.categoryId !== "string" || !ObjectId.isValid(input.categoryId)) throw new ApiError(422, "VALIDATION_ERROR", "Choose a valid category."); categoryId = new ObjectId(input.categoryId) }
  let pricePerPerson: number | undefined
  if (input.pricePerPerson !== undefined || !partial) { const n = Number(input.pricePerPerson); if (!Number.isFinite(n) || n <= 0 || n > 10000000 || Math.round(n * 100) !== n * 100) throw new ApiError(422, "VALIDATION_ERROR", "Price must be a positive BDT amount with up to two decimals."); pricePerPerson = n }
  let minimumGuests: number | undefined
  if (input.minimumGuests !== undefined || !partial) { const n = Number(input.minimumGuests); if (!Number.isInteger(n) || n < 1 || n > 100000) throw new ApiError(422, "VALIDATION_ERROR", "Minimum guest count must be a positive whole number."); minimumGuests = n }
  let menuItems: MenuItem[] | undefined
  if (input.menuItems !== undefined || !partial) {
    if (!Array.isArray(input.menuItems) || input.menuItems.length > 100) throw new ApiError(422, "VALIDATION_ERROR", "Add up to 100 menu items.")
    menuItems = input.menuItems.map((raw, i) => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new ApiError(422, "VALIDATION_ERROR", `Menu item ${i + 1} is invalid.`)
      const item = raw as Record<string, unknown>; const keys = Object.keys(item)
      if (keys.some(k => !["id", "name", "description", "foodCategory", "imageUrl"].includes(k))) throw new ApiError(422, "VALIDATION_ERROR", `Menu item ${i + 1} contains unsupported fields.`)
      const id = typeof item.id === "string" && ObjectId.isValid(item.id) ? new ObjectId(item.id) : new ObjectId()
      const category = text(item.foodCategory, `menuItems.${i}.foodCategory`, 60, true)!
      if (!foodCategories.has(category)) throw new ApiError(422, "VALIDATION_ERROR", `Menu item ${i + 1} has an invalid food category.`)
      return { _id: id, name: text(item.name, `menuItems.${i}.name`, 100, true)!, description: text(item.description, `menuItems.${i}.description`, 300), foodCategory: category, imageUrl: imageUrl(item.imageUrl, `menuItems.${i}.imageUrl`) }
    })
  }
  const image = imageUrl(input.imageUrl, "imageUrl")
  return Object.fromEntries(Object.entries({ name, description, categoryId, ...(input.imageUrl !== undefined || !partial ? { images: image ? [image] : [] } : {}), pricePerPerson, minimumGuests, menuItems, additionalInfo: text(input.additionalInfo, "additionalInfo", 2000) }).filter(([, value]) => value !== undefined))
}
function managerOwnerId(managerUserId: string) {
  return ObjectId.isValid(managerUserId) ? new ObjectId(managerUserId) : managerUserId
}
const packages = () => getDb().collection<CateringPackage>("packages")
async function validateCategory(categoryId?: ObjectId) { if (categoryId && !await getDb().collection("categories").findOne({ _id: categoryId, active: true })) throw new ApiError(422, "VALIDATION_ERROR", "Choose an active catering category.") }
export async function listManagerPackages(managerId: string, page: number, limit: number, status?: string) {
  const owner = managerOwnerId(managerId); const filter: Record<string, unknown> = { managerUserId: owner, deletedAt: { $exists: false } }
  if (status) { if (!statuses.has(status as PackageStatus)) throw new ApiError(422, "VALIDATION_ERROR", "Package status is invalid."); filter.status = status }
  const totalItems = await packages().countDocuments(filter); const rows = await packages().find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).toArray()
  return { rows, meta: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) } }
}
export async function getManagerPackage(managerId: string, id: string) {
  if (!ObjectId.isValid(id)) throw new ApiError(422, "VALIDATION_ERROR", "Package ID is invalid.")
  const owner = managerOwnerId(managerId); const row = await packages().findOne({ _id: new ObjectId(id), managerUserId: owner, deletedAt: { $exists: false } })
  if (!row) throw new ApiError(404, "NOT_FOUND", "Package not found."); return row
}
export async function createManagerPackage(managerId: string, input: PackageInput) {
  const owner = managerOwnerId(managerId); const v = parse(input, false) as Partial<CateringPackage> & { status?: PackageStatus }; await validateCategory(v.categoryId)
  const now = new Date(); const row: CateringPackage = { ...v, _id: new ObjectId(), managerUserId: owner, currency: "BDT", status: "unpublished", createdAt: now, updatedAt: now } as CateringPackage
  await packages().insertOne(row); return row
}
export async function updateManagerPackage(managerId: string, id: string, input: PackageInput) {
  if (!ObjectId.isValid(id)) throw new ApiError(422, "VALIDATION_ERROR", "Package ID is invalid.")
  const owner = managerOwnerId(managerId); const v = parse(input, true) as Partial<CateringPackage> & { status?: PackageStatus }; if (!Object.keys(v).length) throw new ApiError(422, "VALIDATION_ERROR", "Provide fields to update.")
  await validateCategory(v.categoryId)
  const result = await packages().findOneAndUpdate({ _id: new ObjectId(id), managerUserId: owner, deletedAt: { $exists: false } }, { $set: { ...v, updatedAt: new Date() } }, { returnDocument: "after" })
  if (!result) throw new ApiError(404, "NOT_FOUND", "Package not found."); return result
}
export async function deleteManagerPackage(managerId: string, id: string) {
  if (!ObjectId.isValid(id)) throw new ApiError(422, "VALIDATION_ERROR", "Package ID is invalid.")
  const owner = managerOwnerId(managerId)
  const packageId = new ObjectId(id)
  return removePackage(packageId, { managerUserId: owner })
}
async function removePackage(packageId: ObjectId, filter: Record<string, unknown>) {
  const query = { _id: packageId, ...filter }
  const exists = await packages().findOne(query, { projection: { _id: 1 } })
  if (!exists) throw new ApiError(404, "NOT_FOUND", "Package not found.")
  // Stop new booking eligibility before unlinking references. Booking snapshots remain untouched.
  await packages().updateOne(query, { $set: { status: "unpublished", updatedAt: new Date() } })
  if (await getDb().listCollections({ name: "bookings" }, { nameOnly: true }).hasNext()) {
    await getDb().collection("bookings").updateMany({ packageId }, { $unset: { packageId: "" } })
  }
  const result = await packages().deleteOne(query)
  if (!result.deletedCount) throw new ApiError(409, "CONFLICT", "The package changed while it was being deleted. Retry the action.")
  return { id: packageId.toHexString(), deleted: true as const }
}

export async function listAdminPackages(page: number, limit: number, status?: string) {
  const filter: Record<string, unknown> = { deletedAt: { $exists: false } }
  if (status) { if (!statuses.has(status as PackageStatus)) throw new ApiError(422, "VALIDATION_ERROR", "Package status is invalid."); filter.status = status }
  const totalItems = await packages().countDocuments(filter)
  const rows = await packages().find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).toArray()
  return { rows, meta: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) } }
}

export async function getAdminPackage(id: string) {
  if (!ObjectId.isValid(id)) throw new ApiError(422, "VALIDATION_ERROR", "Package ID is invalid.")
  const row = await packages().findOne({ _id: new ObjectId(id), deletedAt: { $exists: false } })
  if (!row) throw new ApiError(404, "NOT_FOUND", "Package not found.")
  return row
}

export async function updateAdminPackage(id: string, input: PackageInput) {
  if (!ObjectId.isValid(id)) throw new ApiError(422, "VALIDATION_ERROR", "Package ID is invalid.")
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new ApiError(422, "VALIDATION_ERROR", "Provide package fields as a JSON object.")
  const { status, ...packageInput } = input
  const values = parse(packageInput, true) as Partial<CateringPackage>
  if (status !== undefined && (typeof status !== "string" || !statuses.has(status as PackageStatus))) throw new ApiError(422, "VALIDATION_ERROR", "Status must be published or unpublished.")
  if (!Object.keys(values).length && status === undefined) throw new ApiError(422, "VALIDATION_ERROR", "Provide fields to update.")
  await validateCategory(values.categoryId)
  const updates = { ...values, ...(status !== undefined ? { status: status as PackageStatus } : {}), updatedAt: new Date() }
  const result = await packages().findOneAndUpdate({ _id: new ObjectId(id), deletedAt: { $exists: false } }, { $set: updates }, { returnDocument: "after" })
  if (!result) throw new ApiError(404, "NOT_FOUND", "Package not found.")
  return result
}

export async function deleteAdminPackage(id: string) {
  if (!ObjectId.isValid(id)) throw new ApiError(422, "VALIDATION_ERROR", "Package ID is invalid.")
  return removePackage(new ObjectId(id), { deletedAt: { $exists: false } })
}
