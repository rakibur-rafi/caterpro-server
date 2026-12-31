import type { ObjectId } from "mongodb"

export type PaymentStatus = "Pending" | "Paid" | "Failed" | "Refunded"
export type Payment = {
  _id: ObjectId
  bookingId: ObjectId
  customerUserId: ObjectId
  managerUserId: ObjectId
  provider: "stripe"
  checkoutSessionId?: string
  paymentIntentId?: string
  amountMinor: number
  currency: "BDT" | "USD"
  bookingAmountBdtMinor: number
  exchangeRateBdtPerUsd?: number
  status: PaymentStatus
  createdAt: Date
  updatedAt: Date
  paidAt?: Date
}

export function serializePayment(payment: Payment) {
  return {
    id: payment._id.toHexString(),
    bookingId: payment.bookingId.toHexString(),
    provider: payment.provider,
    ...(payment.checkoutSessionId ? { checkoutSessionId: payment.checkoutSessionId } : {}),
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    bookingAmountBdtMinor: payment.bookingAmountBdtMinor,
    ...(payment.exchangeRateBdtPerUsd !== undefined ? { exchangeRateBdtPerUsd: payment.exchangeRateBdtPerUsd } : {}),
    status: payment.status,
    createdAt: payment.createdAt.toISOString(),
    updatedAt: payment.updatedAt.toISOString(),
    ...(payment.paidAt ? { paidAt: payment.paidAt.toISOString() } : {}),
  }
}
