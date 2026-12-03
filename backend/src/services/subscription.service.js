import { prisma } from "../config/prisma.js";
import { getPlan } from "../constants/plans.js";

const DAY_MS = 86_400_000;

// Extends from the current end date if the subscription is still active,
// so buying again before expiry adds days instead of wasting the leftover time.
export const grantSubscription = async (tx, { userId, planId }) => {
  const plan = getPlan(planId);
  if (!plan) throw new Error(`Unknown plan: ${planId}`);

  const existing = await tx.subscription.findUnique({ where: { userId } });

  const now = new Date();
  const startFrom =
    existing?.currentPeriodEnd && existing.currentPeriodEnd > now
      ? existing.currentPeriodEnd
      : now;

  const currentPeriodEnd = new Date(
    startFrom.getTime() + plan.durationDays * DAY_MS,
  );

  if (existing) {
    return tx.subscription.update({
      where: { id: existing.id },
      data: { planId, status: "ACTIVE", currentPeriodEnd },
    });
  }

  return tx.subscription.create({
    data: { userId, planId, status: "ACTIVE", currentPeriodEnd },
  });
};

// Reads the subscription and marks it EXPIRED lazily, so no cron job is needed.
export const loadSubscription = async (userId) => {
  const sub = await prisma.subscription.findUnique({ where: { userId } });
  if (!sub) return null;

  if (
    sub.status === "ACTIVE" &&
    sub.currentPeriodEnd &&
    sub.currentPeriodEnd <= new Date()
  ) {
    return prisma.subscription.update({
      where: { id: sub.id },
      data: { status: "EXPIRED" },
    });
  }
  return sub;
};

export const isSubscribed = async (userId) => {
  const sub = await loadSubscription(userId);
  return !!sub && sub.status === "ACTIVE" && sub.currentPeriodEnd > new Date();
};

// Marks the payment PAID unless it is already PAID. FAILED is allowed because
// Razorpay lets the buyer retry the same order with another method. Returns
// false when the other path (callback or webhook) already credited it.
export const markPaid = async (tx, payment, razorpayPaymentId) => {
  const { count } = await tx.payment.updateMany({
    where: { id: payment.id, status: { in: ["CREATED", "FAILED"] } },
    data: { status: "PAID", razorpayPaymentId, paidAt: new Date() },
  });
  return count === 1;
};

// The one place that credits a captured payment. Used by /verify and the webhook.
export const processCapturedPayment = async ({ orderId, paymentId, amount }) => {
  const payment = await prisma.payment.findUnique({
    where: { razorpayOrderId: orderId },
  });
  if (!payment) {
    console.warn("[razorpay] unknown order in payment event:", orderId);
    return null;
  }

  // Never credit an amount that differs from what we asked for
  if (payment.amount !== amount) {
    console.error("[razorpay] amount mismatch", {
      orderId,
      expected: payment.amount,
      got: amount,
    });
    return null;
  }

  return prisma.$transaction(async (tx) => {
    const credited = await markPaid(tx, payment, paymentId);
    if (!credited) return null; // already processed
    return grantSubscription(tx, {
      userId: payment.userId,
      planId: payment.planId,
    });
  });
};
