import crypto from "crypto";
import fs from "fs";
import path from "path";
import { prisma } from "../config/prisma.js";
import { asyncHandler } from "../middleware/errorHandler.js";
import {
  getUploadUrl,
  getDownloadUrl,
  deleteObject,
  uploadFile,
} from "../services/storage.service.js";
import { hasActiveSubscription } from "../services/entitlement.service.js";
import { serializeProduct } from "../utils/product.serializer.js";

const productInclude = {
  creator: { select: { id: true, name: true, avatar: true } },
};

const SORT_OPTIONS = {
  newest: { createdAt: "desc" },
  popular: { viewCount: "desc" },
  downloads: { downloadCount: "desc" },
  price_asc: { price: "asc" },
  price_desc: { price: "desc" },
};

const safeFileName = (name) =>
  name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);

// ---------- Upload (admin) ----------

// Step 1 of creating a product: get a presigned URL, then upload the file from the browser
export const createUploadUrl = asyncHandler(async (req, res) => {
  const { type, fileName, contentType } = req.body;
  const folder = type === "preview" ? "previews" : "designs";
  const key = `products/${folder}/${Date.now()}-${crypto.randomUUID()}-${safeFileName(fileName)}`;

  const uploadUrl = await getUploadUrl(key, contentType);
  res
    .status(201)
    .json({ success: true, data: { key, uploadUrl, expiresIn: 300 } });
});

// ---------- Read (admin and user) ----------

export const listProducts = asyncHandler(async (req, res) => {
  const { page, limit, category, search, sort, published } = req.query;
  const isAdmin = req.user?.role === "ADMIN";

  const where = {
    // Users only see published products. Admins can filter by published status.
    ...(isAdmin
      ? published !== undefined && { isPublished: published === "true" }
      : { isPublished: true }),
    ...(category && { category }),
    ...(search && {
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ],
    }),
  };

  const [total, items] = await prisma.$transaction([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: SORT_OPTIONS[sort],
      skip: (page - 1) * limit,
      take: limit,
      include: productInclude,
    }),
  ]);

  const data = await Promise.all(
    items.map((p) => serializeProduct(p, isAdmin)),
  );

  res.json({
    success: true,
    data,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

export const getProductById = asyncHandler(async (req, res) => {
  const id = req.params.id;
  const isAdmin = req.user?.role === "ADMIN";

  const product = await prisma.product.findUnique({
    where: { id },
    include: productInclude,
  });
  if (!product || (!isAdmin && !product.isPublished)) {
    return res
      .status(404)
      .json({ success: false, message: "Product not found" });
  }

  // Track views for signed-in users only (admins and anonymous visits would
  // otherwise skew the trends).
  if (!isAdmin && req.user) {
    await prisma.$transaction([
      prisma.product.update({
        where: { id },
        data: { viewCount: { increment: 1 } },
      }),
      prisma.productEvent.create({
        data: { productId: id, userId: req.user.id, type: "VIEW" },
      }),
    ]);
  }

  res.json({ success: true, data: await serializeProduct(product, isAdmin) });
});

// Returns a short-lived download link. Requires an active subscription (admins bypass).
export const downloadProduct = asyncHandler(async (req, res) => {
  const id = req.params.id;
  const isAdmin = req.user.role === "ADMIN";

  const product = await prisma.product.findUnique({ where: { id } });
  if (!product || !product.isPublished) {
    return res
      .status(404)
      .json({ success: false, message: "Product not found" });
  }

  if (!isAdmin && !(await hasActiveSubscription(req.user.id))) {
    return res
      .status(402)
      .json({
        success: false,
        message: "An active subscription is required to download",
      });
  }

  const url = await getDownloadUrl(
    product.designFileKey,
    product.designFileName,
    300,
  );

  await prisma.$transaction([
    prisma.product.update({
      where: { id },
      data: { downloadCount: { increment: 1 } },
    }),
    prisma.productEvent.create({
      data: { productId: id, userId: req.user.id, type: "DOWNLOAD" },
    }),
  ]);

  res.json({
    success: true,
    data: { url, fileName: product.designFileName, expiresIn: 300 },
  });
});

// ---------- Write (admin only, enforced in routes) ----------

export const createProduct = asyncHandler(async (req, res) => {
  const { creatorId, ...data } = req.body;
  const finalCreatorId = creatorId ?? req.user.id;

  const creator = await prisma.user.findUnique({
    where: { id: finalCreatorId },
    select: { id: true },
  });
  if (!creator) {
    return res
      .status(400)
      .json({ success: false, message: "creatorId does not match any user" });
  }

  const product = await prisma.product.create({
    data: { ...data, creatorId: creator.id },
    include: productInclude,
  });

  res
    .status(201)
    .json({ success: true, data: await serializeProduct(product, true) });
});

// Multipart variant: accepts designFile + previewFile and streams them to Zata.
// The temp files are removed after the response by the upload middleware.
export const createProductWithFiles = asyncHandler(async (req, res) => {
  const designFile = req.files?.designFile?.[0];
  const previewFile = req.files?.previewFile?.[0];
  const tempPaths = [designFile?.path, previewFile?.path].filter(Boolean);
  const uploadedKeys = [];

  try {
    if (!designFile || !previewFile) {
      return res.status(400).json({
        success: false,
        message: "designFile and previewFile are required",
      });
    }
    if (previewFile.size > 10 * 1024 * 1024) {
      return res
        .status(400)
        .json({ success: false, message: "Preview image is too large (max 10 MB)" });
    }

    const { creatorId, ...data } = req.body;
    const creator = await prisma.user.findUnique({
      where: { id: creatorId ?? req.user.id },
      select: { id: true },
    });
    if (!creator) {
      return res
        .status(400)
        .json({ success: false, message: "creatorId does not match any user" });
    }

    const designKey = `products/designs/${Date.now()}-${crypto.randomUUID()}-${safeFileName(designFile.originalname)}`;
    const previewKey = `products/previews/${Date.now()}-${crypto.randomUUID()}-${safeFileName(previewFile.originalname)}`;

    await uploadFile(
      designKey,
      designFile.path,
      designFile.mimetype,
      designFile.size,
    );
    uploadedKeys.push(designKey);

    await uploadFile(
      previewKey,
      previewFile.path,
      previewFile.mimetype,
      previewFile.size,
    );
    uploadedKeys.push(previewKey);

    const product = await prisma.product.create({
      data: {
        ...data,
        creatorId: creator.id,
        designFileKey: designKey,
        designFileName: designFile.originalname,
        designFileSize: designFile.size,
        designFileType: designFile.mimetype,
        previewImageKey: previewKey,
      },
      include: productInclude,
    });

    res
      .status(201)
      .json({ success: true, data: await serializeProduct(product, true) });
  } catch (err) {
    // Roll back uploaded objects if the product could not be saved.
    await Promise.allSettled(uploadedKeys.map(deleteObject));
    throw err;
  } finally {
    // Always remove the temp files (also done by the upload middleware on finish).
    await Promise.allSettled(tempPaths.map((p) => fs.promises.unlink(p)));
  }
});

export const updateProduct = asyncHandler(async (req, res) => {
  const id = req.params.id;

  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    return res
      .status(404)
      .json({ success: false, message: "Product not found" });
  }

  const { creatorId, ...data } = req.body;
  if (creatorId !== undefined) {
    const creator = await prisma.user.findUnique({
      where: { id: creatorId },
      select: { id: true },
    });
    if (!creator) {
      return res
        .status(400)
        .json({ success: false, message: "creatorId does not match any user" });
    }
    data.creatorId = creator.id;
  }

  const product = await prisma.product.update({
    where: { id },
    data,
    include: productInclude,
  });

  // Remove replaced files from Zata (best effort)
  const stale = [];
  if (data.designFileKey && data.designFileKey !== existing.designFileKey)
    stale.push(existing.designFileKey);
  if (data.previewImageKey && data.previewImageKey !== existing.previewImageKey)
    stale.push(existing.previewImageKey);
  await Promise.allSettled(stale.map(deleteObject));

  res.json({ success: true, data: await serializeProduct(product, true) });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const id = req.params.id;

  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) {
    return res
      .status(404)
      .json({ success: false, message: "Product not found" });
  }

  // ProductEvent rows are removed by the cascade
  await prisma.product.delete({ where: { id } });
  await Promise.allSettled([
    deleteObject(product.designFileKey),
    deleteObject(product.previewImageKey),
  ]);

  res.json({ success: true, message: "Product deleted" });
});

