import { ObjectId } from "mongodb"
import { ApiError } from "../../middleware/api-error.js"
import { getDb } from "../../db/mongodb.js"
import { serializePackage, type CateringPackage, type MenuItem, type PackageInput, type PackageStatus } from "./package.types.js"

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
  const allowed = new Set(["name", "description", "categoryName", "imageUrl", "pricePerPerson", "minimumGuests", "menuItems", "additionalInfo"])
  const unknown = Object.keys(input).find(k => !allowed.has(k)); if (unknown) throw new ApiError(422, "VALIDATION_ERROR", `The ${unknown} field is not supported.`)
  const name = text(input.name, "name", 120, !partial)
  const description = text(input.description, "description", 3000, !partial)
  const categoryName = text(input.categoryName, "categoryName", 80, !partial)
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
  return Object.fromEntries(Object.entries({ name, description, categoryName, ...(input.imageUrl !== undefined || !partial ? { images: image ? [image] : [] } : {}), pricePerPerson, minimumGuests, menuItems, additionalInfo: text(input.additionalInfo, "additionalInfo", 2000) }).filter(([, value]) => value !== undefined))
}
function managerOwnerId(managerUserId: string) {
  return ObjectId.isValid(managerUserId) ? new ObjectId(managerUserId) : managerUserId
}
const packages = () => getDb().collection<CateringPackage>("packages")
async function validateCategory(categoryId?: ObjectId) { if (categoryId && !await getDb().collection("categories").findOne({ _id: categoryId, active: true })) throw new ApiError(422, "VALIDATION_ERROR", "Choose an active catering category.") }
function escapeRegex(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") }
async function resolveCategoryName(name: unknown) {
  if (typeof name !== "string" || !name.trim()) return undefined
  const matches = await getDb().collection("categories").find({ name: { $regex: `^${escapeRegex(name.trim())}$`, $options: "i" }, active: true }).limit(2).toArray()
  if (matches.length !== 1) throw new ApiError(422, "VALIDATION_ERROR", matches.length ? "This category name is ambiguous. Ask an administrator to make category names unique." : "Choose an active catering category.")
  const match = matches[0]
  if (!match) throw new ApiError(422, "VALIDATION_ERROR", "Choose an active catering category.")
  return match._id as ObjectId
}
async function parsePackageInput(input: PackageInput, partial: boolean) {
  const values = parse(input, partial) as Record<string, unknown>
  const categoryName = values.categoryName
  delete values.categoryName
  const categoryId = await resolveCategoryName(categoryName)
  return { ...values, ...(categoryId ? { categoryId } : {}) } as Partial<CateringPackage>
}
export async function serializePackageWithCategory(value: CateringPackage) {
  const category = await getDb().collection("categories").findOne({ _id: value.categoryId }, { projection: { name: 1 } })
  return serializePackage(value, typeof category?.name === "string" ? category.name : "Unavailable category")
}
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
  const owner = managerOwnerId(managerId); const v = await parsePackageInput(input, false); await validateCategory(v.categoryId)
  const now = new Date(); const row: CateringPackage = { ...v, _id: new ObjectId(), managerUserId: owner, currency: "BDT", status: "unpublished", createdAt: now, updatedAt: now } as CateringPackage
  await packages().insertOne(row); return row
}
export async function updateManagerPackage(managerId: string, id: string, input: PackageInput) {
  if (!ObjectId.isValid(id)) throw new ApiError(422, "VALIDATION_ERROR", "Package ID is invalid.")
  const owner = managerOwnerId(managerId); const v = await parsePackageInput(input, true); if (!Object.keys(v).length) throw new ApiError(422, "VALIDATION_ERROR", "Provide fields to update.")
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

export async function listAdminPackages(page: number, limit: number, status?: string, managerId?: string, search = "") {
  const filter: Record<string, unknown> = { deletedAt: { $exists: false } }
  if (status) { if (!statuses.has(status as PackageStatus)) throw new ApiError(422, "VALIDATION_ERROR", "Package status is invalid."); filter.status = status }
  if (managerId) { if (!ObjectId.isValid(managerId)) throw new ApiError(422, "VALIDATION_ERROR", "Manager ID is invalid."); filter.managerUserId = new ObjectId(managerId) }
  if (search) {
    if (search.length > 120) throw new ApiError(422, "VALIDATION_ERROR", "Package search is invalid.")
    const term = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    filter.$or = [{ name: { $regex: term, $options: "i" } }, { description: { $regex: term, $options: "i" } }]
  }
  const totalItems = await packages().countDocuments(filter)
  const rows = await packages().find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).toArray()
  return { rows, meta: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) } }
}

