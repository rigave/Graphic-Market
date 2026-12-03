import { z } from "zod";

export const PRODUCT_CATEGORIES = [
  "UI_KITS",
  "ICONS",
  "ILLUSTRATIONS",
  "MOCKUPS",
  "TEMPLATES",
  "FONTS",
  "PHOTOSHOP_ACTIONS",
  "BRANDING",
  "SOCIAL_MEDIA",
  "OTHER",
];

export const DESIGN_MIME_TYPES = [
  "application/pdf",
  "application/zip",
  "image/png",
  "image/jpeg",
  "image/svg+xml",
  "image/vnd.adobe.photoshop",
  "application/postscript",
  "application/illustrator",
];
export const PREVIEW_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"];

const MB = 1024 * 1024;

export const uploadUrlSchema = z
  .object({
    type: z.enum(["design", "preview"]),
    fileName: z.string().trim().min(1).max(200),
    contentType: z.string().trim(),
    size: z.coerce.number().int().positive(),
  })
  .superRefine((val, ctx) => {
    const allowed =
      val.type === "design" ? DESIGN_MIME_TYPES : PREVIEW_MIME_TYPES;
    const maxSize = val.type === "design" ? 500 * MB : 10 * MB;

    if (!allowed.includes(val.contentType)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contentType"],
        message: "Unsupported file type",
      });
    }
    if (val.size > maxSize) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["size"],
        message: `File too large (max ${maxSize / MB} MB)`,
      });
    }
  });

export const createProductSchema = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(5000),
  category: z.enum(PRODUCT_CATEGORIES),
  price: z.coerce.number().int().min(0).max(100_000_000), // smallest currency unit
  currency: z.string().trim().toUpperCase().length(3).default("USD"),
  isPublished: z.boolean().default(false),
  creatorId: z.coerce.number().int().positive().optional(), // defaults to the logged-in admin
  designFileKey: z.string().startsWith("products/designs/").max(500),
  designFileName: z.string().trim().min(1).max(200),
  designFileSize: z.coerce
    .number()
    .int()
    .positive()
    .max(500 * MB),
  designFileType: z.string().trim().max(100),
  previewImageKey: z.string().startsWith("products/previews/").max(500),
});

export const updateProductSchema = createProductSchema.partial();

// Multipart form fields arrive as strings, so isPublished is converted explicitly.
// The file metadata comes from multer, not from the client.
export const createProductFormSchema = createProductSchema
  .omit({
    designFileKey: true,
    designFileName: true,
    designFileSize: true,
    designFileType: true,
    previewImageKey: true,
  })
  .extend({
    isPublished: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
  });

export const listProductsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  category: z.enum(PRODUCT_CATEGORIES).optional(),
  search: z.string().trim().max(100).optional(),
  sort: z
    .enum(["newest", "popular", "downloads", "price_asc", "price_desc"])
    .default("newest"),
  published: z.enum(["true", "false"]).optional(), // admin only
});
