const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const { allowRoles } = require("../middleware/roleMiddleware");
const {
  createJob,
  getAllJobs,
  applyJob,
  getMyJobs,
  saveJob,
  getRecommendedJobs,
  notifyJobMatch,
  rankJobApplicants,
  getMatchedJobs,
  getMyApplications,
  deleteJob,
  updateJob,
  getJobApplicants,
  getRecruiterJobs,
  updateApplicationStatus
} = require("../controllers/jobController");

const { recommendJobs } = require("../controllers/recommendationController");

console.log("✅ Job routes loaded");
router.get("/my-applications", protect, getMyApplications);
router.get("/", getAllJobs);
router.post("/", protect, allowRoles("recruiter"), createJob);
router.get("/my", protect, allowRoles("recruiter"), getMyJobs);
router.post("/apply/:id", protect, applyJob);
router.post("/save/:id", protect, saveJob);
router.get("/matched", protect, getMatchedJobs);
router.get("/recommended", protect, getRecommendedJobs);
router.get("/recommendations", protect, recommendJobs);
router.get("/rank-applicants/:id", protect, allowRoles("recruiter"), rankJobApplicants);
router.post("/notify-match/:id", protect, allowRoles("recruiter"), notifyJobMatch);
router.put("/:id", protect, allowRoles("recruiter"), updateJob);
router.delete("/:id", protect, allowRoles("recruiter"), deleteJob);
router.get("/applicants/:jobId", protect, allowRoles("recruiter"), getJobApplicants);
router.put("/:jobId/applicants/:userId/status", protect, allowRoles("recruiter"), updateApplicationStatus);
router.get("/recruiter", protect, allowRoles("recruiter"), getRecruiterJobs);

module.exports = router;