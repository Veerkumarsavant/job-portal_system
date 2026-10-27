require("dotenv").config();
const http = require("http");
const mongoose = require("mongoose");
const express = require("express");
const morgan = require("morgan");
<<<<<<< HEAD
const cors = require("cors");
=======
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
const path = require("path");
const helmet = require("helmet");
const compression = require("compression");
const { Server } = require("socket.io");
const notificationSocket = require("./sockets/notificationSocket");
require("./config/passport");
const rateLimiter = require("./middleware/rateLimiter");
const errorHandler = require("./utils/errorHandler");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const postRoutes = require("./routes/postRoutes");
const jobRoutes = require("./routes/jobRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const adminRoutes = require("./routes/adminRoutes");
const connectionRoutes = require("./routes/connectionRoutes");
const searchRoutes = require("./routes/searchRoutes");
const resumeRoutes = require("./routes/resumeRoutes");
const applicationRoutes = require("./routes/applicationRoutes");
const recruiterRoutes = require("./routes/recruiterRoutes");
const messageRoutes = require("./routes/messageRoutes");
const interviewRoutes = require("./routes/interviewRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const app = express();

<<<<<<< HEAD
// Configure CORS before API routes
app.use(cors({
  origin: [
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    "http://localhost:5000",
    "http://127.0.0.1:5000"
  ],
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true
}));

app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});


=======
app.use((req, res, next) => {

  res.setHeader(
    "Cache-Control",
    "no-store"
  );

  next();
});

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));
app.use(morgan("dev"));
app.use("/api/auth/login", rateLimiter.loginLimiter);
app.use("/api/auth/register", rateLimiter.loginLimiter);
app.use(express.static(path.join(__dirname, "../frontend")));
app.use("/uploads",express.static(path.join(__dirname, "uploads")));
app.use("/resumes",express.static(path.join(__dirname, "uploads/resumes")));
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/connections", connectionRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/resume", resumeRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/recruiter", recruiterRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/interviews", interviewRoutes);
app.use("/api/analytics", analyticsRoutes);
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "ProConnect API" });
});
app.use(errorHandler);
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

notificationSocket(io);
app.set("io", io);

const PORT = process.env.PORT || 5000;
mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log(`MongoDB Connected: ${mongoose.connection.host}`);

    server.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
    });
  })
  .catch(err => {
    console.error("MongoDB connection error:", err);
    process.exit(1);
  });