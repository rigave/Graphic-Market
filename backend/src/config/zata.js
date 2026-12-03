import dotenv from "dotenv";
dotenv.config();

const required = [
  "ZATA_ENDPOINT",
  "ZATA_ACCESS_KEY_ID",
  "ZATA_SECRET_ACCESS_KEY",
  "ZATA_BUCKET",
];
const missing = required.filter((key) => !process.env[key]);

if (missing.length) {
  console.error(`❌ Missing Zata environment variables: ${missing.join(", ")}`);
  process.exit(1);
}

export const zata = {
  endpoint: process.env.ZATA_ENDPOINT,
  region: process.env.ZATA_REGION || "us-east-1",
  accessKeyId: process.env.ZATA_ACCESS_KEY_ID,
  secretAccessKey: process.env.ZATA_SECRET_ACCESS_KEY,
  bucket: process.env.ZATA_BUCKET,
};
