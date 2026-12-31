import type { RequestHandler } from "express"
import { ApiError } from "../../middleware/api-error.js"
import { createManagerPackage, deleteAdminPackage, deleteManagerPackage, getAdminPackage, getManagerPackage, getPublicPackage, listAdminPackages, listManagerPackages, listPublicPackages, serializePackageWithCategory, updateAdminPackage, updateManagerPackage } from "./package.service.js"
import type { PackageInput } from "./package.types.js"
const userId = (user: { id: string } | undefined) => { if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue."); return user.id }
const id = (value: string | string[] | undefined) => { if (typeof value !== "string") throw new ApiError(422, "VALIDATION_ERROR", "Package ID is invalid."); return value }
export const listPublicPackageRecords: RequestHandler = async (req, res) => {
  const allowed = new Set(["search", "category", "minPrice", "maxPrice", "sortBy", "sortOrder", "page", "limit"])
  if (Object.keys(req.query).some((key) => !allowed.has(key))) throw new ApiError(422, "VALIDATION_ERROR", "A package filter is not supported.")
  const numberParam = (value: unknown, label: string) => { if (value === undefined || value === "") return undefined; const parsed = Number(value); if (!Number.isFinite(parsed) || parsed < 0) throw new ApiError(422, "VALIDATION_ERROR", `${label} is invalid.`); return parsed }
  const page = Number(req.query.page ?? 1), limit = Number(req.query.limit ?? 12)
  const search = typeof req.query.search === "string" ? req.query.search.trim() : ""
  if (typeof req.query.search !== "undefined" && (typeof req.query.search !== "string" || search.length > 120)) throw new ApiError(422, "VALIDATION_ERROR", "Search is invalid.")
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid.")
  const sortBy = req.query.sortBy === undefined ? "price" : req.query.sortBy
  const sortOrder = req.query.sortOrder === undefined ? "asc" : req.query.sortOrder
  if (sortBy !== "price" && sortBy !== "name") throw new ApiError(422, "VALIDATION_ERROR", "Sort field is invalid.")
  if (sortOrder !== "asc" && sortOrder !== "desc") throw new ApiError(422, "VALIDATION_ERROR", "Sort order is invalid.")
  const minPrice = numberParam(req.query.minPrice, "Minimum price"), maxPrice = numberParam(req.query.maxPrice, "Maximum price")
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) throw new ApiError(422, "VALIDATION_ERROR", "Minimum price must not exceed maximum price.")
  const category = req.query.category === undefined || req.query.category === "" ? undefined : req.query.category
  if (category !== undefined && (typeof category !== "string" || category.trim().length > 80)) throw new ApiError(422, "VALIDATION_ERROR", "Category name is invalid.")
  const result = await listPublicPackages({ search, ...(category ? { category } : {}), ...(minPrice !== undefined ? { minPrice } : {}), ...(maxPrice !== undefined ? { maxPrice } : {}), sortBy, sortOrder, page, limit })
  res.json({ data: result.data, meta: result.meta })
}
export const getPublicPackageRecord: RequestHandler = async (req, res) => { res.json({ data: await getPublicPackage(id(req.params.id)) }) }
export const listPackages: RequestHandler = async (req, res) => { const page = Number(req.query.page ?? 1), limit = Number(req.query.limit ?? 12); if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid."); const result = await listManagerPackages(userId(res.locals.authUser), page, limit, typeof req.query.status === "string" ? req.query.status : undefined); res.json({ data: await Promise.all(result.rows.map(serializePackageWithCategory)), meta: result.meta }) }
export const createPackage: RequestHandler = async (req, res) => { const row = await createManagerPackage(userId(res.locals.authUser), req.body as PackageInput); res.status(201).json({ data: await serializePackageWithCategory(row) }) }
export const getPackage: RequestHandler = async (req, res) => { res.json({ data: await serializePackageWithCategory(await getManagerPackage(userId(res.locals.authUser), id(req.params.id))) }) }
export const updatePackage: RequestHandler = async (req, res) => { res.json({ data: await serializePackageWithCategory(await updateManagerPackage(userId(res.locals.authUser), id(req.params.id), req.body as PackageInput)) }) }
export const deletePackage: RequestHandler = async (req, res) => { res.json({ data: await deleteManagerPackage(userId(res.locals.authUser), id(req.params.id)) }) }
export const listAdminPackageRecords: RequestHandler = async (req, res) => { const page = Number(req.query.page ?? 1), limit = Number(req.query.limit ?? 12); if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid."); if (req.query.managerId !== undefined && typeof req.query.managerId !== "string") throw new ApiError(422, "VALIDATION_ERROR", "Manager ID is invalid."); if (req.query.status !== undefined && typeof req.query.status !== "string") throw new ApiError(422, "VALIDATION_ERROR", "Package status is invalid."); if (req.query.search !== undefined && typeof req.query.search !== "string") throw new ApiError(422, "VALIDATION_ERROR", "Package search is invalid."); const result = await listAdminPackages(page, limit, req.query.status as string | undefined, req.query.managerId as string | undefined, typeof req.query.search === "string" ? req.query.search.trim() : ""); res.json({ data: await Promise.all(result.rows.map(serializePackageWithCategory)), meta: result.meta }) }
export const getAdminPackageRecord: RequestHandler = async (req, res) => { res.json({ data: await serializePackageWithCategory(await getAdminPackage(id(req.params.id))) }) }
export const patchAdminPackage: RequestHandler = async (req, res) => { res.json({ data: await serializePackageWithCategory(await updateAdminPackage(id(req.params.id), req.body as PackageInput)) }) }
export const deleteAdminPackageRecord: RequestHandler = async (req, res) => { res.json({ data: await deleteAdminPackage(id(req.params.id)) }) }
