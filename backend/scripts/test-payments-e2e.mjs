/**
 * End-to-end check of the Razorpay payment/subscription backend.
 *
 * No live Razorpay keys are needed: orders are simulated by inserting Payment
 * rows, and the webhook is driven with correctly signed payloads. Run with the
 * backend on :5000.
 *
 *   node scripts/test-payments-e2e.mjs
 */
import crypto from "crypto";
import { prisma } from "../src/config/prisma.js";
import { signAccessToken } from "../src/utils/token.js";

const API = process.env.API_URL || "http://localhost:5000/api";
const DAY_MS = 86_400_000;
const results = [];

const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const request = async (method, path, { body, token, headers = {} } = {}) => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    // no body
  }
  return { status: res.status, body: json };
};

const webhook = async (event, secret) => {
  const raw = JSON.stringify(event);
  const signature = crypto
    .createHmac("sha256", secret)
    .update(raw)
    .digest("hex");
  return request("POST", "/payments/webhook", {
    body: raw,
    headers: { "x-razorpay-signature": signature },
  });
};

const captured = (orderId, paymentId, amount) => ({
  event: "payment.captured",
  payload: { payment: { entity: { id: paymentId, order_id: orderId, amount } } },
});

const failed = (orderId, paymentId, amount) => ({
  event: "payment.failed",
  payload: { payment: { entity: { id: paymentId, order_id: orderId, amount } } },
});

const daysFrom = (a, b) => Math.round((new Date(a) - new Date(b)) / DAY_MS);

