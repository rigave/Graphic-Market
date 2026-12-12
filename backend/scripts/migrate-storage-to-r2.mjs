// One-off copy: move every object from the legacy Zata bucket to Cloudflare R2.
//
// Product keys (`products/...`) and avatar keys (`avatars/...`) are stored in
// PostgreSQL, not URLs, so no database change is required — only the bytes need
// to exist in the new bucket.
//
// Usage (from backend/), with both ZATA_* and R2_* set in .env:
//
//   npm run storage:migrate -- --dry-run   # list what would be copied
//   npm run storage:migrate                # copy for real
//
// Existing objects in R2 are skipped unless --overwrite is passed.
// The source bucket is never modified.
import "dotenv/config";
import {
  S3Client,
  ListObjectsV2Command,
  GetObjectCommand,
  PutObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { r2 } from "../src/config/r2.js";

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has("--dry-run");
const OVERWRITE = args.has("--overwrite");

const source = {
  endpoint: process.env.ZATA_ENDPOINT,
  region: process.env.ZATA_REGION || "us-east-1",
  bucket: process.env.ZATA_BUCKET,
  accessKeyId: process.env.ZATA_ACCESS_KEY_ID,
  secretAccessKey: process.env.ZATA_SECRET_ACCESS_KEY,
};

const missing = Object.entries(source)
  .filter(([, value]) => !value)
  .map(([key]) => key);

if (missing.length) {
  console.error(
    `❌ Missing legacy Zata variables: ${missing.join(", ")}.\n` +
      "Uncomment the ZATA_* block in backend/.env to run this one time.",
  );
  process.exit(1);
}

const from = new S3Client({
  endpoint: source.endpoint,
  region: source.region,
  forcePathStyle: true,
  credentials: {
    accessKeyId: source.accessKeyId,
    secretAccessKey: source.secretAccessKey,
  },
});

const to = new S3Client({
  endpoint: r2.endpoint,
  region: r2.region,
  forcePathStyle: true,
  credentials: {
    accessKeyId: r2.accessKeyId,
    secretAccessKey: r2.secretAccessKey,
  },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

const existsInR2 = async (key) => {
  try {
    await to.send(new HeadObjectCommand({ Bucket: r2.bucket, Key: key }));
    return true;
  } catch (error) {
    if (error?.$metadata?.httpStatusCode === 404) return false;
    throw error;
  }
};

const run = async () => {
  console.log(
    `Copying ${source.bucket} → ${r2.bucket}${DRY_RUN ? " (dry run)" : ""}`,
  );

  let token;
  let copied = 0;
  let skipped = 0;
  let failed = 0;
  let bytes = 0;

  do {
    const page = await from.send(
      new ListObjectsV2Command({
        Bucket: source.bucket,
        ContinuationToken: token,
      }),
    );

    for (const item of page.Contents ?? []) {
      const key = item.Key;
      if (!key || key.endsWith("/")) continue;

      if (!OVERWRITE && (await existsInR2(key))) {
        skipped += 1;
        continue;
      }

      if (DRY_RUN) {
        console.log(`would copy ${key} (${item.Size} bytes)`);
        copied += 1;
        bytes += item.Size ?? 0;
        continue;
      }

      try {
        const object = await from.send(
          new GetObjectCommand({ Bucket: source.bucket, Key: key }),
        );
        await to.send(
          new PutObjectCommand({
            Bucket: r2.bucket,
            Key: key,
            Body: object.Body,
            ContentType: object.ContentType,
            ContentLength: object.ContentLength,
            CacheControl: object.CacheControl,
          }),
        );
        copied += 1;
        bytes += item.Size ?? 0;
        console.log(`copied ${key}`);
      } catch (error) {
        failed += 1;
        console.error(`failed ${key}: ${error.message}`);
      }
    }

    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);

  const mb = (bytes / (1024 * 1024)).toFixed(2);
  console.log(
    `Done. copied=${copied} skipped=${skipped} failed=${failed} size=${mb} MB`,
  );
  if (failed) process.exitCode = 1;
};

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
