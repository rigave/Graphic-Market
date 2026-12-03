/**
 * End-to-end check of the email-verification and password-reset flows.
 *
 * Email delivery is not required: the script writes OTP rows with known codes
 * using the same HMAC scheme as src/services/otp.service.js, then drives the
 * real HTTP endpoints. Run with the backend on :5000.
 *
 *   node scripts/test-otp-e2e.mjs
 */
import crypto from "crypto";
import { prisma } from "../src/config/prisma.js";
import { issueOtp, verifyOtp } from "../src/services/otp.service.js";

const API = process.env.API_URL || "http://localhost:5000/api";
const results = [];

const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const hashOtp = (userId, purpose, code) =>
  crypto
    .createHmac("sha256", process.env.OTP_SECRET)
    .update(`${userId}:${purpose}:${code}`)
    .digest("hex");

const request = async (method, path, { body, token } = {}) => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    // some responses have no body
  }
  return { status: res.status, body: json };
};

// Replaces any active code with one we know, so the test never needs the inbox.
const setCode = async (userId, purpose, code) => {
  await prisma.otp.updateMany({
    where: { userId, purpose, usedAt: null },
    data: { usedAt: new Date() },
  });
  await prisma.otp.create({
    data: {
      userId,
      purpose,
      codeHash: hashOtp(userId, purpose, code),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });
};

async function main() {
  // Remove leftovers from earlier aborted runs
  await prisma.user.deleteMany({
    where: {
      OR: [
        { email: { startsWith: "otp-e2e-" } },
        { email: { startsWith: "otp-lock-" } },
        { email: { startsWith: "otp-cool-" } },
      ],
    },
  });

  const stamp = Date.now();
  const email = `otp-e2e-${stamp}@example.com`;
  const password = "TestPass123";
  const newPassword = "NewPass456";
  const createdUserIds = [];

  // ---------- Register + verify email ----------
  const reg = await request("POST", "/auth/register", {
    body: { name: "OTP E2E", email, password },
  });
  check("register returns 201", reg.status === 201, `status ${reg.status}`);
  check(
    "register requires verification",
    reg.body?.data?.requiresVerification === true,
  );

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error("Test user was not created");
  createdUserIds.push(user.id);
  check("new user starts unverified", user.emailVerified === false);

  await setCode(user.id, "EMAIL_VERIFY", "123456");

  const badCode = await request("POST", "/auth/verify-email", {
    body: { email, code: "000000" },
  });
  check("wrong verify code rejected", badCode.status === 400, `status ${badCode.status}`);

  const verify = await request("POST", "/auth/verify-email", {
    body: { email, code: "123456" },
  });
  const accessToken = verify.body?.data?.accessToken;
  check(
    "verify-email returns a session",
    verify.status === 200 && !!accessToken,
    `status ${verify.status}`,
  );

  const me = await request("GET", "/auth/me", { token: accessToken });
  check(
    "verified session can read /me",
    me.status === 200 && me.body?.data?.email === email,
    `status ${me.status}`,
  );

  // ---------- Forgot + reset password ----------
  const forgot = await request("POST", "/auth/forgot-password", { body: { email } });
  check(
    "forgot-password gives generic success",
    forgot.status === 200 && forgot.body?.success === true,
  );

  await setCode(user.id, "PASSWORD_RESET", "654321");

  const reset = await request("POST", "/auth/reset-password", {
    body: { email, code: "654321", newPassword },
  });
  check("reset-password succeeds", reset.status === 200, `status ${reset.status}`);

  const stale = await request("GET", "/auth/me", { token: accessToken });
  check(
    "old access token revoked after reset",
    stale.status === 401,
    `status ${stale.status}`,
  );

  const oldLogin = await request("POST", "/auth/login", {
    body: { email, password },
  });
  check("old password rejected", oldLogin.status === 401, `status ${oldLogin.status}`);

  const newLogin = await request("POST", "/auth/login", {
    body: { email, password: newPassword },
  });
  check(
    "new password logs in",
    newLogin.status === 200 && !!newLogin.body?.data?.accessToken,
    `status ${newLogin.status}`,
  );

  // ---------- OTP attempt cap (service level) ----------
  const lockUser = await prisma.user.create({
    data: { name: "OTP Lock", email: `otp-lock-${stamp}@example.com` },
  });
  createdUserIds.push(lockUser.id);
  await setCode(lockUser.id, "EMAIL_VERIFY", "111111");

  for (let i = 0; i < 5; i += 1) {
    await verifyOtp(lockUser.id, "EMAIL_VERIFY", "999999");
  }
  const afterCap = await verifyOtp(lockUser.id, "EMAIL_VERIFY", "111111");
  check("correct code rejected after 5 wrong attempts", afterCap === false);

  // ---------- Resend cooldown (service level) ----------
  const cooldownUser = await prisma.user.create({
    data: { name: "OTP Cooldown", email: `otp-cool-${stamp}@example.com` },
  });
  createdUserIds.push(cooldownUser.id);

  // The first send may fail because SMTP is not configured; the row still exists.
  try {
    await issueOtp(cooldownUser, "EMAIL_VERIFY");
  } catch {
    /* ignore email transport errors */
  }
  let cooldownError = null;
  try {
    await issueOtp(cooldownUser, "EMAIL_VERIFY");
  } catch (err) {
    cooldownError = err;
  }
  check(
    "second code within 60s blocked",
    cooldownError?.status === 429,
    `status ${cooldownError?.status}`,
  );

  // ---------- Cleanup ----------
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });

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
