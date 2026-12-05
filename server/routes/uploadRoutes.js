const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { authMiddleware, adminMiddleware } = require("../utils/auth");

const router = express.Router();

// Image uploads for the article editor. Files land in server/uploads and are
// served statically at /uploads (see index.js). NOTE: on ephemeral hosts
// (Railway/Render free tiers) this directory is wiped on redeploy — images
// uploaded there are a localhost/dev convenience until persistent object
// storage (S3/Cloudinary or a mounted volume) is wired up.
const UPLOAD_DIR = path.join(__dirname, "..", "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const EXT_BY_MIME = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
};
const MAX_BYTES = 5 * 1024 * 1024;

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (_req, file, cb) => {
    const ext = EXT_BY_MIME[file.mimetype] || ".jpg";
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (EXT_BY_MIME[file.mimetype]) cb(null, true);
    else cb(new Error("unsupported file type"));
  },
});

// POST /api/upload — multipart form field `image`, admin only.
// -> 201 { ok, url, filename, size, mimetype, supported }
router.post("/", authMiddleware, adminMiddleware, (req, res) => {
  upload.single("image")(req, res, (err) => {
    if (err) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? `file exceeds the ${MAX_BYTES / 1024 / 1024}MB limit`
          : err.message;
      return res
        .status(400)
        .json({ message, supported: Object.keys(EXT_BY_MIME) });
    }
    if (!req.file) {
      return res
        .status(400)
        .json({ message: "no image file provided (form field: image)" });
    }
    return res.status(201).json({
      ok: true,
      url: `/uploads/${req.file.filename}`,
      filename: req.file.filename,
      size: req.file.size,
      mimetype: req.file.mimetype,
      supported: Object.keys(EXT_BY_MIME),
    });
  });
});

module.exports = router;
module.exports.UPLOAD_DIR = UPLOAD_DIR;
module.exports.EXT_BY_MIME = EXT_BY_MIME;
module.exports.MAX_BYTES = MAX_BYTES;
