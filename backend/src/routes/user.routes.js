import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { avatarUpload } from "../middleware/avatarUpload.js";
import { passwordLimiter } from "../middleware/rateLimit.js";
import {
  idParamSchema,
  updateUserSchema,
  updateProfileSchema,
  changePasswordSchema,
} from "../validators/user.validator.js";
import {
  getUsers,
  getUserById,
  updateUser,
  deleteUser,
  getProfile,
  updateProfile,
  changePassword,
  uploadAvatar,
} from "../controllers/user.controller.js";

const router = Router();

// Every user route requires a valid access token
router.use(authenticate);

// Current user's profile. Keep these before /:id so "me" is not parsed as an id.
router.get("/me", getProfile);
router.patch("/me", validate(updateProfileSchema), updateProfile);
router.patch(
  "/me/password",
  passwordLimiter,
  validate(changePasswordSchema),
  changePassword,
);
router.post("/me/avatar", avatarUpload, uploadAvatar);

// Admin-only list
router.get("/", authorize("ADMIN"), getUsers);

// Owner or admin checks happen in the middleware below
const ownerOrAdmin = (req, res, next) => {
  if (req.user.id === req.params.id || req.user.role === "ADMIN") return next();
  return res.status(403).json({ success: false, message: "Forbidden" });
};

router
  .route("/:id")
  .get(validate(idParamSchema, "params"), ownerOrAdmin, getUserById)
  .put(
    validate(idParamSchema, "params"),
    ownerOrAdmin,
    validate(updateUserSchema),
    updateUser,
  )
  .delete(validate(idParamSchema, "params"), authorize("ADMIN"), deleteUser);

export default router;
