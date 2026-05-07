const Application = require("../models/Application");

const getRecruiterAnalytics = async (req, res) => {
  try {
    const { range = 30, job = "all" } = req.query;

    const query = {};
    if (job !== "all") {
      query.job = job;
    }

    const applications = await Application.find(query);

    const totalApplicants = applications.length;

    const scheduled = applications.filter(a => a.status === "Scheduled").length;
    const completed = applications.filter(a => a.status === "Completed").length;
    const rejected = applications.filter(a => a.status === "Rejected").length;

    const conversion = totalApplicants
      ? Math.round((completed / totalApplicants) * 100)
      : 0;

    res.json({
      totalApplicants,
      scheduled,
      completed,
      conversion,

      growth: {
        labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
        values: [5, 10, 15, totalApplicants]
      },

      status: {
        Scheduled: scheduled,
        Completed: completed,
        Rejected: rejected
      },

      aiUsage: {
        labels: ["Used AI", "Not Used"],
        values: [8, 12]
      },

      funnel: [totalApplicants, scheduled, completed, 3]
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Analytics failed" });
  }
};

module.exports = {
  getRecruiterAnalytics
};