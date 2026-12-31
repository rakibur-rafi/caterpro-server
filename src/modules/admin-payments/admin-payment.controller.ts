import type { RequestHandler } from "express"
import { ApiError } from "../../middleware/api-error.js"
import { getAdminPayment, listAdminPayments } from "./admin-payment.service.js"

export const getAdminPayments: RequestHandler = async (request, response) => {
  const result = await listAdminPayments(request.query as Record<string, unknown>)
  response.json({ data: { transactions: result.transactions, awaitingPayments: result.awaitingPayments, awaitingPaymentsCount: result.awaitingPaymentsCount, summary: result.summary }, meta: result.meta })
}
export const getAdminPaymentDetails: RequestHandler = async (request, response) => {
  if (typeof request.params.id !== "string") throw new ApiError(404, "NOT_FOUND", "Transaction not found.")
  response.json({ data: await getAdminPayment(request.params.id) })
}
