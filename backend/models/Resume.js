const mongoose = require("mongoose");

const resumeSchema = new mongoose.Schema(
{
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },

  name: {
    type: String,
    required: true,
    trim: true
  },

  title: {
    type: String,
    trim: true,
    default: ""
  },

  summary: {
    type: String,
    default: ""
  },

  aiSummary: {
    type: String,
    default: ""
  },

  skills: {
    type: [String],
    default: []
  },

  experience: {
    type: String,
    default: ""
  },

  education: {
    type: String,
    default: ""
  },

  profileImage: {
    type: String,
    default: ""
  },

  resumeFile: {
  path: {
    type: String,
    default: ""
  },
  originalName: {
    type: String,
    default: ""
  },
  uploadedAt: {
    type: Date
  }
},

  versions: {
    type: [
      {
        summary: {
          type: String,
          default: ""
        },

        aiSummary: {
          type: String,
          default: ""
        },

        createdAt: {
          type: Date,
          default: Date.now
        }
      }
    ],
    default: []
  },

  atsScore: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },

  aiSuggestions: {
    type: [String],
    default: []
  },

  isPublic: {
    type: Boolean,
    default: true
  }
},
{
  timestamps: true
});

module.exports = mongoose.model("Resume", resumeSchema);