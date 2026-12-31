import type { RequestHandler } from "express"

import { ApiError } from "../../middleware/api-error.js"
import { getMyProfile, updateMyProfile } from "./profile.service.js"
import { serializeProfile, type ProfileInput } from "./profile.types.js"

function currentUserId(user: { id: string } | undefined) {
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.")
  return user.id
}

export const getProfile: RequestHandler = async (request, response) => {
  const profile = await getMyProfile(currentUserId(response.locals.authUser))
  response.json({ data: serializeProfile(profile) })
}

export const patchProfile: RequestHandler = async (request, response) => {
  const profile = await updateMyProfile(currentUserId(response.locals.authUser), request.body as ProfileInput)
  response.json({ data: serializeProfile(profile) })
}
