import { prisma } from "../config/prisma.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const DAY = 24 * 60 * 60 * 1000;
const productBrief = {
  id: true,
  name: true,
  category: true,
  price: true,
  viewCount: true,
  downloadCount: true,
};
const userListSelect = {
  id: true,
  name: true,
  email: true,
  avatar: true,
  role: true,
  createdAt: true,
  emailVerified: true,
  subscriptions: {
    orderBy: { updatedAt: "desc" },
    take: 1,
    select: { planId: true, status: true, currentPeriodEnd: true },
  },
  _count: { select: { productEvents: true } },
};

// The User relation is `subscriptions` (array), but the UI wants a single
// optional subscription plus a real download count.
const serializeUser = (user, downloadCount = 0) => {
  const { subscriptions, ...rest } = user;
  return {
    ...rest,
    subscription: subscriptions?.[0] ?? null,
    downloadCount,
  };
};

// Local YYYY-MM-DD key. Avoid toISOString(), which shifts the date in
// timezones ahead of UTC (for example IST).
const dayKey = (date) => {
  const d = new Date(date);
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
};

// Midnight today, then back `days - 1` days so the window includes today
const windowStart = (days) => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  return start;
};

// Continuous daily series: days with no rows become count 0
const fillSeries = (rows, days, start) => {
  const counts = new Map(rows.map((r) => [dayKey(r.day), r.count]));
  const series = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = dayKey(d);
    series.push({ date: key, count: counts.get(key) ?? 0 });
  }
  return series;
};

// ---------- Product trends ----------

// Overall dashboard: totals, category breakdown, top products, and daily trend
export const getProductAnalytics = asyncHandler(async (req, res) => {
  const { days } = req.query;
  const start = windowStart(days);

  const [
    totals,
    published,
    newInRange,
    byCategory,
    topDownloaded,
    topViewed,
    dailyDownloads,
    lifetimeDownloads,
  ] = await Promise.all([
    prisma.product.aggregate({
      _count: { _all: true },
      _sum: { viewCount: true, downloadCount: true },
    }),
    prisma.product.count({ where: { isPublished: true } }),
    prisma.product.count({ where: { createdAt: { gte: start } } }),
    prisma.product.groupBy({
      by: ["category"],
      _count: { _all: true },
      _sum: { viewCount: true, downloadCount: true },
    }),
    prisma.product.findMany({
      orderBy: { downloadCount: "desc" },
      take: 10,
      select: productBrief,
    }),
    prisma.product.findMany({
      orderBy: { viewCount: "desc" },
      take: 10,
      select: productBrief,
    }),
    prisma.$queryRaw`
      SELECT date_trunc('day', "createdAt")::date AS day, COUNT(*)::int AS count
      FROM "ProductEvent"
      WHERE "type" = 'DOWNLOAD' AND "createdAt" >= ${start}
      GROUP BY 1
      ORDER BY 1 ASC`,
    prisma.productEvent.count({ where: { type: "DOWNLOAD" } }),
  ]);

  const downloadsByDay = fillSeries(dailyDownloads, days, start);
  const totalDownloads = downloadsByDay.reduce((sum, d) => sum + d.count, 0);

  res.json({
    success: true,
    data: {
      rangeDays: days,
      // Shape used by the dashboard cards and chart
      totalProducts: totals._count._all,
      publishedProducts: published,
      totalDownloads,
      lifetimeDownloads,
      downloadsByDay,
      topProducts: topDownloaded.slice(0, 5).map((p) => ({
        id: p.id,
        name: p.name,
        downloads: p.downloadCount,
      })),
      // Kept for other admin views
      totals: {
        products: totals._count._all,
        published,
        newInRange,
        views: totals._sum.viewCount ?? 0,
        downloads: totals._sum.downloadCount ?? 0,
      },
      byCategory: byCategory.map((c) => ({
        category: c.category,
        products: c._count._all,
        views: c._sum.viewCount ?? 0,
        downloads: c._sum.downloadCount ?? 0,
      })),
      topDownloaded,
      topViewed,
    },
  });
});

