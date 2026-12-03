import crypto from "crypto";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { razorpay, RAZORPAY_KEY_ID } from "../config/razorpay.js";
import { PLANS, getPlan } from "../constants/plans.js";
import {
  loadSubscription,
  processCapturedPayment,
} from "../services/subscription.service.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const safeEqualHex = (a, b) => {
  const bufA = Buffer.from(a ?? "", "hex");
  const bufB = Buffer.from(b ?? "", "hex");
  return (
    bufA.length === bufB.length &&
    bufA.length > 0 &&
    crypto.timingSafeEqual(bufA, bufB)
  );
};

const paymentsNotConfigured = (res) =>
  res.status(503).json({
    success: false,
    message: "Payments are not configured yet",
  });

// GET /payments/plans  (public: used to render the pricing page)
export const listPlans = (req, res) => {
  const data = Object.values(PLANS).map((p) => ({
    id: p.id,
    name: p.name,
    amount: p.amount,
    price: p.amount / 100, // rupees, for display
    currency: p.currency,
    durationDays: p.durationDays,
  }));
  res.json({ success: true, data });
};

// GET /payments/me
export const getMySubscription = asyncHandler(async (req, res) => {
  const sub = await loadSubscription(req.user.id);
  res.json({ success: true, data: sub });
});

// POST /payments/order  { planId }
export const createOrder = asyncHandler(async (req, res) => {
  const plan = getPlan(req.body.planId);
  if (!plan) {
    return res.status(400).json({ success: false, message: "Unknown plan" });
  }
  if (!razorpay) return paymentsNotConfigured(res);

  const order = await razorpay.orders.create({
    amount: plan.amount, // paise, from the server, never from the client
    currency: plan.currency,
    receipt: `rcpt_${Date.now()}`, // max 40 chars
    notes: { userId: String(req.user.id), planId: plan.id },
  });

  await prisma.payment.create({
    data: {
      userId: req.user.id,
      planId: plan.id,
      amount: plan.amount,
      currency: plan.currency,
      razorpayOrderId: order.id,
    },
  });

  res.status(201).json({
    success: true,
    data: {
      orderId: order.id,
      amount: plan.amount,
      currency: plan.currency,
      keyId: RAZORPAY_KEY_ID, // public key, needed by checkout
      planName: plan.name,
    },
  });
});

// POST /payments/verify
// { razorpay_order_id, razorpay_payment_id, razorpay_signature }
export const verifyPayment = asyncHandler(async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

  if (!razorpay) return paymentsNotConfigured(res);

  const expected = crypto
    .createHmac("sha256", env.razorpay.keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  if (!safeEqualHex(expected, razorpay_signature)) {
    return res
      .status(400)
      .json({ success: false, message: "Payment verification failed" });
  }

  const payment = await prisma.payment.findUnique({
    where: { razorpayOrderId: razorpay_order_id },
  });

  // The order must belong to the logged-in user
  if (!payment || payment.userId !== req.user.id) {
    return res.status(404).json({ success: false, message: "Order not found" });
  }

  if (payment.status === "PAID") {
    return res.json({
      success: true,
      message: "Payment already processed",
      data: await loadSubscription(req.user.id),
    });
  }

  // Ask Razorpay directly, so a forged callback with a valid-looking signature
  // can't credit an order that was never actually paid.
  let rpPayment;
  try {
    rpPayment = await razorpay.payments.fetch(razorpay_payment_id);
    const okStatus = ["captured", "authorized"].includes(rpPayment.status);
    if (rpPayment.order_id !== razorpay_order_id || !okStatus) {
      return res
        .status(400)
        .json({ success: false, message: "Payment not completed" });
    }
  } catch (err) {
    console.error("[razorpay] fetch failed:", err.message);
    return res.status(502).json({
      success: false,
      message: "Could not confirm payment. Try again.",
    });
  }

  // Compare what Razorpay actually charged with what we asked for
  if (rpPayment.amount !== payment.amount) {
    console.error("[razorpay] verify amount mismatch", {
      orderId: razorpay_order_id,
      expected: payment.amount,
      got: rpPayment.amount,
    });
    return res
      .status(400)
      .json({ success: false, message: "Payment amount does not match the order" });
  }

  const sub = await processCapturedPayment({
    orderId: razorpay_order_id,
    paymentId: razorpay_payment_id,
    amount: rpPayment.amount,
  });

  res.json({
    success: true,
    data: sub ?? (await loadSubscription(req.user.id)),
  });
});

// POST /payments/failed
// Called by the browser when Razorpay reports a failed card/UPI attempt.
export const markPaymentFailed = asyncHandler(async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, reason } = req.body;

  const payment = await prisma.payment.findUnique({
    where: { razorpayOrderId: razorpay_order_id },
  });

  // The order must belong to the logged-in user
  if (!payment || payment.userId !== req.user.id) {
    return res.status(404).json({ success: false, message: "Order not found" });
  }

  // Never downgrade a payment that was already credited
  if (payment.status === "PAID") {
    return res.json({ success: true, message: "Payment already processed" });
  }

  await prisma.payment.updateMany({
    where: { id: payment.id, status: { in: ["CREATED", "FAILED"] } },
    data: { status: "FAILED" },
  });

  if (reason) {
    console.warn("[razorpay] checkout reported a failed payment", {
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      reason,
    });
  }

  res.json({ success: true });
});

// POST /payments/webhook  (raw body — registered before express.json in app.js)
export const handleWebhook = async (req, res) => {
  if (!env.razorpay.webhookSecret) {
    return res
      .status(503)
      .json({ success: false, message: "Webhook is not configured" });
  }

  const signature = req.headers["x-razorpay-signature"];

  const expected = crypto
    .createHmac("sha256", env.razorpay.webhookSecret)
    .update(req.body) // Buffer, because the route uses express.raw()
    .digest("hex");

  if (!safeEqualHex(expected, signature)) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid webhook signature" });
  }

  let event;
  try {
    event = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res.status(400).json({ success: false, message: "Invalid JSON" });
  }

  try {
    switch (event.event) {
      case "payment.captured":
      case "order.paid": {
        const entity = event.payload.payment.entity;
        await processCapturedPayment({
          orderId: entity.order_id,
          paymentId: entity.id,
          amount: entity.amount,
        });
        break;
      }

      case "payment.failed": {
        const orderId = event.payload.payment.entity.order_id;
        await prisma.payment.updateMany({
          where: { razorpayOrderId: orderId, status: "CREATED" },
          data: { status: "FAILED" },
        });
        break;
      }

      default:
        break; // ignore other events
    }
  } catch (err) {
    // Log and still return 200, otherwise Razorpay keeps retrying a broken handler
    console.error("[razorpay] webhook handler error:", err);
  }

  res.json({ received: true });
};
