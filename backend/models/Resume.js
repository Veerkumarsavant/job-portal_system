const mongoose = require("mongoose");

resumeSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  name: String,
  title: String,
  summary: String,
  skills: String,
  profileImage: String,
  versions: Array
}, { timestamps: true });

module.exports = mongoose.model("Resume", resumeSchema);