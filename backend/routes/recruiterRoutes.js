const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const { allowRoles } = require("../middleware/roleMiddleware");
const { logoUpload } = require("../middleware/upload");

const {
  getRecruiterDashboard,
  getRecruiterStats,
  getRecruiterProfile,
  updateRecruiterProfile,
  uploadLogo
} = require("../controllers/recruiterController");

/* DEBUG */
router.use((req, res, next) => {
  console.log("➡️ Recruiter:", req.method, req.originalUrl);
  next();
});

/* DASHBOARD */
router.get("/dashboard", protect, allowRoles("recruiter"), getRecruiterDashboard);

/* STATS */
router.get("/stats", protect, allowRoles("recruiter"), getRecruiterStats);

/* PROFILE */
router.get("/profile", protect, allowRoles("recruiter"), getRecruiterProfile);

/* UPDATE PROFILE */
router.put(
  "/profile",
  protect,
  allowRoles("recruiter"),
  (req, res, next) => {
    if (!req.body.companyName) {
      return res.status(400).json({ message: "Company name required" });
    }
    next();
  },
  updateRecruiterProfile
);

/* UPLOAD LOGO (ONLY ONCE) */
router.post(
  "/upload-logo",
  protect,
  allowRoles("recruiter"),
  logoUpload.single("logo"), // ✅ correct middleware
  uploadLogo
);

module.exports = router;