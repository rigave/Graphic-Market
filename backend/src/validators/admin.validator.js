import { z } from "zod";

const emptyToUndefined = (value) => (value === "" ? undefined : value);

export const analyticsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
});

export const listUsersSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(100).optional(),
  ),
  role: z.preprocess(
    emptyToUndefined,
    z.enum(["USER", "ADMIN"]).optional(),
  ),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(["USER", "ADMIN"]),
});
