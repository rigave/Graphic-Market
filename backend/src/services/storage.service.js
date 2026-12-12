import fs from "fs";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { r2 } from "../config/r2.js";

const s3 = new S3Client({
  endpoint: r2.endpoint,
  region: r2.region,
  forcePathStyle: true, // R2 addresses objects as /<bucket>/<key>
  credentials: {
    accessKeyId: r2.accessKeyId,
    secretAccessKey: r2.secretAccessKey,
  },
  // R2 signs presigned URLs only when a checksum is genuinely required. The
  // SDK default (always) adds x-amz-checksum-* parameters that browsers cannot
  // replay on a direct PUT.
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

// Public bucket URL (custom domain or r2.dev). Returns null when the bucket is
// private, in which case callers fall back to a short-lived signed URL.
const publicUrl = (key) => {
  if (!r2.publicBaseUrl) return null;
  const encoded = key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${r2.publicBaseUrl}/${encoded}`;
};

// Browser uploads directly to R2 with this URL (PUT)
export const getUploadUrl = (key, contentType, expiresIn = 300) =>
  getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: r2.bucket,
      Key: key,
      ContentType: contentType,
    }),
    { expiresIn },
  );

// Download link that forces a file save with the original name
export const getDownloadUrl = (key, fileName, expiresIn = 300) =>
  getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: r2.bucket,
      Key: key,
      ResponseContentDisposition: `attachment; filename="${fileName.replace(/"/g, "")}"`,
    }),
    { expiresIn },
  );

// Inline URL for previews (images shown in the UI). Uses the public bucket URL
// when one is configured, otherwise a signed URL that expires.
export const getViewUrl = async (key, expiresIn = 3600) => {
  if (!key) return null;

  const url = publicUrl(key);
  if (url) return url;

  return getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: r2.bucket, Key: key }),
    { expiresIn },
  );
};

export const deleteObject = (key) =>
  s3.send(new DeleteObjectCommand({ Bucket: r2.bucket, Key: key }));

// Uploads an in-memory buffer (avatars, small files) to object storage
export const uploadObject = (key, body, contentType) =>
  s3.send(
    new PutObjectCommand({
      Bucket: r2.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );

// Streams a local temp file to R2 (used by the multipart upload route).
// Large files go through R2's multipart API so a dropped socket costs one part
// instead of the whole upload. Every request is retried: home/office links
// often reset long uploads, especially on slow upstream connections.
const PART_SIZE = 5 * 1024 * 1024;
const MAX_ATTEMPTS = 5;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const withRetry = async (label, fn) => {
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt === MAX_ATTEMPTS) break;
      const delay = Math.min(1000 * 2 ** (attempt - 1), 15000);
      console.warn(
        `[storage] ${label} failed (${error.code ?? error.name}); retry ${attempt}/${MAX_ATTEMPTS - 1} in ${delay} ms`,
      );
      await sleep(delay);
    }
  }
  throw lastError;
};

const putFile = (key, filePath, contentType, size) =>
  withRetry(`put ${key}`, () =>
    s3.send(
      new PutObjectCommand({
        Bucket: r2.bucket,
        Key: key,
        Body: fs.createReadStream(filePath),
        ContentType: contentType,
        ContentLength: size,
      }),
    ),
  );

export const uploadFile = async (key, filePath, contentType, contentLength) => {
  const size = contentLength ?? fs.statSync(filePath).size;

  if (size <= PART_SIZE) {
    return putFile(key, filePath, contentType, size);
  }

  const { UploadId } = await withRetry(`create multipart ${key}`, () =>
    s3.send(
      new CreateMultipartUploadCommand({
        Bucket: r2.bucket,
        Key: key,
        ContentType: contentType,
      }),
    ),
  );

  try {
    const parts = [];
    let partNumber = 1;

    for (let start = 0; start < size; start += PART_SIZE, partNumber += 1) {
      const end = Math.min(start + PART_SIZE, size) - 1;
      const partSize = end - start + 1;

      const { ETag } = await withRetry(
        `part ${partNumber}/${Math.ceil(size / PART_SIZE)} of ${key}`,
        () =>
          s3.send(
            new UploadPartCommand({
              Bucket: r2.bucket,
              Key: key,
              UploadId,
              PartNumber: partNumber,
              Body: fs.createReadStream(filePath, { start, end }),
              ContentLength: partSize,
            }),
          ),
      );
      parts.push({ ETag, PartNumber: partNumber });
    }

    return await withRetry(`complete ${key}`, () =>
      s3.send(
        new CompleteMultipartUploadCommand({
          Bucket: r2.bucket,
          Key: key,
          UploadId,
          MultipartUpload: { Parts: parts },
        }),
      ),
    );
  } catch (error) {
    await s3
      .send(
        new AbortMultipartUploadCommand({
          Bucket: r2.bucket,
          Key: key,
          UploadId,
        }),
      )
      .catch(() => {});
    throw error;
  }
};
