export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export const notFound = (req, res, next) => {
  res
    .status(404)
    .json({ success: false, message: `Route not found: ${req.originalUrl}` });
};

export const errorHandler = (err, req, res, next) => {
  console.error(err);

  // Multer upload errors
  const multerMessages = {
    LIMIT_FILE_SIZE: "File too large",
    LIMIT_FILE_COUNT: "Too many files",
    LIMIT_UNEXPECTED_FILE: "Unexpected file field",
  };
  if (err.code && multerMessages[err.code]) {
    return res
      .status(400)
      .json({ success: false, message: multerMessages[err.code] });
  }

  // Prisma: unique constraint violation
  if (err.code === "P2002") {
    return res.status(409).json({
      success: false,
      message: `Duplicate value for: ${err.meta?.target}`,
    });
  }
  // Prisma: record not found
  if (err.code === "P2025") {
    return res
      .status(404)
      .json({ success: false, message: "Record not found" });
  }

  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal Server Error",
  });
};
