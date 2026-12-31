import Stripe from "stripe"
import { ObjectId, type Filter } from "mongodb"
import { env } from "../../config/env.js"
import { getDb } from "../../db/mongodb.js"
import { ApiError } from "../../middleware/api-error.js"
import type { Booking } from "../bookings/booking.types.js"
import type { Payment } from "./payment.types.js"

const payments = () => getDb().collection<Payment>("payments")
let stripe: Stripe | undefined

function stripeClient() {
  if (!env.stripeSecretKey || !env.stripeSecretKey.startsWith("sk_test_")) throw new ApiError(503, "PAYMENT_NOT_CONFIGURED", "Stripe sandbox checkout is not configured.")
  stripe ??= new Stripe(env.stripeSecretKey)
  return stripe
}
function minorUsdFromBdt(minorBdt: number, rateBdtPerUsd: number) { return Math.round((minorBdt / 100 / rateBdtPerUsd) * 100) }

export async function createCheckout(customerId: string, bookingId: string) {
  if (!ObjectId.isValid(bookingId) || !ObjectId.isValid(customerId)) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  const bookingObjectId = new ObjectId(bookingId)
  const customerObjectId = new ObjectId(customerId)
  const booking = await getDb().collection<Booking>("bookings").findOne({ _id: bookingObjectId, customerUserId: customerObjectId })
  if (!booking) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  if (booking.status !== "Completed") throw new ApiError(409, "PAYMENT_NOT_ELIGIBLE", "Payment is available only after the event is completed.")
  if (booking.paymentStatus === "Paid") throw new ApiError(409, "PAYMENT_ALREADY_COMPLETE", "This booking has already been paid.")

  const client = stripeClient()
  const existing = await payments().findOne({ bookingId: bookingObjectId, status: "Pending" })
  if (existing?.checkoutSessionId) {
    const session = await client.checkout.sessions.retrieve(existing.checkoutSessionId)
    if (session.status === "open" && session.url && existing.currency === "BDT" && existing.amountMinor === booking.totalAmountMinor) return { checkoutUrl: session.url, sessionId: session.id, checkoutCurrency: "BDT" as const, checkoutAmountMinor: existing.amountMinor, bookingAmountBdtMinor: booking.totalAmountMinor }
    if (session.status === "complete" && session.payment_status === "paid") {
      await settlePaidCheckoutSession(session)
      throw new ApiError(409, "PAYMENT_ALREADY_COMPLETE", "This booking has already been paid.")
    }
    if (session.status === "complete" && session.payment_status !== "paid") throw new ApiError(409, "PAYMENT_PROCESSING", "Stripe is still confirming this payment. Refresh the booking shortly.")
    if (session.status === "open") await client.checkout.sessions.expire(session.id)
    if (session.status === "open" || session.status === "expired") await payments().updateOne({ _id: existing._id, status: "Pending" }, { $set: { status: "Failed", updatedAt: new Date() } })
  }

  const amountMinor = booking.totalAmountMinor
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new ApiError(422, "PAYMENT_AMOUNT_INVALID", "The stored booking total is not a valid Stripe checkout amount.")
  const paymentId = new ObjectId()
  const now = new Date()
  const payment: Payment = {
    _id: paymentId,
    bookingId: bookingObjectId,
    customerUserId: customerObjectId,
    managerUserId: booking.managerUserId,
    provider: "stripe",
    amountMinor,
    currency: "BDT",
    bookingAmountBdtMinor: booking.totalAmountMinor,
    status: "Pending",
    createdAt: now,
    updatedAt: now,
  }
  const session = await client.checkout.sessions.create({
    mode: "payment",
    adaptive_pricing: { enabled: false },
    client_reference_id: bookingObjectId.toHexString(),
    line_items: [{ quantity: 1, price_data: { currency: "bdt", unit_amount: amountMinor, product_data: { name: `CaterPro booking: ${String(booking.packageSnapshot.name ?? "Catering package")}`, description: `${booking.event.guestCount} guests · Booking total BDT ${booking.totalAmountMinor / 100}` } } }],
    metadata: { bookingId: bookingObjectId.toHexString(), paymentId: paymentId.toHexString(), customerUserId: customerObjectId.toHexString(), bookingAmountBdtMinor: String(booking.totalAmountMinor) },
    success_url: `${env.clientOrigin}/dashboard/customer/bookings/${bookingId}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.clientOrigin}/dashboard/customer/bookings/${bookingId}/payment/cancelled`,
  }, { idempotencyKey: `caterpro-checkout-${paymentId.toHexString()}` })
  if (!session.url) throw new ApiError(502, "PAYMENT_PROVIDER_ERROR", "Stripe did not return a checkout URL.")
  payment.checkoutSessionId = session.id
  try { await payments().insertOne(payment) }
  catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      // Another request may have won the unique pending-payment insert after
      // both requests created a Stripe session. Reuse its session so retries
      // do not strand the customer behind a generic conflict.
      const winner = await payments().findOne({ bookingId: bookingObjectId, status: "Pending" })
      if (winner?.checkoutSessionId) {
        const winningSession = await client.checkout.sessions.retrieve(winner.checkoutSessionId)
        if (winningSession.status === "open" && winningSession.url) {
          return {
            checkoutUrl: winningSession.url,
            sessionId: winningSession.id,
            checkoutCurrency: "BDT" as const,
            checkoutAmountMinor: winner.amountMinor,
            bookingAmountBdtMinor: winner.bookingAmountBdtMinor,
          }
        }
        if (winningSession.status === "complete" && winningSession.payment_status === "paid") {
          await settlePaidCheckoutSession(winningSession)
          throw new ApiError(409, "PAYMENT_ALREADY_COMPLETE", "This booking has already been paid.")
        }
        if (winningSession.status === "complete") {
          throw new ApiError(409, "PAYMENT_PROCESSING", "Stripe is still confirming this payment. Refresh the booking shortly.")
        }
      }
      throw new ApiError(409, "PAYMENT_PROCESSING", "A checkout session is already being prepared for this booking. Refresh the booking shortly.")
    }
    throw error
  }
  return { checkoutUrl: session.url, sessionId: session.id, checkoutCurrency: "BDT" as const, checkoutAmountMinor: amountMinor, bookingAmountBdtMinor: payment.bookingAmountBdtMinor }
}

