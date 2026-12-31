import type { Request, Response } from "express"

export function notFoundHandler(request: Request, response: Response) {
  response.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: `Route ${request.method} ${request.path} was not found.`,
    },
    requestId: response.locals.requestId,
  })
}
