import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";
import app from "./app.js";

// Neon's free tier suspends compute after inactivity. The first connection can
// fail with P1001 while the database wakes up, so retry instead of exiting.
const MAX_CONNECT_ATTEMPTS = 6;
const RETRY_DELAY_MS = 5000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const connectWithRetry = async () => {
  for (let attempt = 1; attempt <= MAX_CONNECT_ATTEMPTS; attempt += 1) {
    try {
      await prisma.$connect();
      console.log("✅ Connected to Neon database");
      return;
    } catch (error) {
      const retryable =
        error?.errorCode === "P1001" || error?.errorCode === "P1017";
      if (!retryable || attempt === MAX_CONNECT_ATTEMPTS) throw error;

      console.warn(
        `⏳ Database unavailable (attempt ${attempt}/${MAX_CONNECT_ATTEMPTS}). ` +
          `Retrying in ${RETRY_DELAY_MS / 1000}s...`,
      );
      await sleep(RETRY_DELAY_MS);
    }
  }
};

const startServer = async () => {
  try {
    await connectWithRetry();

    // Render requires the process to listen on all interfaces.
    const server = app.listen(env.port, "0.0.0.0", () =>
      console.log(`🚀 Server listening on 0.0.0.0:${env.port}`),
    );

    const shutdown = async () => {
      console.log("Shutting down...");
      server.close(async () => {
        await prisma.$disconnect();
        process.exit(0);
      });
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (error) {
    console.error("❌ Failed to start server:", error);
    await prisma.$disconnect();
    process.exit(1);
  }
};

startServer();
