import type { RequestHandler } from "express"

function requireRole(role: "customer" | "manager" | "admin"): RequestHandler {
  return (request, response, next) => {
    if (!response.locals.authUser) {
      response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Sign in to continue." }, requestId: response.locals.requestId })
      return
    }
    if (response.locals.authUser.role !== role) {
      response.status(403).json({ error: { code: "FORBIDDEN", message: "You do not have permission to perform this action." }, requestId: response.locals.requestId })
      return
    }
    next()
  }
}

export const verifyCustomer = requireRole("customer")
export const verifyManager = requireRole("manager")
export const verifyAdmin = requireRole("admin")
