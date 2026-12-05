import multer from "multer";

// Images are kept in memory only and are NEVER written to disk or to the database.
// This is a privacy app, so we do not keep users' photos.
const MAX_SIZE_MB = 10;

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(Object.assign(new Error("Only image files are allowed"), { status: 400 }));
  },
});
