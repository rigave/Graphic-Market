import { z } from "zod";

export const idParamSchema = z.object({
  id: z.coerce
    .number({ invalid_type_error: "id must be a number" })
    .int()
    .positive(),
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(50).optional(),
    email: z.string().trim().toLowerCase().email().optional(),
    avatar: z.string().url().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(60, "Name is too long"),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().max(72, "Password is too long").optional(),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(72, "Password is too long"),
  })
  .refine((data) => !data.currentPassword || data.currentPassword !== data.newPassword, {
    message: "New password must be different from the current one",
    path: ["newPassword"],
  });
