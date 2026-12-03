import { z } from "zod";

export const registerSchema = z.object({
  name: z
    .string({ required_error: "Name is required" })
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(50, "Name must be at most 50 characters"),
  email: z
    .string({ required_error: "Email is required" })
    .trim()
    .toLowerCase()
    .email("Invalid email address"),
  password: z
    .string({ required_error: "Password is required" })
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password must be at most 72 characters")
    .regex(/[A-Za-z]/, "Password must contain a letter")
    .regex(/[0-9]/, "Password must contain a number"),
});

export const loginSchema = z.object({
  email: z
    .string({ required_error: "Email is required" })
    .trim()
    .toLowerCase()
    .email("Invalid email address"),
  password: z
    .string({ required_error: "Password is required" })
    .min(1, "Password is required"),
});

const email = z.string().trim().toLowerCase().email("Enter a valid email");
const code = z.string().regex(/^\d{6}$/, "Code must be 6 digits");
const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be at most 72 characters"); // bcrypt limit

export const emailSchema = z.object({ email });

export const verifyEmailSchema = z.object({ email, code });

export const resetPasswordSchema = z.object({
  email,
  code,
  newPassword: password,
});

export const googleSchema = z.object({
  credential: z
    .string({ required_error: "Google credential is required" })
    .min(20, "Invalid Google credential"),
});
