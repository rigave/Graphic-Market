import bcrypt from "bcryptjs";
import crypto from "crypto";
import { unlink } from "fs/promises";
import path from "path";
import { prisma } from "../config/prisma.js";
import { asyncHandler } from "../middleware/errorHandler.js";
import { AVATAR_EXTENSIONS } from "../middleware/avatarUpload.js";
import { sanitizeUser } from "../utils/sanitize.js";
import { issueAuthTokens } from "../services/auth.service.js";
import {
  deleteObject,
  getViewUrl,
  uploadObject,
} from "../services/storage.service.js";

const AVATAR_PATH = "/api/avatars/";
const AVATAR_FILE = /^[0-9a-f-]{36}\.(jpg|png|webp)$/i;

const PROFILE_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  emailVerified: true,
  avatar: true,
  createdAt: true,
  password: true, // only used to compute hasPassword, never returned
  googleId: true,
  subscriptions: {
    orderBy: { updatedAt: "desc" },
    take: 1,
    select: { planId: true, status: true, currentPeriodEnd: true },
  },
};

// Strips secrets and adds the flags the UI needs. The User relation is
// `subscriptions` (an array with a unique userId), so expose the latest one.
const shapeProfile = ({ password, googleId, subscriptions, ...user }) => ({
  ...user,
  hasPassword: !!password,
  hasGoogle: !!googleId,
  subscription: subscriptions?.[0] ?? null,
});

// Admin only (enforced in routes)
export const getUsers = asyncHandler(async (req, res) => {
  const users = await prisma.user.findMany({ orderBy: { createdAt: "desc" } });
  res.json({ success: true, data: users.map(sanitizeUser) });
});

// Owner or admin
export const getUserById = asyncHandler(async (req, res) => {
  const id = req.params.id; // already a number from validation
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user)
    return res.status(404).json({ success: false, message: "User not found" });
  res.json({ success: true, data: sanitizeUser(user) });
});

// Owner or admin
export const updateUser = asyncHandler(async (req, res) => {
  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: req.body, // validated by updateUserSchema
  });
  res.json({ success: true, data: sanitizeUser(user) });
});

// Admin only
export const deleteUser = asyncHandler(async (req, res) => {
  await prisma.user.delete({ where: { id: req.params.id } });
  res.json({ success: true, message: "User deleted" });
});

// ---------- Current user's profile ----------

// GET /users/me
export const getProfile = asyncHandler(async (req, res) => {
  const [user, downloads, aiGenerations] = await Promise.all([
    prisma.user.findUnique({
      where: { id: req.user.id },
      select: PROFILE_SELECT,
    }),
    prisma.productEvent.count({
      where: { userId: req.user.id, type: "DOWNLOAD" },
    }),
    prisma.aiGeneration.count({ where: { userId: req.user.id } }),
  ]);

  if (!user) {
    return res.status(404).json({ success: false, message: "User not found" });
  }

  res.json({
    success: true,
    data: { ...shapeProfile(user), stats: { downloads, aiGenerations } },
  });
});

// PATCH /users/me  { name }
export const updateProfile = asyncHandler(async (req, res) => {
  const user = await prisma.user.update({
    where: { id: req.user.id },
    data: { name: req.body.name },
    select: PROFILE_SELECT,
  });
  res.json({ success: true, data: shapeProfile(user) });
});

// PATCH /users/me/password  { currentPassword?, newPassword }
export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) {
    return res.status(404).json({ success: false, message: "User not found" });
  }

  // Google-only accounts have no password yet, so they can set one without
  // supplying a current password.
  if (user.password) {
    const ok =
      !!currentPassword && (await bcrypt.compare(currentPassword, user.password));
    if (!ok) {
      return res
        .status(400)
        .json({ success: false, message: "Current password is incorrect" });
    }
  }

  // Bumping tokenVersion signs out every other session (access and refresh).
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      password: await bcrypt.hash(newPassword, 12),
      tokenVersion: { increment: 1 },
    },
  });

  // This session gets a fresh token so the user stays logged in here
  const accessToken = issueAuthTokens(res, updated);

  res.json({
    success: true,
    message: "Password updated",
    data: { accessToken },
  });
});

// POST /users/me/avatar  (multipart, field: "avatar")
export const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    return res
      .status(400)
      .json({ success: false, message: "Choose an image to upload" });
  }

  const extension = AVATAR_EXTENSIONS[req.file.mimetype];
  const fileName = `${crypto.randomUUID()}${extension}`;
  const key = `avatars/${fileName}`;

  // Render's disk is ephemeral, so store avatars with the product assets.
  await uploadObject(key, req.file.buffer, req.file.mimetype);

  const avatar = `${AVATAR_PATH}${fileName}`;
  const current = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { avatar: true },
  });

  await prisma.user.update({ where: { id: req.user.id }, data: { avatar } });

  // Best-effort cleanup: remove the previous object, but never fail the upload
  // because an old avatar is missing.
  if (current?.avatar?.startsWith(AVATAR_PATH)) {
    const previous = current.avatar.slice(AVATAR_PATH.length);
    if (AVATAR_FILE.test(previous)) {
      await deleteObject(`avatars/${previous}`).catch(() => {});
    }
  } else if (current?.avatar?.startsWith("/uploads/avatars/")) {
    // Legacy local avatar from before object storage.
    const oldPath = path.join(process.cwd(), current.avatar.replace(/^\/+/, ""));
    await unlink(oldPath).catch(() => {});
  }

  res.status(201).json({ success: true, data: { avatar } });
});

// GET /avatars/:file  (public)
// Avatars are public, but the storage bucket is private. Redirect to a short
// lived signed URL instead of proxying every byte through the API.
export const serveAvatar = asyncHandler(async (req, res) => {
  const { file } = req.params;
  if (!AVATAR_FILE.test(file)) {
    return res.status(404).json({ success: false, message: "Avatar not found" });
  }

  const url = await getViewUrl(`avatars/${file}`);
  res.set("Cache-Control", "public, max-age=3600");
  res.redirect(302, url);
});
