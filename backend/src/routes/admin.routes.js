import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/user.validator.js";
import {
  analyticsQuerySchema,
  listUsersSchema,
  updateUserRoleSchema,
} from "../validators/admin.validator.js";
import {
  getProductAnalytics,
  getProductTrend,
  listUsers,
  getUserDetail,
  updateUserRole,
  deleteUser,
} from "../controllers/admin.controller.js";

const router = Router();

// All admin routes: logged in and ADMIN role
router.use(authenticate, authorize("ADMIN"));

// Product trends
router.get(
  "/products/analytics",
  validate(analyticsQuerySchema, "query"),
  getProductAnalytics,
);
router.get(
  "/products/:id/trend",
  validate(idParamSchema, "params"),
  validate(analyticsQuerySchema, "query"),
  getProductTrend,
);

// User tracking
router.get("/users", validate(listUsersSchema, "query"), listUsers);
router.get("/users/:id", validate(idParamSchema, "params"), getUserDetail);
router.patch("/users/:id/role", validate(idParamSchema, "params"), validate(updateUserRoleSchema), updateUserRole);
router.delete("/users/:id", validate(idParamSchema, "params"), deleteUser);

export default router;
