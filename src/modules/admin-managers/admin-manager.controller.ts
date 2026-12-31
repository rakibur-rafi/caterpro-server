import type { RequestHandler } from "express"
import { ApiError } from "../../middleware/api-error.js"
import { getManager, listManagers, setManagerStatus } from "./admin-manager.service.js"

export const getAdminManagers: RequestHandler = async (request, response) => {
  const result = await listManagers(request.query as Record<string, unknown>)
  response.json({ data: result.managers, meta: result.meta })
}

export const getAdminManager: RequestHandler = async (request, response) => {
  if (typeof request.params.id !== "string") throw new ApiError(422, "VALIDATION_ERROR", "Manager ID is invalid.")
  response.json({ data: await getManager(request.params.id) })
}

export const updateAdminManagerStatus: RequestHandler = async (request, response) => {
  if (!response.locals.authUser) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.")
  if (typeof request.params.id !== "string" || !request.body || typeof request.body !== "object" || Array.isArray(request.body) || Object.keys(request.body).length !== 1 || !Object.hasOwn(request.body, "status")) throw new ApiError(422, "VALIDATION_ERROR", "Provide a manager status.")
  const manager = await setManagerStatus(request.params.id, response.locals.authUser.id, request.body.status)
  response.json({ data: manager })
}
