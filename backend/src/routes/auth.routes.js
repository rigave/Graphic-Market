import { Router } from "express";
import { validate } from "../middleware/validate.js";
import { authenticate } from "../middleware/auth.js";
import { loginLimiter, otpLimiter } from "../middleware/rateLimit.js";
import {
  registerSchema,
  loginSchema,
  emailSchema,
  verifyEmailSchema,
  resetPasswordSchema,
  googleSchema,
} from "../validators/auth.validator.js";
import {
  register,
  login,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  refresh,
  logout,
  me,
  googleLogin,
  googleCallback,
  googleIdTokenLogin,
} from "../controllers/auth.controller.js";

const router = Router();

router.post("/register", validate(registerSchema), register);
router.post("/login", loginLimiter, validate(loginSchema), login);
router.post("/verify-email", otpLimiter, validate(verifyEmailSchema), verifyEmail);
router.post("/resend-verification", otpLimiter, validate(emailSchema), resendVerification);
router.post("/forgot-password", otpLimiter, validate(emailSchema), forgotPassword);
router.post("/reset-password", otpLimiter, validate(resetPasswordSchema), resetPassword);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.get("/me", authenticate, me);

router.post("/google", loginLimiter, validate(googleSchema), googleIdTokenLogin);

// Legacy redirect flow (kept so existing links keep working)
router.get("/google", googleLogin);
router.get("/google/callback", googleCallback);

export default router;