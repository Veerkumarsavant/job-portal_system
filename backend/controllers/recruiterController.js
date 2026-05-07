const Job = require("../models/Job");
const Application = require("../models/Application");
const User = require("../models/User");

const getRecruiterDashboard = async (req, res) => {
  res.json({ message: "Recruiter dashboard working" });
};

const getRecruiterStats = async (req, res) => {
  try {
    const recruiterId = req.user.id;

    const jobs = await Job.countDocuments({ createdBy: recruiterId });

    const jobIds = await Job.find({ createdBy: recruiterId }).distinct("_id");

    const applicants = await Application.countDocuments({
      job: { $in: jobIds }
    });

    const interviews = await Application.countDocuments({
      job: { $in: jobIds },
      status: "shortlisted"
    });

    res.json({ jobs, applicants, interviews });

  } catch (err) {
    console.error("Stats error:", err);
    res.status(500).json({ message: "Failed to fetch stats" });
  }
};

const getRecruiterProfile = async (req, res) => {
  try {
    const recruiter = await User
      .findById(req.user.id)
      .select("-password");

    if (!recruiter) {
      return res.status(404).json({ message: "Recruiter not found" });
    }

    res.json(recruiter);

  } catch (error) {
    console.error("Profile error:", error);
    res.status(500).json({ message: "Server error" });
  }
};
const updateRecruiterProfile = async (req, res) => {
  try {
    const { companyName, industry, location, website, about } = req.body;
    if (!companyName && !industry && !location && !website && !about) {
      return res.status(400).json({ message: "No data provided" });
    }
    const updateData = {};
    if (companyName !== undefined) updateData.companyName = companyName;
    if (industry !== undefined) updateData.industry = industry;
    if (location !== undefined) updateData.location = location;
    if (website !== undefined) updateData.website = website;
    if (about !== undefined) updateData.about = about;

    const recruiter = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updateData },
      { new: true, runValidators: true }
    ).select("-password");

    res.json(recruiter);

  } catch (err) {
    console.error("Update error:", err);
    res.status(500).json({ message: "Failed to update profile" });
  }
};

const uploadLogo = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    const filePath = "/uploads/logos/" + req.file.filename;

    await User.findByIdAndUpdate(req.user.id, {
      logo: filePath
    });

    res.json({ logo: filePath });

  } catch (err) {
    console.error("Upload error:", err);
    res.status(500).json({ message: "Upload failed" });
  }
};

module.exports = {
  getRecruiterDashboard,
  getRecruiterStats,
  getRecruiterProfile,
  updateRecruiterProfile,
  uploadLogo
};