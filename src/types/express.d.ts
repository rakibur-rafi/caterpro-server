declare global {
  namespace Express {
    interface Request {
      requestId: string
      authUser?: {
        id: string
        role: "customer" | "manager" | "admin"
        status: "active" | "inactive" | "suspended"
      }
    }
  }
}

export {}
