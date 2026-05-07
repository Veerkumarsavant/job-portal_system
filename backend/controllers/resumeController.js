const Resume = require("../models/Resume");
const Comment = require("../models/Comment");


const createResume = async (req, res) => {
 try {

  const resume = await Resume.create({
   ...req.body,
   user: req.user.id
  });

  res.json(resume);

 } catch (err) {
  res.status(500).json({
   message: "Failed to create resume"
  });
 }
};


const getMyResume = async (req, res) => {
 try {

  const resume = await Resume.findOne({
   user: req.user.id
  });

  res.json(resume);

 } catch (err) {
  res.status(500).json({
   message: "Failed to fetch resume"
  });
 }
};

const updateResume = async (req, res) => {
 try {

  const resume = await Resume.findOneAndUpdate(
   { user: req.user.id },
   req.body,
   { new: true }
  );

  res.json(resume);

 } catch (err) {
  res.status(500).json({
   message: "Update failed"
  });
 }
};

const deleteResume = async (req, res) => {
 try {

  await Resume.deleteOne({
   user: req.user.id
  });

  res.json({
   message: "Resume deleted"
  });

 } catch (err) {
  res.status(500).json({
   message: "Delete failed"
  });
 }
};


const uploadResume = async (req, res) => {
 try {

  if (!req.file) {
   return res.status(400).json({
    message: "No resume uploaded"
   });
  }

  const filePath = `/uploads/resumes/${req.file.filename}`;

  res.json({
   message: "Resume uploaded successfully",
   file: req.file.filename,
   path: filePath
  });

 } catch (err) {
  res.status(500).json({
   message: "Upload failed"
  });
 }
};


const getPublicResume = async (req, res) => {
 try {

  const resume = await Resume.findById(req.params.id);

  if (!resume) {
   return res.status(404).json({
    message: "Resume not found"
   });
  }

  res.json(resume);

 } catch (err) {
  res.status(500).json({
   message: "Failed to load resume"
  });
 }
};


const getComments = async (req, res) => {
 try {

  const comments = await Comment.find({
   resume: req.params.id
  }).sort({ createdAt: -1 });

  res.json(comments);

 } catch (err) {
  res.status(500).json({
   message: "Failed to load comments"
  });
 }
};

const addComment = async (req, res) => {
 try {

  const { name, text } = req.body;

  if (!text) {
   return res.status(400).json({
    message: "Comment text required"
   });
  }

  const comment = await Comment.create({
   resume: req.params.id,
   name,
   text
  });

  res.status(201).json(comment);

 } catch (err) {
  res.status(500).json({
   message: "Failed to add comment"
  });
 }
};

module.exports = {
 createResume,
 getMyResume,
 updateResume,
 deleteResume,
 uploadResume,
 getPublicResume,
 getComments,
 addComment
};