type PublicPackageQuery = {
  search?: string
  category?: string
  minPrice?: number
  maxPrice?: number
  sortBy?: "price" | "name"
  sortOrder?: "asc" | "desc"
  page: number
  limit: number
}

async function publicPackageView(row: CateringPackage) {
  if (!ObjectId.isValid(row.managerUserId)) return null
  const db = getDb()
  const [category, manager] = await Promise.all([
    db.collection("categories").findOne({ _id: row.categoryId, active: true }, { projection: { name: 1 } }),
    db.collection("user").findOne({ _id: new ObjectId(row.managerUserId), role: "manager", $or: [{ status: "active" }, { status: { $exists: false } }] }, { projection: { name: 1, image: 1 } }),
  ])
  if (!category || !manager) return null
  return {
    ...serializePackage(row, typeof category.name === "string" ? category.name : "Catering"),
    categoryName: typeof category.name === "string" ? category.name : "Catering",
    manager: { id: String(manager._id), name: typeof manager.name === "string" ? manager.name : "Catering manager", ...(typeof manager.image === "string" && manager.image ? { image: manager.image } : {}) },
  }
}

export async function listPublicPackages(query: PublicPackageQuery) {
  const filter: Record<string, unknown> = { status: "published", deletedAt: { $exists: false } }
  const category = query.category ? await getDb().collection("categories").findOne({ name: { $regex: `^${escapeRegex(query.category.trim())}$`, $options: "i" }, active: true }, { projection: { _id: 1 } }) : null
  if (query.search) filter.name = { $regex: query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" }
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.pricePerPerson = { ...(query.minPrice !== undefined ? { $gte: query.minPrice } : {}), ...(query.maxPrice !== undefined ? { $lte: query.maxPrice } : {}) }
  }
  const db = getDb()
  const activeManagers = await db.collection("user").find({ role: "manager", $or: [{ status: "active" }, { status: { $exists: false } }] }, { projection: { _id: 1 } }).toArray()
  filter.managerUserId = { $in: activeManagers.map((manager) => manager._id as ObjectId) }
  const categoryIds = category ? [category] : query.category ? [] : await db.collection("categories").find({ active: true }, { projection: { _id: 1 } }).toArray()
  filter.categoryId = { $in: categoryIds.map((row) => row._id) }
  const totalItems = await packages().countDocuments(filter)
  const sortField = query.sortBy === "name" ? "name" : "pricePerPerson"
  const rows = await packages().find(filter).sort({ [sortField]: query.sortOrder === "desc" ? -1 : 1, _id: 1 }).skip((query.page - 1) * query.limit).limit(query.limit).toArray()
  const data = (await Promise.all(rows.map(publicPackageView))).filter((row) => row !== null)
  return { data, meta: { page: query.page, limit: query.limit, totalItems, totalPages: Math.ceil(totalItems / query.limit) } }
}

export async function getPublicPackage(id: string) {
  if (!ObjectId.isValid(id)) throw new ApiError(404, "NOT_FOUND", "Package not found.")
  const row = await packages().findOne({ _id: new ObjectId(id), status: "published", deletedAt: { $exists: false } })
  if (!row) throw new ApiError(404, "NOT_FOUND", "Package not found.")
  const view = await publicPackageView(row)
  if (!view) throw new ApiError(404, "NOT_FOUND", "Package not found.")
  return view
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
  const values = await parsePackageInput(packageInput, true)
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
