/**
 * End-to-end check of the admin product-trend and user-management endpoints.
 * Run with the backend on :5000:
 *
 *   node scripts/test-admin-e2e.mjs
 */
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

const localDayKey = (date) => {
  const d = new Date(date);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
};

async function main() {
  const stamp = Date.now();
  await prisma.user.deleteMany({ where: { email: { startsWith: "admin-e2e-" } } });

  const admin = await prisma.user.create({
    data: {
      name: "Admin E2E",
      email: `admin-e2e-admin-${stamp}@example.com`,
      role: "ADMIN",
      emailVerified: true,
    },
  });
  const target = await prisma.user.create({
    data: {
      name: "Target E2E",
      email: `admin-e2e-target-${stamp}@example.com`,
      role: "USER",
      emailVerified: true,
    },
  });
  // Promotion bumps tokenVersion, so use a separate user to test 403s
  const other = await prisma.user.create({
    data: {
      name: "Other E2E",
      email: `admin-e2e-other-${stamp}@example.com`,
      role: "USER",
      emailVerified: true,
    },
  });

  const adminToken = signAccessToken(admin);
  const userToken = signAccessToken(target);
  const otherToken = signAccessToken(other);

  const product = await prisma.product.findFirst({ orderBy: { id: "asc" } });
  const createdEvents = [];
  if (product) {
    for (const hoursAgo of [1, 2]) {
      createdEvents.push(
        await prisma.productEvent.create({
          data: {
            productId: product.id,
            userId: target.id,
            type: "DOWNLOAD",
            createdAt: new Date(Date.now() - hoursAgo * 3_600_000),
          },
        }),
      );
    }
  }

  try {
    // ---------- Access control ----------
    const noAuth = await request("GET", "/admin/users");
    check("admin users requires auth", noAuth.status === 401, `status ${noAuth.status}`);

    const asUser = await request("GET", "/admin/users", { token: userToken });
    check("a normal user is refused", asUser.status === 403, `status ${asUser.status}`);

    // ---------- Analytics ----------
    const analytics = await request("GET", "/admin/products/analytics?days=7", {
      token: adminToken,
    });
    const a = analytics.body?.data;
    check("analytics responds with dashboard fields", analytics.status === 200, `status ${analytics.status}`);
    check(
      "analytics has the card values and 7-day series",
      typeof a?.totalProducts === "number" &&
        typeof a?.publishedProducts === "number" &&
        typeof a?.totalDownloads === "number" &&
        Array.isArray(a?.downloadsByDay) &&
        a.downloadsByDay.length === 7 &&
        Array.isArray(a?.topProducts),
      `rows=${a?.downloadsByDay?.length}`,
    );

    // ---------- Product trend ----------
    if (product) {
      const trend = await request(`GET`, `/admin/products/${product.id}/trend?days=7`, {
        token: adminToken,
      });
      const t = trend.body?.data;
      const dates = t?.series?.map((d) => d.date) ?? [];
      check("trend responds", trend.status === 200, `status ${trend.status}`);
      check(
        "trend has a continuous 7-day series",
        t?.series?.length === 7 &&
          new Set(dates).size === 7 &&
          t.series.every((d) => d.date && typeof d.count === "number"),
        `days=${t?.series?.length}`,
      );
      check(
        "trend counts the seeded downloads for today",
        t?.total >= 2 && t?.lifetime >= t?.total,
        `total=${t?.total} lifetime=${t?.lifetime}`,
      );
      check(
        "trend series includes today",
        dates.includes(localDayKey(new Date())),
        dates[dates.length - 1],
      );

      const missing = await request("GET", "/admin/products/999999999/trend", {
        token: adminToken,
      });
      check("unknown product trend is 404", missing.status === 404, `status ${missing.status}`);

      const trendAsUser = await request("GET", `/admin/products/${product.id}/trend`, {
        token: userToken,
      });
      check("trend is admin-only", trendAsUser.status === 403, `status ${trendAsUser.status}`);
    }

    // ---------- User list ----------
    const list = await request(
      "GET",
      `/admin/users?search=${encodeURIComponent(target.email)}`,
      { token: adminToken },
    );
    const listed = list.body?.data ?? [];
    const found = listed.find((u) => u.id === target.id);
    check("user search returns the target user", list.status === 200 && Boolean(found), `status ${list.status}`);
    check(
      "listed users expose subscription and download count",
      found?.subscription === null && found?.downloadCount === 2,
      `downloads=${found?.downloadCount}`,
    );
    check(
      "user list includes pagination meta",
      list.body?.meta?.page === 1 && list.body?.meta?.totalPages >= 1,
      `total=${list.body?.meta?.total}`,
    );

    const admins = await request(
      "GET",
      `/admin/users?role=ADMIN&search=${encodeURIComponent(admin.email)}`,
      { token: adminToken },
    );
    check(
      "role filter returns the admin",
      admins.body?.data?.some((u) => u.id === admin.id) === true,
    );

    // ---------- Role changes ----------
    const before = await prisma.user.findUnique({ where: { id: target.id } });

    const promote = await request("PATCH", `/admin/users/${target.id}/role`, {
      token: adminToken,
      body: { role: "ADMIN" },
    });
    const promoted = await prisma.user.findUnique({ where: { id: target.id } });
    check(
      "promote to admin succeeds and bumps tokenVersion",
      promote.status === 200 &&
        promote.body?.data?.role === "ADMIN" &&
        promoted.role === "ADMIN" &&
        promoted.tokenVersion === before.tokenVersion + 1,
      `status ${promote.status}`,
    );

    const self = await request("PATCH", `/admin/users/${admin.id}/role`, {
      token: adminToken,
      body: { role: "USER" },
    });
    check("you cannot change your own role", self.status === 400, `status ${self.status}`);

    const badRole = await request("PATCH", `/admin/users/${target.id}/role`, {
      token: adminToken,
      body: { role: "SUPERUSER" },
    });
    check("an unknown role is rejected", badRole.status === 400, `status ${badRole.status}`);

    const unknown = await request("PATCH", "/admin/users/999999999/role", {
      token: adminToken,
      body: { role: "USER" },
    });
    check("changing an unknown user is 404", unknown.status === 404, `status ${unknown.status}`);

    const roleAsUser = await request("PATCH", `/admin/users/${admin.id}/role`, {
      token: otherToken,
      body: { role: "ADMIN" },
    });
    check("role changes are admin-only", roleAsUser.status === 403, `status ${roleAsUser.status}`);

    // ---------- Deletion + cascade ----------
    await prisma.subscription.create({
      data: {
        userId: target.id,
        planId: "starter",
        status: "ACTIVE",
        currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
      },
    });
    await prisma.payment.create({
      data: {
        userId: target.id,
        planId: "starter",
        amount: 9900,
        status: "PAID",
        razorpayOrderId: `order_admin_e2e_${stamp}`,
      },
    });
    await prisma.otp.create({
      data: {
        userId: target.id,
        purpose: "EMAIL_VERIFY",
        codeHash: "hash",
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });

    const deleteSelf = await request("DELETE", `/admin/users/${admin.id}`, {
      token: adminToken,
    });
    check("you cannot delete your own account", deleteSelf.status === 400, `status ${deleteSelf.status}`);

    const deleteUnknown = await request("DELETE", "/admin/users/999999999", {
      token: adminToken,
    });
    check("deleting an unknown user is 404", deleteUnknown.status === 404, `status ${deleteUnknown.status}`);

    const deleteAsUser = await request("DELETE", `/admin/users/${admin.id}`, {
      token: otherToken,
    });
    check("deletion is admin-only", deleteAsUser.status === 403, `status ${deleteAsUser.status}`);

    const remove = await request("DELETE", `/admin/users/${target.id}`, {
      token: adminToken,
    });
    const [goneUser, goneSubs, gonePayments, goneOtps] = await Promise.all([
      prisma.user.findUnique({ where: { id: target.id } }),
      prisma.subscription.count({ where: { userId: target.id } }),
      prisma.payment.count({ where: { userId: target.id } }),
      prisma.otp.count({ where: { userId: target.id } }),
    ]);
    check("delete removes the user", remove.status === 200 && goneUser === null, `status ${remove.status}`);
    check(
      "delete cascades subscriptions, payments and otps",
      goneSubs === 0 && gonePayments === 0 && goneOtps === 0,
      `subs=${goneSubs} payments=${gonePayments} otps=${goneOtps}`,
    );
  } finally {
    if (createdEvents.length) {
      await prisma.productEvent.deleteMany({
        where: { id: { in: createdEvents.map((e) => e.id) } },
      });
    }
    await prisma.user.deleteMany({
      where: { id: { in: [admin.id, target.id, other.id] } },
    });
    await prisma.$disconnect();
  }

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} checks passed`);
  if (passed !== results.length) process.exitCode = 1;
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
