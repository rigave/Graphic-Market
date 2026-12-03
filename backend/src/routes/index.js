import { Router } from "express";
import authRoutes from "./auth.routes.js";
import userRoutes from "./user.routes.js";
import productRoutes from "./product.routes.js";
import adminRoutes from "./admin.routes.js";
import paymentRoutes from "./payment.routes.js";
import aiRoutes from "./ai.routes.js";
import { serveAvatar } from "../controllers/user.controller.js";

const router = Router();

router.get("/health", (req, res) =>
  res.json({ status: "ok", uptime: process.uptime() }),
);
router.get("/avatars/:file", serveAvatar);
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/products", productRoutes);
router.use("/payments", paymentRoutes);
router.use("/ai", aiRoutes);
router.use("/admin", adminRoutes);

export default router;
