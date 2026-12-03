import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { aiLimiter } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";
import { createImage, getUsage } from "../controllers/ai.controller.js";

const router = Router();

const imageSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(3, "Describe the image")
    .max(500, "Prompt is too long"),
});

router.get("/usage", authenticate, getUsage);
router.post("/image", authenticate, aiLimiter, validate(imageSchema), createImage);

export default router;
