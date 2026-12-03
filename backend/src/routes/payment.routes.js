import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import {
  createOrderSchema,
  verifyPaymentSchema,
  failedPaymentSchema,
} from "../validators/payment.validator.js";
import {
  listPlans,
  getMySubscription,
  createOrder,
  verifyPayment,
  markPaymentFailed,
} from "../controllers/payment.controller.js";

const router = Router();

router.get("/plans", listPlans);
router.get("/me", authenticate, getMySubscription);
router.post("/order", authenticate, validate(createOrderSchema), createOrder);
router.post("/verify", authenticate, validate(verifyPaymentSchema), verifyPayment);
router.post("/failed", authenticate, validate(failedPaymentSchema), markPaymentFailed);

export default router;
