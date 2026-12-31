import type { RequestHandler } from "express"

import { ApiError } from "../../middleware/api-error.js"
import { getCustomer, listCustomers, promoteCustomer } from "./admin-user.service.js"
import { serializeAdminUser, type UserRoleInput } from "./admin-user.types.js"

function userId(value: string | string[] | undefined) {
  if (typeof value !== "string") throw new ApiError(422, "VALIDATION_ERROR", "User ID is invalid.")
  return value
}

export const getAdminCustomers: RequestHandler = async (request, response) => {
  const result = await listCustomers(request.query as Record<string, unknown>)
  response.json({ data: result.users.map(serializeAdminUser), meta: result.meta })
}

export const getAdminCustomer: RequestHandler = async (request, response) => {
  const user = await getCustomer(userId(request.params.id))
  response.json({ data: serializeAdminUser(user) })
}

export const updateAdminCustomerRole: RequestHandler = async (request, response) => {
  if (!response.locals.authUser) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.")
  const user = await promoteCustomer(userId(request.params.id), response.locals.authUser.id, request.body as UserRoleInput)
  response.json({ data: serializeAdminUser(user) })
}
