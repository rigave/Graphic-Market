import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import path from "path";
import { env } from "./config/env.js";
import routes from "./routes/index.js";
import { handleWebhook } from "./controllers/payment.controller.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

const app = express();

// Render sits in front of the app, so trust exactly one proxy hop. This gives
// rate limiting the real client IP and lets secure cookies work over HTTPS.
if (env.nodeEnv === "production") app.set("trust proxy", 1);

// JSON API responses should never come back as an empty 304. Static uploads
// still get their own ETags from express.static.
app.set("etag", false);

// Avatars are served from this origin, but the frontend runs on another port
// in development, so allow cross-origin image loads.
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

const allowedOrigins = new Set(env.clientUrls);
app.use(
  cors({
    origin(origin, callback) {
      // Requests without an Origin (curl, Razorpay webhooks) are allowed; the
      // browser is what enforces CORS for cross-origin page requests.
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      console.warn(`[cors] blocked origin: ${origin}`);
      return callback(null, false);
    },
    credentials: true,
  }),
);
if (env.nodeEnv === "development") app.use(morgan("dev"));

// Razorpay signs the raw request body, so this route must be registered before
// express.json() parses it. It is the source of truth even if the tab closes.
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  handleWebhook,
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Local avatar files. Product previews still live in object storage.
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// API responses are per-user and change often. Without this, browsers revalidate
// with ETag and can hand the client an empty 304 instead of the JSON body.
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

app.use("/api", routes);

app.use(notFound);
app.use(errorHandler);

export default app;