async function main() {
  // Clean leftovers from earlier aborted runs
  await prisma.user.deleteMany({ where: { email: { startsWith: "pay-e2e-" } } });

  const stamp = Date.now();
  const email = `pay-e2e-${stamp}@example.com`;
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!secret) {
    throw new Error("RAZORPAY_WEBHOOK_SECRET is empty; set a dev value in .env");
  }

  const user = await prisma.user.create({
    data: { name: "Pay E2E", email, emailVerified: true },
  });
  const token = signAccessToken(user);

  try {
    // ---------- Public plans ----------
    const plans = await request("GET", "/payments/plans");
    check("GET /payments/plans is public", plans.status === 200, `status ${plans.status}`);
    check(
      "plans expose the three server-side amounts",
      plans.body?.data?.length === 3 &&
        plans.body.data.find((p) => p.id === "starter")?.amount === 9900 &&
        plans.body.data.find((p) => p.id === "pro")?.amount === 49900 &&
        plans.body.data.find((p) => p.id === "premium")?.amount === 99900,
    );

    // ---------- Auth / current subscription ----------
    const noAuth = await request("GET", "/payments/me");
    check("GET /payments/me requires auth", noAuth.status === 401, `status ${noAuth.status}`);

    const before = await request("GET", "/payments/me", { token });
    check(
      "new user has no subscription",
      before.status === 200 && before.body?.data === null,
      `status ${before.status}`,
    );

    // ---------- Order creation guards ----------
    const badPlan = await request("POST", "/payments/order", {
      token,
      body: { planId: "made-up" },
    });
    check("unknown plan rejected", badPlan.status === 400, `status ${badPlan.status}`);

    const validPlan = await request("POST", "/payments/order", {
      token,
      body: { planId: "starter" },
    });

    const keysConfigured = Boolean(
      process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET,
    );

    if (keysConfigured) {
      check(
        "order creation returns a Razorpay order with the server amount",
        validPlan.status === 201 &&
          validPlan.body?.data?.amount === 9900 &&
          validPlan.body?.data?.currency === "INR" &&
          validPlan.body?.data?.keyId === process.env.RAZORPAY_KEY_ID &&
          typeof validPlan.body?.data?.orderId === "string",
        `status ${validPlan.status}`,
      );

      const created = await prisma.payment.findUnique({
        where: { razorpayOrderId: validPlan.body?.data?.orderId },
      });
      check(
        "order creation stores a CREATED payment row",
        created?.status === "CREATED" &&
          created?.amount === 9900 &&
          created?.planId === "starter",
      );

      // ---------- Browser-reported checkout failures ----------
      const failedReport = await request("POST", "/payments/failed", {
        token,
        body: {
          razorpay_order_id: validPlan.body.data.orderId,
          razorpay_payment_id: `pay_failed_${stamp}`,
          reason: "international_transaction_not_allowed",
        },
      });
      const failedReportRow = await prisma.payment.findUnique({
        where: { razorpayOrderId: validPlan.body.data.orderId },
      });
      check(
        "a failed checkout is recorded as FAILED",
        failedReport.status === 200 && failedReportRow?.status === "FAILED",
        `status ${failedReport.status}`,
      );

      const failedAgain = await request("POST", "/payments/failed", {
        token,
        body: { razorpay_order_id: validPlan.body.data.orderId },
      });
      const failedAgainRow = await prisma.payment.findUnique({
        where: { razorpayOrderId: validPlan.body.data.orderId },
      });
      check(
        "reporting the same failure twice is idempotent",
        failedAgain.status === 200 && failedAgainRow?.status === "FAILED",
        `status ${failedAgain.status}`,
      );

      const otherUser = await prisma.user.create({
        data: {
          name: "Other Payer",
          email: `pay-e2e-other-${stamp}@example.com`,
          emailVerified: true,
        },
      });
      const otherOrderId = `order_other_${stamp}`;
      await prisma.payment.create({
        data: {
          userId: otherUser.id,
          planId: "starter",
          amount: 9900,
          razorpayOrderId: otherOrderId,
        },
      });
      const foreignFailure = await request("POST", "/payments/failed", {
        token,
        body: { razorpay_order_id: otherOrderId },
      });
      check(
        "failed checkout refuses another user's order",
        foreignFailure.status === 404,
        `status ${foreignFailure.status}`,
      );
      await prisma.user.delete({ where: { id: otherUser.id } });

      const badVerify = await request("POST", "/payments/verify", {
        token,
        body: {
          razorpay_order_id: "order_unknown",
          razorpay_payment_id: "pay_unknown",
          razorpay_signature: "deadbeef",
        },
      });
      check(
        "verify rejects a bad signature",
        badVerify.status === 400,
        `status ${badVerify.status}`,
      );

      const unknownOrder = `order_unknown_${stamp}`;
      const unknownPayment = `pay_unknown_${stamp}`;
      const unknownSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${unknownOrder}|${unknownPayment}`)
        .digest("hex");
      const unknown = await request("POST", "/payments/verify", {
        token,
        body: {
          razorpay_order_id: unknownOrder,
          razorpay_payment_id: unknownPayment,
          razorpay_signature: unknownSig,
        },
      });
      check(
        "verify refuses an order that is not ours",
        unknown.status === 404,
        `status ${unknown.status}`,
      );
    } else {
      check(
        "order returns 503 while keys are unset",
        validPlan.status === 503,
        `status ${validPlan.status}`,
      );
    }

    // ---------- Webhook signature ----------
    const orderId = `order_test_${stamp}_starter`;
    await prisma.payment.create({
      data: {
        userId: user.id,
        planId: "starter",
        amount: 9900,
        razorpayOrderId: orderId,
      },
    });

    const badSig = await request("POST", "/payments/webhook", {
      body: JSON.stringify(captured(orderId, `pay_${stamp}_1`, 9900)),
      headers: { "x-razorpay-signature": "deadbeef" },
    });
    check("bad webhook signature rejected", badSig.status === 400, `status ${badSig.status}`);

    // ---------- payment.captured grants access ----------
    const pay1 = await webhook(captured(orderId, `pay_${stamp}_1`, 9900), secret);
    check("payment.captured webhook accepted", pay1.status === 200, `status ${pay1.status}`);

    const afterFirst = await request("GET", "/payments/me", { token });
    const end1 = afterFirst.body?.data?.currentPeriodEnd;
    check(
      "starter subscription is active for ~30 days",
      afterFirst.body?.data?.status === "ACTIVE" &&
        afterFirst.body?.data?.planId === "starter" &&
        Math.abs(daysFrom(end1, new Date()) - 30) <= 1,
      `days=${daysFrom(end1, new Date())}`,
    );

    const paidRow = await prisma.payment.findUnique({ where: { razorpayOrderId: orderId } });
    check(
      "payment row is marked PAID with the Razorpay payment id",
      paidRow?.status === "PAID" && paidRow?.razorpayPaymentId === `pay_${stamp}_1`,
    );

    const paidFailure = await request("POST", "/payments/failed", {
      token,
      body: { razorpay_order_id: orderId, reason: "late_failure_report" },
    });
    const paidRowAfter = await prisma.payment.findUnique({
      where: { razorpayOrderId: orderId },
    });
    check(
      "a failed report never downgrades a PAID payment",
      paidFailure.status === 200 && paidRowAfter?.status === "PAID",
      `status ${paidFailure.status}`,
    );

    // ---------- Idempotency ----------
    const pay1Again = await webhook(captured(orderId, `pay_${stamp}_1`, 9900), secret);
    const afterAgain = await request("GET", "/payments/me", { token });
    check(
      "replayed webhook does not extend the subscription",
      pay1Again.status === 200 &&
        new Date(afterAgain.body?.data?.currentPeriodEnd).getTime() ===
          new Date(end1).getTime(),
    );

    // ---------- Upgrading extends from the current end ----------
    const proOrder = `order_test_${stamp}_pro`;
    await prisma.payment.create({
      data: {
        userId: user.id,
        planId: "pro",
        amount: 49900,
        razorpayOrderId: proOrder,
      },
    });
    await webhook(captured(proOrder, `pay_${stamp}_2`, 49900), secret);

    const afterPro = await request("GET", "/payments/me", { token });
    check(
      "pro purchase adds 90 days to the existing end date",
      Math.abs(daysFrom(afterPro.body?.data?.currentPeriodEnd, end1) - 90) <= 1,
      `added=${daysFrom(afterPro.body?.data?.currentPeriodEnd, end1)}`,
    );

    // ---------- Amount mismatch is refused ----------
    const mismatchOrder = `order_test_${stamp}_mismatch`;
    await prisma.payment.create({
      data: {
        userId: user.id,
        planId: "premium",
        amount: 99900,
        razorpayOrderId: mismatchOrder,
      },
    });
    await webhook(captured(mismatchOrder, `pay_${stamp}_3`, 100), secret);

    const mismatchRow = await prisma.payment.findUnique({
      where: { razorpayOrderId: mismatchOrder },
    });
    const afterMismatch = await request("GET", "/payments/me", { token });
    check(
      "amount mismatch leaves the payment CREATED and the end date unchanged",
      mismatchRow?.status === "CREATED" &&
        new Date(afterMismatch.body?.data?.currentPeriodEnd).getTime() ===
          new Date(afterPro.body?.data?.currentPeriodEnd).getTime(),
    );

    // ---------- payment.failed ----------
    const failedOrder = `order_test_${stamp}_failed`;
    await prisma.payment.create({
      data: {
        userId: user.id,
        planId: "starter",
        amount: 9900,
        razorpayOrderId: failedOrder,
      },
    });
    await webhook(failed(failedOrder, `pay_${stamp}_4`, 9900), secret);
    const failedRow = await prisma.payment.findUnique({
      where: { razorpayOrderId: failedOrder },
    });
    check("payment.failed marks the payment FAILED", failedRow?.status === "FAILED");

    // A retry on the same order uses a new payment id and must still credit
    await webhook(captured(failedOrder, `pay_${stamp}_5`, 9900), secret);
    const retriedRow = await prisma.payment.findUnique({
      where: { razorpayOrderId: failedOrder },
    });
    check(
      "a successful retry on a failed order is credited",
      retriedRow?.status === "PAID" &&
        retriedRow?.razorpayPaymentId === `pay_${stamp}_5`,
    );

    // ---------- Unknown events are acknowledged ----------
    const other = await webhook(
      { event: "payment.authorized", payload: { payment: { entity: {} } } },
      secret,
    );
    check("unknown event is acknowledged", other.status === 200, `status ${other.status}`);

    // ---------- Lazy expiry ----------
    await prisma.subscription.update({
      where: { userId: user.id },
      data: { currentPeriodEnd: new Date(Date.now() - DAY_MS) },
    });
    const expired = await request("GET", "/payments/me", { token });
    check(
      "expired subscription is marked EXPIRED on read",
      expired.body?.data?.status === "EXPIRED",
      `status=${expired.body?.data?.status}`,
    );

    // ---------- Download gate ----------
    const product = await prisma.product.create({
      data: {
        name: "Pay E2E Product",
        description: "Temporary product for the download gate check",
        category: "OTHER",
        isPublished: true,
        creatorId: user.id,
        designFileKey: "test/design.zip",
        designFileName: "design.zip",
        designFileSize: 1,
        designFileType: "application/zip",
        previewImageKey: "test/preview.png",
      },
    });
    const download = await request("GET", `/products/${product.id}/download`, {
      token,
    });
    check(
      "download without a subscription returns 402",
      download.status === 402,
      `status ${download.status}`,
    );
    await prisma.product.delete({ where: { id: product.id } });
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
  }

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} checks passed`);
  await prisma.$disconnect();
  process.exit(passed === results.length ? 0 : 1);
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
