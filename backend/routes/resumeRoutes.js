const express = require("express");
const router = express.Router();

const { resumeUpload } = require("../middleware/upload");
const { protect } = require("../middleware/authMiddleware");

const {
  createResume,
  getMyResume,
  updateResume,
  deleteResume,
  uploadResume,
  getPublicResume,
  getComments,
  addComment
} = require("../controllers/resumeController");

/* ================= UPLOAD RESUME FILE ================= */

router.post(
  "/",
  protect,
  resumeUpload.single("resume"), // ✅ FIXED
  uploadResume
);

/* ================= RESUME CRUD ================= */

router.post("/create", protect, createResume);   // optional rename
router.get("/me", protect, getMyResume);
router.put("/", protect, updateResume);
router.delete("/", protect, deleteResume);

/* ================= PUBLIC ================= */

router.get("/public/:id", getPublicResume);
router.get("/:id/comments", getComments);
router.post("/:id/comments", addComment);

module.exports = router;