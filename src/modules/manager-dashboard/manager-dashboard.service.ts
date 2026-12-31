import { ObjectId } from "mongodb"

import { getDb } from "../../db/mongodb.js"
import { ApiError } from "../../middleware/api-error.js"
import type { Booking } from "../bookings/booking.types.js"
import { serializeBooking } from "../bookings/booking.types.js"
import type { Payment } from "../payments/payment.types.js"
import type { CateringPackage } from "../packages/package.types.js"

export async function getManagerDashboard(managerId: string) {
  if (!ObjectId.isValid(managerId)) throw new ApiError(401, "UNAUTHENTICATED", "Account identity is invalid.")
  const owner = new ObjectId(managerId)
  const db = getDb()
  const [packageRows, bookingRows, paymentRows] = await Promise.all([
    db.collection<CateringPackage>("packages").aggregate([
      { $match: { managerUserId: owner, deletedAt: { $exists: false } } },
      { $group: { _id: null, count: { $sum: 1 } } },
    ]).toArray(),
    db.collection<Booking>("bookings").aggregate([
      { $match: { managerUserId: owner } },
      { $facet: {
        totals: [{ $group: {
          _id: null,
          totalBookingRequests: { $sum: 1 },
          pendingRequests: { $sum: { $cond: [{ $eq: ["$status", "Pending"] }, 1, 0] } },
          confirmedBookings: { $sum: { $cond: [{ $eq: ["$status", "Confirmed"] }, 1, 0] } },
          completedEvents: { $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] } },
        } }],
        recent: [{ $sort: { createdAt: -1, _id: -1 } }, { $limit: 5 }],
        awaitingPayment: [
          { $match: { status: "Completed", paymentStatus: { $in: ["Pending", "Failed"] } } },
          { $sort: { "event.date": 1, _id: 1 } },
          { $limit: 5 },
        ],
        awaitingPaymentCount: [
          { $match: { status: "Completed", paymentStatus: { $in: ["Pending", "Failed"] } } },
          { $count: "count" },
        ],
      } },
    ]).toArray(),
    db.collection<Payment>("payments").aggregate([
      { $match: { managerUserId: owner } },
      { $group: {
        _id: null,
        totalRevenueReceivedMinor: { $sum: { $cond: [{ $eq: ["$status", "Paid"] }, "$bookingAmountBdtMinor", 0] } },
        successfulTransactions: { $sum: { $cond: [{ $eq: ["$status", "Paid"] }, 1, 0] } },
        pendingTransactions: { $sum: { $cond: [{ $eq: ["$status", "Pending"] }, 1, 0] } },
      } },
    ]).toArray(),
  ])

  const bookingSummary = bookingRows[0] as {
    totals?: Array<Record<string, number>>
    recent?: Booking[]
    awaitingPayment?: Booking[]
    awaitingPaymentCount?: Array<{ count: number }>
  } | undefined
  const totals = bookingSummary?.totals?.[0]
  const paymentTotals = paymentRows[0]
  return {
    totals: {
      packages: Number(packageRows[0]?.count ?? 0),
      totalBookingRequests: Number(totals?.totalBookingRequests ?? 0),
      pendingRequests: Number(totals?.pendingRequests ?? 0),
      confirmedBookings: Number(totals?.confirmedBookings ?? 0),
      completedEvents: Number(totals?.completedEvents ?? 0),
      totalRevenueReceivedMinor: Number(paymentTotals?.totalRevenueReceivedMinor ?? 0),
      successfulTransactions: Number(paymentTotals?.successfulTransactions ?? 0),
      pendingTransactions: Number(paymentTotals?.pendingTransactions ?? 0),
      completedAwaitingPayment: Number(bookingSummary?.awaitingPaymentCount?.[0]?.count ?? 0),
    },
    recentBookings: (bookingSummary?.recent ?? []).map(serializeBooking),
    completedAwaitingPayment: (bookingSummary?.awaitingPayment ?? []).map(serializeBooking),
  }
}
