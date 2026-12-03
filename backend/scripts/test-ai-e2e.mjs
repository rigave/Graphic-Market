/**
 * End-to-end checks for the AI image API that don't need a live provider:
 * auth, prompt validation, per-plan daily quotas, and usage reporting.
 * Set RUN_LIVE_AI=1 to also make one real Cloudflare call.
 *
 *   node scripts/test-ai-e2e.mjs
 */
import bcrypt from "bcryptjs";
import { prisma } from "../src/config/prisma.js";
import { signAccessToken } from "../src/utils/token.js";

const API = process.env.API_URL || "http://localhost:5000/api";
const results = [];

const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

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
    // no body
  }
  return { status: res.status, body: json };
};

async function main() {
  const stamp = Date.now();
  const password = "AiE2e123!";

  const free = await prisma.user.create({
    data: {
      name: "AI E2E Free",
      email: `ai-e2e-free-${stamp}@example.com`,
      password: await bcrypt.hash(password, 12),
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  const subscriber = await prisma.user.create({
    data: {
      name: "AI E2E Pro",
      email: `ai-e2e-pro-${stamp}@example.com`,
      password: await bcrypt.hash(password, 12),
      emailVerified: true,
      emailVerifiedAt: new Date(),
      subscriptions: {
        create: {
          planId: "pro",
          status: "ACTIVE",
          currentPeriodEnd: new Date(Date.now() + 10 * 86_400_000),
        },
      },
    },
  });

  const expired = await prisma.user.create({
    data: {
      name: "AI E2E Expired",
      email: `ai-e2e-expired-${stamp}@example.com`,
      password: await bcrypt.hash(password, 12),
      emailVerified: true,
      emailVerifiedAt: new Date(),
      subscriptions: {
        create: {
          planId: "pro",
          status: "ACTIVE",
          currentPeriodEnd: new Date(Date.now() - 86_400_000),
        },
      },
    },
  });

  try {
    // Auth
    const noAuth = await request("POST", "/ai/image", { body: { prompt: "a red cube" } });
    check("generation requires auth", noAuth.status === 401, `status ${noAuth.status}`);

    const noUsage = await request("GET", "/ai/usage");
    check("usage requires auth", noUsage.status === 401, `status ${noUsage.status}`);

    const freeToken = signAccessToken(free);
    const proToken = signAccessToken(subscriber);
    const expiredToken = signAccessToken(expired);

    // Fresh free user sees the free limit
    const fresh = await request("GET", "/ai/usage", { token: freeToken });
    check(
      "free users get 3 generations a day",
      fresh.status === 200 && fresh.body.data.limit === 3 && fresh.body.data.used === 0,
      `limit=${fresh.body?.data?.limit} used=${fresh.body?.data?.used}`,
    );

    // Prompt validation happens before the provider call
    const short = await request("POST", "/ai/image", {
      token: freeToken,
      body: { prompt: "ab" },
    });
    check("short prompts are rejected", short.status === 400, `status ${short.status}`);

    const long = await request("POST", "/ai/image", {
      token: freeToken,
      body: { prompt: "x".repeat(501) },
    });
    check("long prompts are rejected", long.status === 400, `status ${long.status}`);

    // Fill today's quota and confirm the next call is refused without a provider call
    await prisma.aiGeneration.createMany({
      data: Array.from({ length: 3 }, () => ({
        userId: free.id,
        prompt: "seeded quota",
        provider: "cloudflare",
      })),
    });

    const blocked = await request("POST", "/ai/image", {
      token: freeToken,
      body: { prompt: "a simple red cube" },
    });
    check(
      "the free daily quota is enforced",
      blocked.status === 429 && /limit/i.test(blocked.body?.message ?? ""),
      `status ${blocked.status}`,
    );

    const used = await request("GET", "/ai/usage", { token: freeToken });
    check(
      "usage reports the quota as used",
      used.body.data.used === 3 && used.body.data.remaining === 0,
      `used=${used.body?.data?.used}`,
    );

    // Only today's generations count
    await prisma.aiGeneration.create({
      data: {
        userId: free.id,
        prompt: "yesterday",
        provider: "cloudflare",
        createdAt: new Date(Date.now() - 2 * 86_400_000),
      },
    });
    const stillFull = await request("GET", "/ai/usage", { token: freeToken });
    check(
      "older generations do not count toward today",
      stillFull.body.data.used === 3,
      `used=${stillFull.body?.data?.used}`,
    );

    // Subscribers get the larger limit
    const proUsage = await request("GET", "/ai/usage", { token: proToken });
    check(
      "subscribers get 20 generations a day",
      proUsage.body.data.limit === 20 && proUsage.body.data.used === 0,
      `limit=${proUsage.body?.data?.limit}`,
    );

    // Expired plans fall back to the free limit
    const expiredUsage = await request("GET", "/ai/usage", { token: expiredToken });
    check(
      "expired subscriptions fall back to the free limit",
      expiredUsage.body.data.limit === 3,
      `limit=${expiredUsage.body?.data?.limit}`,
    );

    if (process.env.RUN_LIVE_AI === "1") {
      const live = await request("POST", "/ai/image", {
        token: proToken,
        body: { prompt: "a minimalist logo of a mountain, flat vector" },
      });
      check(
        "a live generation returns an image",
        live.status === 200 && live.body.data.image?.startsWith("data:image/"),
        `status ${live.status}`,
      );
      const after = await request("GET", "/ai/usage", { token: proToken });
      check(
        "a successful generation is charged",
        after.body.data.used === 1,
        `used=${after.body?.data?.used}`,
      );
    } else {
      console.log("SKIP  live generation (set RUN_LIVE_AI=1 to enable)");
    }
  } finally {
    await prisma.user.deleteMany({
      where: { id: { in: [free.id, subscriber.id, expired.id] } },
    });
    await prisma.$disconnect();
  }

  const passed = results.filter((result) => result.ok).length;
  console.log(`\n${passed}/${results.length} checks passed`);
  if (passed !== results.length) process.exitCode = 1;
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
