const Job = require("../models/Job");
const User = require("../models/User");
const Notification = require("../models/Notification");
const mongoose = require("mongoose");

const createJob = async (req, res) => {
  try {
    const job = await Job.create({
      title: req.body.title,
      location: req.body.location,
      description: req.body.description,
      company: req.body.company,
      role: req.body.role,
      skills: Array.isArray(req.body.skills)
        ? req.body.skills
        : req.body.skills
        ? req.body.skills.split(",").map(s => s.trim())
        : [],
      salary: {
        min: Number(req.body.salaryMin),
        max: Number(req.body.salaryMax)
      },
      experience: req.body.experience,
      createdBy: req.user.id
    });
    res.json(job);
    io.emit("jobCreated", job);
  } catch (err) {
    console.error("CREATE JOB ERROR:", err);
    res.status(500).json({ message: err.message });
  }
};
const getAllJobs = async (req, res) => {
  try {
    const { keyword = "", location = "", page = 1, limit = 10 } = req.query;

    const query = {
      title: { $regex: keyword, $options: "i" },
      location: { $regex: location, $options: "i" }
    };

    const jobs = await Job.find(query)
      .populate("createdBy", "name")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const total = await Job.countDocuments(query);

    res.json({
      jobs,
      totalPages: Math.ceil(total / limit),
      currentPage: Number(page)
    });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getMyJobs = async (req, res) => {
  try {
    const jobs = await Job.find({
      createdBy: req.user.id
    }).sort({ createdAt: -1 });

    res.json(jobs);

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const applyJob = async (req, res) => {
  try {
    const job = await Job.findById(req.params.id);

    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }

    if (!job.applications) {
      job.applications = [];
    }

    const alreadyApplied = job.applications.find(
      a => a.user.toString() === req.user.id
    );

    if (alreadyApplied) {
      return res.status(400).json({ message: "Already applied" });
    }

    job.applications.push({
      user: req.user.id,
      status: "applied",
      appliedAt: new Date()
    });

    await job.save();

    res.json({ message: "Applied successfully" });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const saveJob = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);

    if (!user.savedJobs) user.savedJobs = [];

    if (!user.savedJobs.includes(req.params.id)) {
      user.savedJobs.push(req.params.id);
      await user.save();
    }

    res.json({ message: "Job saved" });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getJobApplicants = async (req, res) => {
  try {
    const job = await Job.findById(req.params.jobId)
      .populate("applications.user", "name email");

    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }

    res.json(job.applications);

  } catch (err) {
    res.status(500).json({ message: "Failed to fetch applicants" });
  }
};


const rankJobApplicants = async (req, res) => {
  try {
    const job = await Job.findById(req.params.id)
      .populate("applications.user", "name headline");

    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }

    const ranked = job.applications.map(app => ({
      ...app.toObject(),
      score: Math.floor(Math.random() * 100) // placeholder AI
    }));

    ranked.sort((a, b) => b.score - a.score);

    res.json(ranked);

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getRecommendedJobs = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);

    const userSkills = (user.skills || []).join(" ").toLowerCase();

    const jobs = await Job.find();

    const scored = jobs.map(job => {
      const text = (job.title + " " + job.description).toLowerCase();

      let score = 0;

      userSkills.split(" ").forEach(skill => {
        if (text.includes(skill)) score += 10;
      });

      return {
        ...job._doc,
        matchScore: score
      };
    });

    scored.sort((a, b) => b.matchScore - a.matchScore);

    res.json(scored.slice(0, 5));

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};


const getMatchedJobs = async (req, res) => {
  try {
    const jobs = await Job.find().limit(10);

    const matched = jobs.map(job => ({
      ...job.toObject(),
      matchScore: Math.floor(Math.random() * 100)
    }));

    res.json(matched);

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};


const notifyJobMatch = async (req, res) => {
  try {
    const { userId } = req.body;

    await Notification.create({
      recipient: userId,
      sender: req.user.id,
      type: "job",
      message: "New job matches your skills"
    });

    res.json({ message: "Notification sent" });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};


const getMyApplications = async (req, res) => {
  try {
    const jobs = await Job.find({
      "applications.user": req.user.id
    }).populate("createdBy", "name");

    const applications = jobs.flatMap(job =>
      job.applications
        .filter(app => app.user.toString() === req.user.id)
        .map(app => ({
          job: {
            title: job.title,
            location: job.location
          },
          status: app.status || "Applied"
        }))
    );

    res.json(applications);

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch applications" });
  }
};


const deleteJob = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid job ID" });
    }

    const job = await Job.findById(id);

    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }

    if (!job.createdBy || job.createdBy.toString() !== req.user.id) {
      return res.status(403).json({ message: "Not authorized" });
    }

    await job.deleteOne();

    res.json({ message: "Job deleted successfully" });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Delete failed" });
  }
};


const updateJob = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid job ID" });
    }

    const job = await Job.findById(id);

    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }

    if (!job.createdBy || job.createdBy.toString() !== req.user.id) {
      return res.status(403).json({ message: "Not authorized" });
    }

    job.title = req.body.title || job.title;
    job.company = req.body.company || job.company;
    job.location = req.body.location || job.location;
    job.description = req.body.description || job.description;
    job.role = req.body.role || job.role;
    job.experience = req.body.experience || job.experience;

    if (req.body.skills) {
      job.skills = Array.isArray(req.body.skills)
        ? req.body.skills
        : req.body.skills.split(",").map(s => s.trim());
    }

    if (req.body.salaryMin || req.body.salaryMax) {
      job.salary = {
        min: Number(req.body.salaryMin) || job.salary.min,
        max: Number(req.body.salaryMax) || job.salary.max
      };
    }

    await job.save();

    res.json(job);
    io.emit("jobUpdated", updated);

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Update failed" });
  }
};

const getRecruiterJobs = async (req, res) => {
  try {
    const jobs = await Job.find({ recruiter: req.user.id })
      .select("title");

    res.json(jobs);

  } catch (err) {
    res.status(500).json({ message: "Failed to fetch jobs" });
  }
};

module.exports = {
  createJob,
  getAllJobs,
  getMyJobs,
  applyJob,
  saveJob,
  getRecommendedJobs,
  getMatchedJobs,
  notifyJobMatch,
  rankJobApplicants,
  getMyApplications,
  deleteJob,
  updateJob,
  getJobApplicants,
  getRecruiterJobs
};