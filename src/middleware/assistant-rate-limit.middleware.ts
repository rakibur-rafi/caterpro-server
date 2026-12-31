import type { RequestHandler } from "express"

const WINDOW_MS = 60_000
const MAX_REQUESTS = 8
const clients = new Map<string, { count: number; resetAt: number }>()

export const assistantRateLimit: RequestHandler = (request, response, next) => {
  const now = Date.now()
  const key = request.ip ?? "unknown"
  let bucket = clients.get(key)
  if (!bucket || bucket.resetAt <= now) {
    if (clients.size > 10_000) {
      for (const [client, state] of clients) if (state.resetAt <= now) clients.delete(client)
      if (clients.size > 10_000) clients.clear()
    }
    bucket = { count: 0, resetAt: now + WINDOW_MS }
    clients.set(key, bucket)
  }
  bucket.count += 1
  if (bucket.count > MAX_REQUESTS) {
    response.setHeader("Retry-After", String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))))
    response.status(429).json({ error: { code: "RATE_LIMITED", message: "The assistant is getting too many requests. Try again in a minute." }, requestId: response.locals.requestId })
    return
  }
  next()
}