export async function listPayments(userId: string, role: "customer" | "manager") {
  if (!ObjectId.isValid(userId)) throw new ApiError(401, "UNAUTHENTICATED", "Account identity is invalid.")
  const field = role === "customer" ? "customerUserId" : "managerUserId"
  const rows = await payments().find({ [field]: new ObjectId(userId) } as Filter<Payment>).sort({ createdAt: -1 }).limit(100).toArray()
  return rows
}

export async function refreshBookingPayment(customerId: string, bookingId: string) {
  if (!ObjectId.isValid(bookingId) || !ObjectId.isValid(customerId)) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  const bookingObjectId = new ObjectId(bookingId)
  const booking = await getDb().collection<Booking>("bookings").findOne({ _id: bookingObjectId, customerUserId: new ObjectId(customerId) })
  if (!booking) throw new ApiError(404, "NOT_FOUND", "Booking not found.")
  if (booking.paymentStatus !== "Paid") {
    const payment = await payments().findOne({ bookingId: bookingObjectId, customerUserId: new ObjectId(customerId), status: "Pending", checkoutSessionId: { $exists: true } })
    if (payment?.checkoutSessionId) {
      const session = await stripeClient().checkout.sessions.retrieve(payment.checkoutSessionId)
      if (session.status === "complete" && session.payment_status === "paid") await settlePaidCheckoutSession(session)
    }
  }
  const current = await getDb().collection<Booking>("bookings").findOne({ _id: bookingObjectId, customerUserId: new ObjectId(customerId) }, { projection: { paymentStatus: 1 } })
  return { paymentStatus: current?.paymentStatus ?? booking.paymentStatus }
}

type WebhookLedger = { provider: "stripe"; eventId: string; eventType: string; receivedAt: Date; status: "processing" | "processed"; processedAt?: Date }

