import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { generateImage } from "../services/imageProviders.js";
import { isSubscribed } from "../services/subscription.service.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const DAY_MS = 86_400_000;

// A bad numeric env value should not disable the quota
const limitFor = (subscribed) => {
  const value = subscribed ? env.ai.subscriberDailyLimit : env.ai.freeDailyLimit;
  const fallback = subscribed ? 20 : 3;
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
};

const getLimit = async (userId) =>
  limitFor(await isSubscribed(userId));

const usedToday = (userId) =>
  prisma.aiGeneration.count({
    where: { userId, createdAt: { gte: new Date(Date.now() - DAY_MS) } },
  });

// GET /ai/usage
export const getUsage = asyncHandler(async (req, res) => {
  const [limit, used] = await Promise.all([
    getLimit(req.user.id),
    usedToday(req.user.id),
  ]);
  res.json({
    success: true,
    data: { limit, used, remaining: Math.max(0, limit - used) },
  });
});

// POST /ai/image  { prompt }
export const createImage = asyncHandler(async (req, res) => {
  const { prompt } = req.body;

  const [limit, used] = await Promise.all([
    getLimit(req.user.id),
    usedToday(req.user.id),
  ]);
  if (used >= limit) {
    return res.status(429).json({
      success: false,
      message: `Daily limit reached (${limit}). Subscribe for more generations.`,
    });
  }

  const { base64, mime, provider } = await generateImage(prompt);

  // Failures are not charged: only successful generations are logged
  await prisma.aiGeneration.create({
    data: { userId: req.user.id, prompt: prompt.slice(0, 500), provider },
  });

  res.json({
    success: true,
    data: {
      image: `data:${mime};base64,${base64}`,
      remaining: Math.max(0, limit - used - 1),
    },
  });
});
