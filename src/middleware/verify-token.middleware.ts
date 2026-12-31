import { createRemoteJWKSet, jwtVerify } from "jose"
import type { RequestHandler } from "express"
import { ObjectId } from "mongodb"

import { env } from "../config/env.js"
import { getDb } from "../db/mongodb.js"

const jwks = createRemoteJWKSet(new URL(env.jwksUrl))

export const verifyToken: RequestHandler = async (request, response, next) => {
  const authorization = request.get("authorization")
  const match = authorization?.match(/^Bearer\s+([^\s]+)$/i)
  if (!match?.[1]) {
    response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "A valid bearer token is required." }, requestId: response.locals.requestId })
    return
  }

  let subject: string
  try {
    const { payload } = await jwtVerify(match[1], jwks, {
      issuer: env.authIssuer,
      audience: env.authAudience,
      algorithms: ["EdDSA", "ES256", "RS256", "PS256"],
    })
    if (typeof payload.sub !== "string" || !payload.sub) throw new Error("Missing token subject.")
    subject = payload.sub
  } catch {
    response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "The bearer token is invalid or expired." }, requestId: response.locals.requestId })
    return
  }

  const databaseId = /^[\da-f]{24}$/i.test(subject) ? new ObjectId(subject) : subject
  const user = await getDb().collection<{ _id: string | ObjectId; role?: string; status?: string }>("user").findOne({ _id: databaseId })
  const status = user?.status ?? "active"
  if (!user || status !== "active" || typeof user.role !== "string" || !["customer", "manager", "admin"].includes(user.role)) {
    response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "This account is not available." }, requestId: response.locals.requestId })
    return
  }

  response.locals.authUser = {
    id: String(user._id),
    role: user.role as "customer" | "manager" | "admin",
    status: status as "active" | "inactive" | "suspended",
  }
  next()
}
