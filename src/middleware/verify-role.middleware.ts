import type { RequestHandler } from "express"

function requireRole(role: "customer" | "manager" | "admin"): RequestHandler {
  return (request, response, next) => {
    if (!request.authUser) {
      response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Sign in to continue." }, requestId: request.requestId })
      return
    }
    if (request.authUser.role !== role) {
      response.status(403).json({ error: { code: "FORBIDDEN", message: "You do not have permission to perform this action." }, requestId: request.requestId })
      return
    }
    next()
  }
}

export const verifyCustomer = requireRole("customer")
export const verifyManager = requireRole("manager")
export const verifyAdmin = requireRole("admin")
