import { ObjectId } from "mongodb"
import { getDb } from "../../db/mongodb.js"
import { ApiError } from "../../middleware/api-error.js"
import type { Booking } from "../bookings/booking.types.js"
import { serializeBooking } from "../bookings/booking.types.js"
import type { Payment } from "../payments/payment.types.js"
import { serializePayment } from "../payments/payment.types.js"

const paymentStatuses = ["Pending", "Paid", "Failed", "Refunded"] as const
function pageValue(value: unknown, fallback: number, maximum: number) {
  if (value === undefined) return fallback
  if (typeof value !== "string" || !/^\d+$/.test(value)) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid.")
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid.")
  return parsed
}
function escaped(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") }

export async function listAdminPayments(query: Record<string, unknown>) {
  const page = pageValue(query.page, 1, Number.MAX_SAFE_INTEGER)
  const limit = pageValue(query.limit, 12, 100)
  if (query.status !== undefined && query.status !== "" && (typeof query.status !== "string" || !paymentStatuses.includes(query.status as typeof paymentStatuses[number]))) throw new ApiError(422, "VALIDATION_ERROR", "Payment status filter is invalid.")
  if (query.search !== undefined && (typeof query.search !== "string" || query.search.length > 100)) throw new ApiError(422, "VALIDATION_ERROR", "Customer search is invalid.")
  const match: Record<string, unknown> = {}
  if (query.status && query.status !== "") match.status = query.status
  const customerTerm = typeof query.search === "string" ? query.search.trim() : ""
  const pipeline: Record<string, unknown>[] = [
    { $match: match },
    { $lookup: { from: "bookings", localField: "bookingId", foreignField: "_id", as: "booking" } },
    { $unwind: { path: "$booking", preserveNullAndEmptyArrays: true } },
  ]
  if (customerTerm) pipeline.push({ $match: { "booking.customerSnapshot.name": new RegExp(escaped(customerTerm), "i") } })
  pipeline.push(
    { $sort: { createdAt: -1, _id: -1 } },
    { $facet: { rows: [{ $skip: (page - 1) * limit }, { $limit: limit }], count: [{ $count: "totalItems" }] } },
  )
  const [result, awaitingRows, awaitingPaymentsCount, summaryRows] = await Promise.all([
    getDb().collection<Payment>("payments").aggregate(pipeline).next(),
    getDb().collection<Booking>("bookings").find({ status: "Completed", paymentStatus: "Pending" }).sort({ "event.date": 1 }).limit(12).toArray(),
    getDb().collection<Booking>("bookings").countDocuments({ status: "Completed", paymentStatus: "Pending" }),
    getDb().collection<Payment>("payments").aggregate([{ $group: { _id: "$status", count: { $sum: 1 }, revenueMinor: { $sum: { $cond: [{ $eq: ["$status", "Paid"] }, "$bookingAmountBdtMinor", 0] } } } }]).toArray(),
  ])
  const rows = (result?.rows ?? []) as Array<Payment & { booking?: Booking }>
  const totalItems = (result?.count?.[0]?.totalItems as number | undefined) ?? 0
  const transactions = rows.map(({ booking, ...payment }) => ({
    ...serializePayment(payment as Payment),
    ...(booking ? { customer: booking.customerSnapshot, manager: booking.managerSnapshot, packageName: String(booking.packageSnapshot.name ?? "Catering package"), bookingStatus: booking.status, eventDate: booking.event.date.toISOString() } : {}),
    paymentMethod: "Stripe",
  }))
  const paymentCounts = Object.fromEntries(paymentStatuses.map((status) => [status, 0])) as Record<(typeof paymentStatuses)[number], number>
  let revenueReceivedMinor = 0
  for (const row of summaryRows) { const status = String(row._id) as keyof typeof paymentCounts; if (status in paymentCounts) paymentCounts[status] = Number(row.count); revenueReceivedMinor += Number(row.revenueMinor ?? 0) }
  return { transactions, awaitingPayments: awaitingRows.map(serializeBooking), awaitingPaymentsCount, summary: { paymentCounts, revenueReceivedMinor }, meta: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) } }
}

export async function getAdminPayment(id: string) {
  if (!/^[\da-f]{24}$/i.test(id)) throw new ApiError(404, "NOT_FOUND", "Transaction not found.")
  const payment = await getDb().collection<Payment>("payments").findOne({ _id: new ObjectId(id) })
  if (!payment) throw new ApiError(404, "NOT_FOUND", "Transaction not found.")
  const booking = await getDb().collection<Booking>("bookings").findOne({ _id: payment.bookingId })
  return { ...serializePayment(payment), paymentMethod: "Stripe", ...(booking ? { booking: serializeBooking(booking) } : {}) }
}
