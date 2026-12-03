/**
 * Marks local Payment rows FAILED when Razorpay already has a failed payment
 * for the same order. Useful after testing card failures while the webhook is
 * not configured. Never touches PAID rows.
 *
 *   node scripts/sync-failed-payments.mjs
 */
import Razorpay from "razorpay";
import { env } from "../src/config/env.js";
import { prisma } from "../src/config/prisma.js";

const rzp = new Razorpay({
  key_id: env.razorpay.keyId,
  key_secret: env.razorpay.keySecret,
});

const main = async () => {
  const payments = await rzp.payments.all({ count: 100 });
  const failedOrderIds = [
    ...new Set(
      (payments.items ?? [])
        .filter((p) => p.status === "failed")
        .map((p) => p.order_id)
        .filter(Boolean),
    ),
  ];

  if (failedOrderIds.length === 0) {
    console.log("No failed Razorpay payments found.");
    return;
  }

  const result = await prisma.payment.updateMany({
    where: {
      razorpayOrderId: { in: failedOrderIds },
      status: "CREATED",
    },
    data: { status: "FAILED" },
  });

  console.log(
    `Razorpay failed orders: ${failedOrderIds.length}; local rows updated: ${result.count}`,
  );
  console.log(failedOrderIds.join("\n"));
};

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
