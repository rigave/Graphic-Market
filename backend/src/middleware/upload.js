import multer from "multer";
import os from "os";
import path from "path";
import crypto from "crypto";

const MB = 1024 * 1024;
const PREVIEW_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"];

const storage = multer.diskStorage({
  destination: os.tmpdir(),
  filename: (req, file, cb) =>
    cb(
      null,
      `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`,
    ),
});

const badRequest = (message) =>
  Object.assign(new Error(message), { status: 400 });

const fileFilter = (req, file, cb) => {
  // Temporary debug log: shows exactly what the browser sent
  console.log(
    "[upload]",
    file.fieldname,
    file.originalname,
    "mimetype:",
    file.mimetype,
  );

  const ext = path.extname(file.originalname).toLowerCase();

  if (file.fieldname === "designFile") {
    // Windows and browsers send inconsistent MIME types for .zip, so check the extension
    if (ext !== ".zip") {
      return cb(badRequest("Design file must be a .zip file"));
    }
    return cb(null, true);
  }

  if (file.fieldname === "previewFile") {
    if (!PREVIEW_MIME_TYPES.includes(file.mimetype)) {
      return cb(badRequest("Preview image must be PNG, JPEG, or WebP"));
    }
    return cb(null, true);
  }

  cb(badRequest(`Unexpected field: ${file.fieldname}`));
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 500 * MB, files: 2 },
});

export const uploadProductFiles = upload.fields([
  { name: "designFile", maxCount: 1 },
  { name: "previewFile", maxCount: 1 },
]);
