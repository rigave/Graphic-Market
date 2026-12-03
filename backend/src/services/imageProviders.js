import { env } from "../config/env.js";

const TIMEOUT_MS = 60_000;

const withTimeout = (ms = TIMEOUT_MS) => AbortSignal.timeout(ms);

// Each provider returns { base64, mime } or throws.
// Add a provider by appending { name, run } to PROVIDERS below.

const cloudflareOnce = async (prompt) => {
  const { cfAccountId, cfApiToken } = env.ai;
  if (!cfAccountId || !cfApiToken) throw new Error("Cloudflare not configured");

  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfApiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prompt, steps: 6 }),
      signal: withTimeout(),
    },
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    // Cloudflare rejects prompts its safety filter dislikes with 400 / code 8007.
    // That is the user's prompt, not an outage, so keep the distinction.
    if (res.status === 400 && /NSFW|content/i.test(detail)) {
      throw Object.assign(new Error("Prompt blocked by the image filter"), {
        code: "CONTENT_BLOCKED",
      });
    }
    throw new Error(`Cloudflare ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }

  const json = await res.json();
  if (!json?.result?.image) throw new Error("Cloudflare returned no image");
  return { base64: json.result.image, mime: "image/jpeg" };
};

const cloudflare = async (prompt) => {
  try {
    return await cloudflareOnce(prompt);
  } catch (err) {
    // Cloudflare's safety filter sometimes flags harmless prompts. One silent
    // retry turns most of those false positives into a normal result.
    if (err.code !== "CONTENT_BLOCKED") throw err;
    return cloudflareOnce(prompt);
  }
};

const huggingFace = async (prompt) => {
  if (!env.ai.hfToken) throw new Error("Hugging Face not configured");

  const res = await fetch(
    "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.ai.hfToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ inputs: prompt }),
      signal: withTimeout(),
    },
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`HuggingFace ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }

  const mime = res.headers.get("content-type") ?? "image/jpeg";
  if (!mime.startsWith("image/")) throw new Error("HuggingFace returned no image");
  const buf = Buffer.from(await res.arrayBuffer());
  return { base64: buf.toString("base64"), mime };
};

// Tried in order. The first success wins. Hugging Face is only added when a
// token is configured, so the default setup is Cloudflare-only.
const PROVIDERS = [
  { name: "cloudflare", run: cloudflare },
  ...(env.ai.hfToken ? [{ name: "huggingface", run: huggingFace }] : []),
];

export const generateImage = async (prompt) => {
  const errors = [];
  for (const p of PROVIDERS) {
    try {
      const out = await p.run(prompt);
      return { ...out, provider: p.name };
    } catch (err) {
      // A prompt rejected by every provider's safety filter is the user's
      // problem to fix, so don't pretend the service is down.
      if (err.code === "CONTENT_BLOCKED") {
        throw Object.assign(
          new Error(
            "That prompt was blocked by the image filter. Try describing it differently.",
          ),
          { status: 400 },
        );
      }
      errors.push(`${p.name}: ${err.message}`);
    }
  }

  console.error("[ai] all providers failed:", errors.join(" | "));

  // A 503 tells the client to retry later; key/quota problems are server-side
  throw Object.assign(
    new Error("Image generation is busy. Please try again shortly."),
    { status: 503 },
  );
};
