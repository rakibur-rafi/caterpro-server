import type { ErrorRequestHandler } from "express"
import { ApiError } from "./api-error.js"

export const errorHandler: ErrorRequestHandler = (error, request, response, _next) => {
  if (error instanceof ApiError) {
    response.status(error.status).json({
      error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) },
      requestId: request.requestId,
    })
    return
  }
  console.error("Unhandled API error", { requestId: request.requestId, error })
  response.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected server error occurred.",
    },
    requestId: request.requestId,
  })
}