// Trend for one product: daily downloads over a continuous range
export const getProductTrend = asyncHandler(async (req, res) => {
  const id = req.params.id;
  const { days } = req.query;
  const start = windowStart(days);

  const product = await prisma.product.findUnique({
    where: { id },
    select: { id: true, name: true, isPublished: true },
  });
  if (!product) {
    return res
      .status(404)
      .json({ success: false, message: "Product not found" });
  }

  const [rows, lifetime] = await Promise.all([
    prisma.$queryRaw`
      SELECT date_trunc('day', "createdAt")::date AS day, COUNT(*)::int AS count
      FROM "ProductEvent"
      WHERE "productId" = ${id} AND "type" = 'DOWNLOAD' AND "createdAt" >= ${start}
      GROUP BY 1
      ORDER BY 1 ASC`,
    prisma.productEvent.count({ where: { productId: id, type: "DOWNLOAD" } }),
  ]);

  const series = fillSeries(rows, days, start);
  const total = series.reduce((sum, d) => sum + d.count, 0);

  res.json({
    success: true,
    data: {
      product,
      days,
      total,
      lifetime,
      series,
    },
  });
});

// ---------- User tracking ----------

export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, search, role } = req.query;

  const where = {
    ...(role && { role }),
    ...(search && {
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
      ],
    }),
  };

  const [total, users] = await prisma.$transaction([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: userListSelect,
    }),
  ]);

  // Prisma's _count cannot filter by event type, so count downloads here
  const downloadCounts = await prisma.productEvent.groupBy({
    by: ["userId"],
    where: {
      userId: { in: users.map((u) => u.id) },
      type: "DOWNLOAD",
    },
    _count: { _all: true },
  });
  const downloadsByUser = new Map(
    downloadCounts
      .filter((row) => row.userId !== null)
      .map((row) => [row.userId, row._count._all]),
  );

  res.json({
    success: true,
    data: users.map((u) => serializeUser(u, downloadsByUser.get(u.id) ?? 0)),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const getUserDetail = asyncHandler(async (req, res) => {
  const id = req.params.id;
  const since = new Date(Date.now() - 30 * DAY);

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      ...userListSelect,
      updatedAt: true,
      subscriptions: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { status: true, currentPeriodEnd: true, createdAt: true },
      },
      productEvents: {
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          type: true,
          createdAt: true,
          product: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!user) {
    return res.status(404).json({ success: false, message: "User not found" });
  }

  const [downloads30d, views30d] = await Promise.all([
    prisma.productEvent.count({
      where: { userId: id, type: "DOWNLOAD", createdAt: { gte: since } },
    }),
    prisma.productEvent.count({
      where: { userId: id, type: "VIEW", createdAt: { gte: since } },
    }),
  ]);

  res.json({
    success: true,
    data: { ...user, stats: { downloads30d, views30d } },
  });
});

// ---------- User management ----------

// PATCH /admin/users/:id/role  { role: "USER" | "ADMIN" }
export const updateUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body ?? {};

  if (!["USER", "ADMIN"].includes(role)) {
    return res.status(400).json({ success: false, message: "Role must be USER or ADMIN" });
  }
  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({ success: false, message: "You cannot change your own role" });
  }

  const target = await prisma.user.findUnique({ where: { id: Number(req.params.id) }, select: { id: true } });
  if (!target) {
    return res.status(404).json({ success: false, message: "User not found" });
  }

  // Bump tokenVersion so a demoted admin loses access on their next request
  const updated = await prisma.user.update({
    where: { id: target.id },
    data: { role, tokenVersion: { increment: 1 } },
    select: userListSelect,
  });

  res.json({ success: true, data: serializeUser(updated) });
});

// DELETE /admin/users/:id
export const deleteUser = asyncHandler(async (req, res) => {
  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({ success: false, message: "You cannot delete your own account here" });
  }

  const target = await prisma.user.findUnique({ where: { id: Number(req.params.id) }, select: { id: true } });
  if (!target) {
    return res.status(404).json({ success: false, message: "User not found" });
  }

  // Otp, Payment and Subscription rows cascade from the User relation
  await prisma.user.delete({ where: { id: target.id } });
  res.json({ success: true, message: "User deleted" });
});
