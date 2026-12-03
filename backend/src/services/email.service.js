import nodemailer from "nodemailer";
import sgMail from "@sendgrid/mail";

const provider = process.env.EMAIL_PROVIDER ?? "mailtrap";
const from = process.env.EMAIL_FROM;

let mailtrapTransport = null;

if (provider === "sendgrid") {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
} else {
  mailtrapTransport = nodemailer.createTransport({
    host: process.env.MAILTRAP_HOST,
    port: Number(process.env.MAILTRAP_PORT ?? 2525),
    auth: {
      user: process.env.MAILTRAP_USER,
      pass: process.env.MAILTRAP_PASS,
    },
  });
}

// One function for the whole app. Callers never know which provider is active.
export const sendEmail = async ({ to, subject, text, html }) => {
  if (provider === "sendgrid") {
    return sgMail.send({ to, from, subject, text, html });
  }
  return mailtrapTransport.sendMail({ from, to, subject, text, html });
};

export const sendOtpEmail = ({ to, name, code, purpose }) => {
  const isReset = purpose === "PASSWORD_RESET";
  const subject = isReset ? "Your password reset code" : "Your email verification code";
  const intro = isReset
    ? "Use this code to reset your password."
    : "Use this code to verify your email address.";

  const text = `Hi ${name},\n\n${intro}\n\nCode: ${code}\n\nThis code expires in 10 minutes. If you didn't request it, you can ignore this email.`;

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto">
      <h2 style="color:#4f46e5">Design Store</h2>
      <p>Hi ${name},</p>
      <p>${intro}</p>
      <p style="font-size:32px;letter-spacing:8px;font-weight:bold;background:#f1f5f9;padding:16px;text-align:center;border-radius:8px">
        ${code}
      </p>
      <p style="color:#64748b;font-size:13px">This code expires in 10 minutes. If you didn't request it, you can ignore this email.</p>
    </div>`;

  return sendEmail({ to, subject, text, html });
};