import { Router } from "express";
import { authenticate, authorize, optionalAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { uploadProductFiles } from "../middleware/upload.js";
import { replaceProductFiles } from "../controllers/product.controller.js";
import { idParamSchema } from "../validators/user.validator.js";
import {
  uploadUrlSchema,
  createProductSchema,
  createProductFormSchema,
  updateProductSchema,
  listProductsSchema,
} from "../validators/product.validator.js";
import {
  listProducts,
  getProductById,
  createUploadUrl,
  createProduct,
  createProductWithFiles,
  updateProduct,
  deleteProduct,
  downloadProduct,
} from "../controllers/product.controller.js";

const router = Router();

// Browsing is public. A signed-in visitor still gets admin previews and view
// tracking, but no token is required to see the catalogue.
router.get("/", optionalAuth, validate(listProductsSchema, "query"), listProducts);
router.get("/:id", optionalAuth, validate(idParamSchema, "params"), getProductById);
router.get(
  "/:id/download",
  authenticate,
  validate(idParamSchema, "params"),
  downloadProduct,
);

// Admin only
router.post(
  "/upload-url",
  authenticate,
  authorize("ADMIN"),
  validate(uploadUrlSchema),
  createUploadUrl,
);
router.post(
  "/with-files",
  authenticate,
  authorize("ADMIN"),
  uploadProductFiles,
  validate(createProductFormSchema),
  createProductWithFiles,
);
// Admin: replace one or both files. Send multipart with designFile and/or previewFile.
router.put(
  "/:id/files",
  authenticate,
  authorize("ADMIN"),
  uploadProductFiles,
  replaceProductFiles,
);
router.post(
  "/",
  authenticate,
  authorize("ADMIN"),
  validate(createProductSchema),
  createProduct,
);
router.put(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  validate(idParamSchema, "params"),
  validate(updateProductSchema),
  updateProduct,
);
router.delete(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  validate(idParamSchema, "params"),
  deleteProduct,
);

export default router;
