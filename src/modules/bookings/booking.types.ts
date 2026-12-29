import type { ObjectId } from "mongodb"

export type BookingStatus = "Pending" | "Confirmed" | "Rejected" | "Cancelled" | "Preparation" | "In Progress" | "Completed"
export type PaymentStatus = "Pending" | "Paid" | "Failed" | "Refunded"
export type BookingEvent = {
  date: Date
  timeZone: string
  location: string
  guestCount: number
  type?: string
  contact?: string
  instructions?: string
}
export type Booking = {
  _id: ObjectId
  customerUserId: ObjectId
  managerUserId: ObjectId
  packageId?: ObjectId
  packageSnapshot: Record<string, unknown>
  customerSnapshot: { name: string; email: string }
  managerSnapshot: { name: string }
  event: BookingEvent
  currency: "BDT"
  pricePerPersonMinor: number
  totalAmountMinor: number
  status: BookingStatus
  paymentStatus: PaymentStatus
  statusHistory: Array<{ from?: BookingStatus; to: BookingStatus; actorId: ObjectId; at: Date; note?: string }>
  statusTimestamps: Partial<Record<BookingStatus, Date>>
  createdAt: Date
  updatedAt: Date
}

export function serializeBooking(booking: Booking) {
  return {
    id: booking._id.toHexString(),
    ...(booking.packageId ? { packageId: booking.packageId.toHexString() } : {}),
    package: booking.packageSnapshot,
    customer: booking.customerSnapshot,
    manager: booking.managerSnapshot,
    event: { ...booking.event, date: booking.event.date.toISOString() },
    currency: booking.currency,
    pricePerPersonMinor: booking.pricePerPersonMinor,
    totalAmountMinor: booking.totalAmountMinor,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    statusHistory: booking.statusHistory.map((entry) => ({ ...entry, actorId: entry.actorId.toHexString(), at: entry.at.toISOString() })),
    statusTimestamps: Object.fromEntries(Object.entries(booking.statusTimestamps).map(([key, date]) => [key, date?.toISOString()])),
    createdAt: booking.createdAt.toISOString(),
    updatedAt: booking.updatedAt.toISOString(),
  }
}

export type BookingCreateInput = { packageId?: unknown; event?: unknown }
