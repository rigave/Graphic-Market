import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ command, mode }) => {
  // Vite inlines this at build time. Without it the bundle calls `/api/...` on
  // the frontend host, which returns HTML (empty lists) or 405 on POST (login).
  // Fail the build instead of shipping a broken app.
  if (command === "build") {
    const env = loadEnv(mode, process.cwd(), "");
    if (!env.VITE_API_URL) {
      throw new Error(
        "VITE_API_URL is not set. Add it to .env locally, or to the Vercel " +
          "project's Production environment variables, then rebuild.",
      );
    }
  }

  return {
    plugins: [react(), tailwindcss()],
  };
});