// Admin: replace design file and/or preview image
export const replaceProductFiles = asyncHandler(async (req, res) => {
  const designFile = req.files?.designFile?.[0];
  const previewFile = req.files?.previewFile?.[0];
  const tempPaths = [designFile?.path, previewFile?.path].filter(Boolean);

  try {
    if (!designFile && !previewFile) {
      return res.status(400).json({ success: false, message: "Choose at least one file to replace" });
    }

    const product = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    const data = {};
    const oldKeys = [];

    if (designFile) {
      // Basic validation - check if it's a zip file by extension
      const isZip = designFile.originalname.toLowerCase().endsWith(".zip") ||
                    designFile.mimetype === "application/zip" ||
                    designFile.mimetype === "application/x-zip-compressed";
      if (!isZip) {
        return res.status(400).json({ success: false, message: "Design file must be a ZIP archive" });
      }
      const key = `products/designs/${Date.now()}-${crypto.randomUUID()}-${safeFileName(designFile.originalname)}`;
      await uploadFile(key, designFile.path, "application/zip", designFile.size);
      oldKeys.push(product.designFileKey);
      Object.assign(data, {
        designFileKey: key,
        designFileName: designFile.originalname,
        designFileSize: designFile.size,
        designFileType: "application/zip",
      });
    }

    if (previewFile) {
      const key = `products/previews/${Date.now()}-${crypto.randomUUID()}${path.extname(previewFile.originalname).toLowerCase()}`;
      await uploadFile(key, previewFile.path, previewFile.mimetype, previewFile.size);
      oldKeys.push(product.previewImageKey);
      Object.assign(data, { previewImageKey: key });
    }

    const updated = await prisma.product.update({ where: { id: product.id }, data });

    // Delete the old files only after the new ones are saved
    await Promise.allSettled(oldKeys.filter(Boolean).map(deleteObject));

    res.json({ success: true, data: await serializeProduct(updated, true) });
  } catch (err) {
    res.status(500).json({ success: false, message: "Could not replace files" });
  } finally {
    // Always remove the temp files
    await Promise.allSettled(tempPaths.map((p) => fs.promises.unlink(p)));
  }
});
