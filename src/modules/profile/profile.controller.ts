import type { RequestHandler } from "express"

import { ApiError } from "../../middleware/api-error.js"
import { getMyProfile, updateMyProfile } from "./profile.service.js"
import { serializeProfile, type ProfileInput } from "./profile.types.js"

function currentUserId(request: Parameters<RequestHandler>[0]) {
  if (!request.authUser) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.")
  return request.authUser.id
}

export const getProfile: RequestHandler = async (request, response) => {
  const profile = await getMyProfile(currentUserId(request))
  response.json({ data: serializeProfile(profile) })
}

export const patchProfile: RequestHandler = async (request, response) => {
  const profile = await updateMyProfile(currentUserId(request), request.body as ProfileInput)
  response.json({ data: serializeProfile(profile) })
}
