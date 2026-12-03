import { verifyAccessToken } from "../utils/token.js";
import { prisma } from "../config/prisma.js";

export const authenticate = async (req, res, next) => {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({ success: false, message: "Missing access token" });
  }

  try {
    const payload = verifyAccessToken(header.slice(7));

    const user = await prisma.user.findUnique({
      where: { id: Number(payload.sub) },
      select: { id: true, role: true, tokenVersion: true, emailVerified: true },
    });

    if (!user || user.tokenVersion !== payload.tv) {
      return res
        .status(401)
        .json({ success: false, message: "Session expired. Please log in again." });
    }

    req.user = { id: user.id, role: user.role, emailVerified: user.emailVerified };
    next();
  } catch {
    return res
      .status(401)
      .json({ success: false, message: "Invalid or expired access token" });
  }
};

export const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({
          success: false,
          message: "Forbidden: insufficient permissions",
        });
    }
    next();
  };

// Public pages still personalize for a signed-in visitor (admin previews, view
// tracking), but a missing or stale token must never block them.
export const optionalAuth = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return next();

  try {
    const payload = verifyAccessToken(header.slice(7));
    const user = await prisma.user.findUnique({
      where: { id: Number(payload.sub) },
      select: { id: true, role: true, tokenVersion: true, emailVerified: true },
    });

    if (user && user.tokenVersion === payload.tv) {
      req.user = {
        id: user.id,
        role: user.role,
        emailVerified: user.emailVerified,
      };
    }
  } catch {
    // Ignore an invalid token: the visitor is treated as anonymous.
  }

  next();
};