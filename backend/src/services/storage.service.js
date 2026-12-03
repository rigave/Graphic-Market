import fs from "fs";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { zata } from "../config/zata.js";

const s3 = new S3Client({
  endpoint: zata.endpoint,
  region: zata.region,
  forcePathStyle: true, // required for most S3-compatible providers
  credentials: {
    accessKeyId: zata.accessKeyId,
    secretAccessKey: zata.secretAccessKey,
  },
});

// Browser uploads directly to Zata with this URL (PUT)
export const getUploadUrl = (key, contentType, expiresIn = 300) =>
  getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: zata.bucket,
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
      Bucket: zata.bucket,
      Key: key,
      ResponseContentDisposition: `attachment; filename="${fileName.replace(/"/g, "")}"`,
    }),
    { expiresIn },
  );

// Inline URL for previews (images shown in the UI)
export const getViewUrl = (key, expiresIn = 3600) =>
  getSignedUrl(s3, new GetObjectCommand({ Bucket: zata.bucket, Key: key }), {
    expiresIn,
  });

export const deleteObject = (key) =>
  s3.send(new DeleteObjectCommand({ Bucket: zata.bucket, Key: key }));

// Uploads an in-memory buffer (avatars, small files) to object storage
export const uploadObject = (key, body, contentType) =>
  s3.send(
    new PutObjectCommand({
      Bucket: zata.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );

// Streams a local temp file to Zata (used by the multipart upload route)
export const uploadFile = (key, filePath, contentType, contentLength) =>
  s3.send(
    new PutObjectCommand({
      Bucket: zata.bucket,
      Key: key,
      Body: fs.createReadStream(filePath),
      ContentType: contentType,
      ContentLength: contentLength,
    }),
  );
