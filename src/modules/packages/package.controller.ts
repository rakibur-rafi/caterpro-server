import type { RequestHandler } from "express"
import { ApiError } from "../../middleware/api-error.js"
import { createManagerPackage, deleteAdminPackage, deleteManagerPackage, getAdminPackage, getManagerPackage, listAdminPackages, listManagerPackages, updateAdminPackage, updateManagerPackage } from "./package.service.js"
import { serializePackage, type PackageInput } from "./package.types.js"
const userId = (request: Parameters<RequestHandler>[0]) => { if (!request.authUser) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue."); return request.authUser.id }
const id = (value: string | string[] | undefined) => { if (typeof value !== "string") throw new ApiError(422, "VALIDATION_ERROR", "Package ID is invalid."); return value }
export const listPackages: RequestHandler = async (req, res) => { const page = Number(req.query.page ?? 1), limit = Number(req.query.limit ?? 12); if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid."); const result = await listManagerPackages(userId(req), page, limit, typeof req.query.status === "string" ? req.query.status : undefined); res.json({ data: result.rows.map(serializePackage), meta: result.meta }) }
export const createPackage: RequestHandler = async (req, res) => { const row = await createManagerPackage(userId(req), req.body as PackageInput); res.status(201).json({ data: serializePackage(row) }) }
export const getPackage: RequestHandler = async (req, res) => { res.json({ data: serializePackage(await getManagerPackage(userId(req), id(req.params.id))) }) }
export const updatePackage: RequestHandler = async (req, res) => { res.json({ data: serializePackage(await updateManagerPackage(userId(req), id(req.params.id), req.body as PackageInput)) }) }
export const deletePackage: RequestHandler = async (req, res) => { res.json({ data: await deleteManagerPackage(userId(req), id(req.params.id)) }) }
export const listAdminPackageRecords: RequestHandler = async (req, res) => { const page = Number(req.query.page ?? 1), limit = Number(req.query.limit ?? 12); if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid."); const result = await listAdminPackages(page, limit, typeof req.query.status === "string" ? req.query.status : undefined); res.json({ data: result.rows.map(serializePackage), meta: result.meta }) }
export const getAdminPackageRecord: RequestHandler = async (req, res) => { res.json({ data: serializePackage(await getAdminPackage(id(req.params.id))) }) }
export const patchAdminPackage: RequestHandler = async (req, res) => { res.json({ data: serializePackage(await updateAdminPackage(id(req.params.id), req.body as PackageInput)) }) }
export const deleteAdminPackageRecord: RequestHandler = async (req, res) => { res.json({ data: await deleteAdminPackage(id(req.params.id)) }) }
