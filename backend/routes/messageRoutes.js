const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const { postUpload, voiceUpload } = require("../middleware/upload");

const {
  getMessages,
  sendMessage,
  sendImage,
  sendVoice,
  deleteMessage,
  markSeen
} = require("../controllers/messageController");

/* ================= CHAT ================= */

// get chat messages with a user
router.get("/:userId", protect, getMessages);

// send text message
router.post("/:userId", protect, sendMessage);

/* ================= MEDIA ================= */

// send image
router.post(
  "/:userId/image",
  protect,
  postUpload.single("image"),
  sendImage
);

// send voice
router.post(
  "/:userId/voice",
  protect,
  voiceUpload.single("voice"),
  sendVoice
);

/* ================= ACTIONS ================= */

// delete message
router.delete("/:id", protect, deleteMessage);

// mark messages as seen
router.put("/seen/:userId", protect, markSeen);

module.exports = router;