async function settlePaidCheckoutSession(session: Stripe.Checkout.Session) {
  const metadata = session.metadata
  if (session.livemode || !metadata?.bookingId || !metadata.paymentId || !metadata.customerUserId || !metadata.bookingAmountBdtMinor) throw new ApiError(400, "INVALID_WEBHOOK", "Stripe session metadata is incomplete or invalid.")
  if (!ObjectId.isValid(metadata.bookingId) || !ObjectId.isValid(metadata.paymentId) || !ObjectId.isValid(metadata.customerUserId)) throw new ApiError(400, "INVALID_WEBHOOK", "Stripe session metadata is invalid.")
  const payment = await payments().findOne({ _id: new ObjectId(metadata.paymentId), bookingId: new ObjectId(metadata.bookingId), customerUserId: new ObjectId(metadata.customerUserId), checkoutSessionId: session.id })
  if (!payment) throw new ApiError(404, "PAYMENT_NOT_FOUND", "The Stripe session does not match a CaterPro payment.")
  const legacyUsdAmountMatches = payment.currency === "USD" && payment.exchangeRateBdtPerUsd !== undefined && Number(metadata.exchangeRateBdtPerUsd) === payment.exchangeRateBdtPerUsd && minorUsdFromBdt(payment.bookingAmountBdtMinor, payment.exchangeRateBdtPerUsd) === payment.amountMinor
  const bdtAmountMatches = payment.currency === "BDT" && payment.amountMinor === payment.bookingAmountBdtMinor
  if (session.client_reference_id !== metadata.bookingId || session.payment_status !== "paid" || session.currency !== payment.currency.toLowerCase() || session.amount_total !== payment.amountMinor || Number(metadata.bookingAmountBdtMinor) !== payment.bookingAmountBdtMinor || (!bdtAmountMatches && !legacyUsdAmountMatches)) throw new ApiError(400, "PAYMENT_MISMATCH", "Stripe payment identity, currency or amount does not match the booking.")
  if (session.payment_intent && typeof session.payment_intent !== "string" && session.payment_intent.status === "canceled") throw new ApiError(400, "PAYMENT_MISMATCH", "Stripe has not confirmed a successful payment.")
  const now = new Date()
  await payments().updateOne({ _id: payment._id, status: { $ne: "Paid" } }, { $set: { status: "Paid", updatedAt: now, paidAt: now, ...(typeof session.payment_intent === "string" ? { paymentIntentId: session.payment_intent } : {}) } })
  const bookingResult = await getDb().collection<Booking>("bookings").updateOne({ _id: payment.bookingId, customerUserId: payment.customerUserId, status: "Completed", totalAmountMinor: payment.bookingAmountBdtMinor, paymentStatus: { $ne: "Paid" } }, { $set: { paymentStatus: "Paid", updatedAt: now } })
  if (!bookingResult.modifiedCount) {
    const booking = await getDb().collection<Booking>("bookings").findOne({ _id: payment.bookingId, paymentStatus: "Paid" }, { projection: { _id: 1 } })
    if (!booking) throw new ApiError(409, "PAYMENT_MISMATCH", "The completed booking could not be settled.")
  }
}

export async function processStripeWebhook(payload: Buffer, signature: string | undefined) {
  const secret = env.stripeWebhookSecret
  if (!secret) throw new ApiError(503, "PAYMENT_NOT_CONFIGURED", "Stripe webhook verification is not configured.")
  if (!signature) throw new ApiError(400, "INVALID_WEBHOOK_SIGNATURE", "Stripe signature is missing.")
  let event: Stripe.Event
  try { event = stripeClient().webhooks.constructEvent(payload, signature, secret) }
  catch { throw new ApiError(400, "INVALID_WEBHOOK_SIGNATURE", "Stripe webhook signature is invalid.") }

  const ledger = getDb().collection<WebhookLedger>("webhookEvents")
  try { await ledger.updateOne({ provider: "stripe", eventId: event.id }, { $setOnInsert: { provider: "stripe", eventId: event.id, eventType: event.type, receivedAt: new Date(), status: "processing" } }, { upsert: true }) }
  catch (error) { if (!(typeof error === "object" && error !== null && "code" in error && error.code === 11000)) throw error }
  const previous = await ledger.findOne({ provider: "stripe", eventId: event.id })
  if (previous?.status === "processed") return { received: true, duplicate: true }

  const type = event.type
  if (!["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "checkout.session.expired"].includes(type)) {
    await ledger.updateOne({ provider: "stripe", eventId: event.id }, { $set: { status: "processed", processedAt: new Date() } })
    return { received: true, ignored: true }
  }
  const session = event.data.object as Stripe.Checkout.Session
  const metadata = session.metadata
  if (session.livemode) throw new ApiError(400, "LIVE_PAYMENT_DISABLED", "Live Stripe payments are not enabled.")
  if (!metadata?.bookingId || !metadata.paymentId || !metadata.customerUserId || !metadata.bookingAmountBdtMinor || !ObjectId.isValid(metadata.paymentId)) throw new ApiError(400, "INVALID_WEBHOOK", "Stripe session metadata is incomplete or invalid.")
  const payment = await payments().findOne({ _id: new ObjectId(metadata.paymentId), checkoutSessionId: session.id })
  if (!payment) throw new ApiError(404, "PAYMENT_NOT_FOUND", "The Stripe session does not match a CaterPro payment.")

  const paid = type === "checkout.session.async_payment_succeeded" || (type === "checkout.session.completed" && session.payment_status === "paid")
  const failed = type === "checkout.session.async_payment_failed" || type === "checkout.session.expired"
  if (paid) {
    await settlePaidCheckoutSession(session)
  } else if (failed) {
    const now = new Date()
    await payments().updateOne({ _id: payment._id, status: { $ne: "Paid" } }, { $set: { status: "Failed", updatedAt: now } })
    await getDb().collection<Booking>("bookings").updateOne({ _id: payment.bookingId, paymentStatus: { $ne: "Paid" } }, { $set: { paymentStatus: "Failed", updatedAt: now } })
  }
  await ledger.updateOne({ provider: "stripe", eventId: event.id }, { $set: { status: "processed", processedAt: new Date() } })
  return { received: true }
}
