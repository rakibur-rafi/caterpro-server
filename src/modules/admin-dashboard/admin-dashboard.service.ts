import { getDb } from "../../db/mongodb.js"
import type { Booking } from "../bookings/booking.types.js"
import { serializeBooking } from "../bookings/booking.types.js"
import type { Payment } from "../payments/payment.types.js"
import type { CateringPackage } from "../packages/package.types.js"
import type { AccountUser } from "../admin-users/admin-user.types.js"

function monthWindow(now = new Date()) {
  const dhakaNow = new Date(now.getTime() + 6 * 60 * 60 * 1000)
  const year = dhakaNow.getUTCFullYear()
  const month = dhakaNow.getUTCMonth()
  const start = new Date(Date.UTC(year, month - 11, 1) - 6 * 60 * 60 * 1000)
  const labels = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 11 + index, 1))
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`
  })
  return { start, labels }
}

export async function getAdminDashboard() {
  const db = getDb()
  const users = db.collection<AccountUser>("user")
  const packageCollection = db.collection<CateringPackage>("packages")
  const bookingCollection = db.collection<Booking>("bookings")
  const paymentCollection = db.collection<Payment>("payments")
  const { start, labels } = monthWindow()
  const [customerCount, managerCount, packageCount, bookingCount, completedCount, revenueRows, statusRows, managerRows, popularRows, monthlyRows, awaitingRows] = await Promise.all([
    users.countDocuments({ role: "customer" }),
    users.countDocuments({ role: "manager" }),
    packageCollection.countDocuments({ deletedAt: { $exists: false } }),
    bookingCollection.countDocuments({}),
    bookingCollection.countDocuments({ status: "Completed" }),
    paymentCollection.aggregate([{ $match: { status: "Paid" } }, { $group: { _id: null, total: { $sum: "$bookingAmountBdtMinor" } } }]).toArray(),
    bookingCollection.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]).toArray(),
    users.aggregate([
      { $match: { role: "manager" } },
      { $lookup: { from: "bookings", let: { managerId: "$_id" }, pipeline: [{ $match: { $expr: { $eq: ["$managerUserId", "$$managerId"] } } }, { $count: "count" }], as: "bookingTotals" } },
      { $project: { name: 1, bookingCount: { $ifNull: [{ $arrayElemAt: ["$bookingTotals.count", 0] }, 0] } } },
      { $sort: { bookingCount: -1, name: 1 } },
      { $limit: 8 },
    ]).toArray(),
    bookingCollection.aggregate([
      { $group: { _id: { id: "$packageSnapshot.id", name: "$packageSnapshot.name" }, bookingCount: { $sum: 1 } } },
      { $sort: { bookingCount: -1, "_id.name": 1 } },
      { $limit: 6 },
      { $project: { _id: 0, packageId: "$_id.id", packageName: "$_id.name", bookingCount: 1 } },
    ]).toArray(),
    paymentCollection.aggregate([
      { $match: { status: "Paid", $expr: { $gte: [{ $ifNull: ["$paidAt", "$createdAt"] }, start] } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: { $ifNull: ["$paidAt", "$createdAt"] }, timezone: "Asia/Dhaka" } }, amountMinor: { $sum: "$bookingAmountBdtMinor" }, transactionCount: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]).toArray(),
    bookingCollection.find({ status: "Completed", paymentStatus: "Pending" }).sort({ "event.date": 1 }).limit(6).toArray(),
  ])
  const monthlyByLabel = new Map(monthlyRows.map((row) => [String(row._id), { amountMinor: Number(row.amountMinor), transactionCount: Number(row.transactionCount) }]))
  return {
    totals: {
      customers: customerCount,
      managers: managerCount,
      packages: packageCount,
      bookings: bookingCount,
      completedEvents: completedCount,
      revenueReceivedMinor: Number(revenueRows[0]?.total ?? 0),
    },
    monthlyRevenue: labels.map((month) => ({ month, ...(monthlyByLabel.get(month) ?? { amountMinor: 0, transactionCount: 0 }) })),
    bookingStatusDistribution: statusRows.map((row) => ({ status: String(row._id), count: Number(row.count) })),
    managerBookingCounts: managerRows.map((row) => ({ managerId: String(row._id), managerName: String(row.name ?? "Catering manager"), bookingCount: Number(row.bookingCount) })),
    popularPackages: popularRows.map((row) => ({ packageId: String(row.packageId ?? ""), packageName: String(row.packageName ?? "Catering package"), bookingCount: Number(row.bookingCount) })),
    completedAwaitingPayment: awaitingRows.map(serializeBooking),
  }
}
