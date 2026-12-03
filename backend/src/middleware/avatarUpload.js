import multer from "multer";

export const AVATAR_EXTENSIONS = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

// Keep the file in memory and upload it to object storage in the controller.
// Render's filesystem is ephemeral, so local avatar files would disappear on
// every deploy or restart.
export const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!AVATAR_EXTENSIONS[file.mimetype]) {
      return cb(
        Object.assign(new Error("Only JPG, PNG or WEBP images are allowed"), {
          status: 400,
        }),
      );
    }
    cb(null, true);
  },
}).single("avatar");
