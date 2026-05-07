const express = require("express");
const router = express.Router();

/* ================= MIDDLEWARE ================= */
const { protect } = require("../middleware/authMiddleware");
const { postUpload } = require("../middleware/upload");

/* ================= CONTROLLERS ================= */
const {
  createPost,
  getFeed,
  likePost,
  addComment,
  deletePost,
  updatePost,
  getMyPosts,
  getUserPosts,
  getTrendingPosts,
  getPersonalizedFeed
} = require("../controllers/postController");

/* ================= CREATE POST ================= */
router.post(
  "/",
  protect,
  postUpload.single("image"),
  createPost
);

/* ================= FEED ================= */
router.get("/feed", protect, getFeed);
router.get("/personalized", protect, getPersonalizedFeed);
router.get("/trending", protect, getTrendingPosts);

/* ================= USER POSTS ================= */
router.get("/me", protect, getMyPosts);
router.get("/user/:id", protect, getUserPosts);

/* ================= INTERACTIONS ================= */
router.post("/:id/like", protect, likePost);
router.post("/:id/comment", protect, addComment);

/* ================= UPDATE / DELETE ================= */
router.put("/:id", protect, updatePost);
router.delete("/:id", protect, deletePost);

module.exports = router;