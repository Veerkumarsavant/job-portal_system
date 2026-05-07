const mongoose = require("mongoose");

const jobSchema = new mongoose.Schema({

  title: {
    type: String,
    required: true
  },

  company: {
    type: String,
    required: true
  },

  location: {
    type: String,
    required: true
  },

  type: {
    type: String,
    enum: ["remote", "fulltime", "parttime", "internship"],
    default: "fulltime"
  },

  description: {
    type: String,
    required: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  role: String,
  skills: [String],
  salary: {
    min: Number,
    max: Number
  },

  experience: String,

  status: {
    type: String,
    enum: ["active", "closed"],
    default: "active"
  },

  applications: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application"
    }
  ]

}, {
  timestamps: true
});

module.exports = mongoose.model("Job", jobSchema);