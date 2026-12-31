import { ObjectId } from "mongodb"

import { getDb } from "../../db/mongodb.js"
import { ApiError } from "../../middleware/api-error.js"
import type { Booking } from "../bookings/booking.types.js"
import { serializeBooking } from "../bookings/booking.types.js"
import type { Payment, PaymentStatus } from "../payments/payment.types.js"

const statuses = new Set<PaymentStatus>(["Pending", "Paid", "Failed", "Refunded"])

function positiveInteger(value: unknown, fallback: number, maximum = 100) {
  if (value === undefined) return fallback
  if (typeof value !== "string" || !/^\d+$/.test(value)) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid.")
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) throw new ApiError(422, "VALIDATION_ERROR", "Pagination values are invalid.")
  return parsed
}

function escapeRegex(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") }

export async function listManagerPaymentOverview(managerId: string, query: Record<string, unknown>) {
  if (!ObjectId.isValid(managerId)) throw new ApiError(401, "UNAUTHENTICATED", "Account identity is invalid.")
  const owner = new ObjectId(managerId)
  const page = positiveInteger(query.page, 1)
  const limit = positiveInteger(query.limit, 12)
  const search = query.search === undefined ? "" : typeof query.search === "string" && query.search.length <= 100 ? query.search.trim() : (() => { throw new ApiError(422, "VALIDATION_ERROR", "Search is invalid.") })()
  const statusValue = query.status === undefined || query.status === "all" ? undefined : query.status
  if (statusValue !== undefined && (typeof statusValue !== "string" || !statuses.has(statusValue as PaymentStatus))) throw new ApiError(422, "VALIDATION_ERROR", "Payment status is invalid.")

  const paymentMatch: Record<string, unknown> = { managerUserId: owner }
  if (statusValue) paymentMatch.status = statusValue
  const pipeline: Record<string, unknown>[] = [
    { $match: paymentMatch },
    { $lookup: { from: "bookings", localField: "bookingId", foreignField: "_id", as: "booking" } },
    { $unwind: { path: "$booking", preserveNullAndEmptyArrays: true } },
  ]
  if (search) {
    const term = new RegExp(escapeRegex(search), "i")
    pipeline.push({ $match: { $or: [
      { "booking.customerSnapshot.name": term },
      { "booking.customerSnapshot.email": term },
      { "booking.packageSnapshot.name": term },
      { $expr: { $regexMatch: { input: { $toString: "$bookingId" }, regex: escapeRegex(search), options: "i" } } },
    ] } })
  }
  pipeline.push(
    { $sort: { createdAt: -1, _id: -1 } },
    { $facet: {
      transactions: [
        { $skip: (page - 1) * limit },
        { $limit: limit },
        { $project: {
          id: { $toString: "$_id" },
          bookingId: { $toString: "$bookingId" },
          customer: { name: { $ifNull: ["$booking.customerSnapshot.name", "Customer"] }, email: { $ifNull: ["$booking.customerSnapshot.email", ""] } },
          packageName: { $ifNull: ["$booking.packageSnapshot.name", "Catering package"] },
          eventDate: "$booking.event.date",
          provider: 1,
          status: 1,
          bookingAmountBdtMinor: 1,
          currency: 1,
          createdAt: 1,
          paidAt: 1,
        } },
      ],
      total: [{ $count: "count" }],
    } },
  )

  const [pageRows, summaryRows, awaitingBookings, awaitingCount] = await Promise.all([
    getDb().collection<Payment>("payments").aggregate(pipeline).toArray(),
    getDb().collection<Payment>("payments").aggregate([
      { $match: { managerUserId: owner } },
      { $group: {
        _id: null,
        totalRevenueReceivedMinor: { $sum: { $cond: [{ $eq: ["$status", "Paid"] }, "$bookingAmountBdtMinor", 0] } },
        successfulTransactions: { $sum: { $cond: [{ $eq: ["$status", "Paid"] }, 1, 0] } },
        pendingTransactions: { $sum: { $cond: [{ $eq: ["$status", "Pending"] }, 1, 0] } },
        failedTransactions: { $sum: { $cond: [{ $eq: ["$status", "Failed"] }, 1, 0] } },
        refundedTransactions: { $sum: { $cond: [{ $eq: ["$status", "Refunded"] }, 1, 0] } },
      } },
    ]).toArray(),
    getDb().collection<Booking>("bookings").find({ managerUserId: owner, status: "Completed", paymentStatus: { $in: ["Pending", "Failed"] } }).sort({ "event.date": 1, _id: 1 }).limit(6).toArray(),
    getDb().collection<Booking>("bookings").countDocuments({ managerUserId: owner, status: "Completed", paymentStatus: { $in: ["Pending", "Failed"] } }),
  ])

  const pageData = pageRows[0] as { transactions?: Array<Record<string, unknown>>; total?: Array<{ count: number }> } | undefined
  const summary = summaryRows[0]
  const totalItems = Number(pageData?.total?.[0]?.count ?? 0)
  return {
    transactions: (pageData?.transactions ?? []).map((row) => ({
      id: String(row.id),
      bookingId: String(row.bookingId),
      customer: row.customer as { name: string; email: string },
      packageName: String(row.packageName),
      ...(row.eventDate instanceof Date ? { eventDate: row.eventDate.toISOString() } : {}),
      paymentMethod: "Stripe",
      status: row.status as PaymentStatus,
      amountMinor: Number(row.bookingAmountBdtMinor ?? 0),
      currency: "BDT" as const,
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : new Date(String(row.createdAt)).toISOString(),
      ...(row.paidAt instanceof Date ? { paidAt: row.paidAt.toISOString() } : {}),
    })),
    summary: {
      totalRevenueReceivedMinor: Number(summary?.totalRevenueReceivedMinor ?? 0),
      successfulTransactions: Number(summary?.successfulTransactions ?? 0),
      pendingTransactions: Number(summary?.pendingTransactions ?? 0),
      failedTransactions: Number(summary?.failedTransactions ?? 0),
      refundedTransactions: Number(summary?.refundedTransactions ?? 0),
    },
    completedAwaitingPayment: awaitingBookings.map(serializeBooking),
    completedAwaitingPaymentCount: awaitingCount,
    meta: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
  }
}
