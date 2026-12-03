import Razorpay from "razorpay";
import { env } from "../src/config/env.js";
import { prisma } from "../src/config/prisma.js";

const rzp = new Razorpay({
  key_id: env.razorpay.keyId,
  key_secret: env.razorpay.keySecret,
});

const pickOrder = (o) => ({
  id: o.id,
  amount: o.amount,
  currency: o.currency,
  status: o.status,
  receipt: o.receipt,
  attempts: o.attempts,
  created_at: o.created_at,
  notes: o.notes,
});

const pickPayment = (p) => ({
  id: p.id,
  order_id: p.order_id,
  amount: p.amount,
  currency: p.currency,
  status: p.status,
  captured: p.captured,
  method: p.method,
  error_code: p.error_code,
  error_description: p.error_description,
  error_reason: p.error_reason,
  error_source: p.error_source,
  error_step: p.error_step,
  created_at: p.created_at,
});

const main = async () => {
  console.log("=== Razorpay orders (latest 10) ===");
  const orders = await rzp.orders.all({ count: 10 });
  console.log(JSON.stringify((orders.items ?? []).map(pickOrder), null, 2));

  console.log("\n=== Razorpay payments (latest 10) ===");
  const payments = await rzp.payments.all({ count: 10 });
  console.log(JSON.stringify((payments.items ?? []).map(pickPayment), null, 2));

  console.log("\n=== Local Payment rows (latest 10) ===");
  const rows = await prisma.payment.findMany({
    orderBy: { createdAt: "desc" },
    take: 10,
    include: { user: { select: { email: true } } },
  });
  console.log(
    JSON.stringify(
      rows.map((r) => ({
        id: r.id,
        email: r.user?.email,
        planId: r.planId,
        amount: r.amount,
        status: r.status,
        razorpayOrderId: r.razorpayOrderId,
        razorpayPaymentId: r.razorpayPaymentId,
        paidAt: r.paidAt,
        createdAt: r.createdAt,
      })),
      null,
      2,
    ),
  );

  console.log("\n=== Subscriptions (latest 10) ===");
  const subs = await prisma.subscription.findMany({
    orderBy: { updatedAt: "desc" },
    take: 10,
    include: { user: { select: { email: true } } },
  });
  console.log(
    JSON.stringify(
      subs.map((s) => ({
        email: s.user?.email,
        planId: s.planId,
        status: s.status,
        currentPeriodEnd: s.currentPeriodEnd,
      })),
      null,
      2,
    ),
  );

  await prisma.$disconnect();
};

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
