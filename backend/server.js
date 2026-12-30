const path = require("path");
const fs = require("fs");
// Load environment variables
const envPath = path.join(__dirname, ".env");
require("dotenv").config({ path: envPath });
const cookieParser = require("cookie-parser");
const http = require("http");
const mongoose = require("mongoose");
const express = require("express");
const morgan = require("morgan");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const { Server } = require("socket.io");
const notificationSocket = require("./sockets/notificationSocket");
const { protect, authorize } = require("./middleware/authMiddleware");
require("./config/passport");
const errorHandler = require("./utils/errorHandler");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const postRoutes = require("./routes/postRoutes");
const jobRoutes = require("./routes/jobRoutes");
const feedRoutes = require("./routes/feedRoutes");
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
app.set("trust proxy", 1);

const allowedOrigins = [
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    "http://localhost:5000",
    "http://127.0.0.1:5000",
    "https://job-portal-system-y666.onrender.com"
];

const configuredFrontendUrl = process.env.FRONTEND_URL || process.env.CLIENT_URL;
if (configuredFrontendUrl) {
    const frontendOrigin = configuredFrontendUrl
        .trim()
        .replace(/\/$/, "");

    if (!allowedOrigins.includes(frontendOrigin)) {
        allowedOrigins.push(frontendOrigin);
    }
}

// Cookie parser
app.use(cookieParser());

// Security
app.use(helmet({
    contentSecurityPolicy: false
}));

// Compression
app.use(compression());

// Request parsers
app.use(express.json({
    limit: "10mb"
}));

app.use(express.urlencoded({
    extended: true,
    limit: "10mb"
}));

// CORS
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error("Origin not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true
}));

// Disable API caching
app.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
});

// Logging
app.use(morgan("dev"));

// Upload directory
const uploadDir = path.resolve(__dirname, "uploads");

const uploadFolders = [
    "avatars",
    "posts",
    "covers",
    "resumes",
    "voices",
    "logos"
];

uploadFolders.forEach(folder => {
    const folderPath = path.join(uploadDir, folder);

    fs.mkdirSync(folderPath, {
        recursive: true
    });
});

// Static upload serving
app.use("/uploads", express.static(uploadDir, {
    fallthrough: true,
    index: false,
    maxAge: "1d"
}));

// Persistent uploads can disappear on ephemeral hosts. Never return a broken
// upload URL; serve the matching local default instead.
app.use("/uploads", (req, res, next) => {
    const requestPath = req.path.replace(/^\/+/, "");
    const folder = requestPath.split("/")[0];

    // Backward compatibility: older message records used /uploads/<filename>.
    if (!requestPath.includes("/")) {
        const legacyPostPath = path.join(uploadDir, "posts", requestPath);
        if (fs.existsSync(legacyPostPath)) {
            res.setHeader("Cache-Control", "1d");
            return res.sendFile(legacyPostPath);
        }
    }

    const fallbackByFolder = {
        avatars: "../frontend/images/default-avatar.png",
        covers: "../frontend/images/default-cover.jpg",
        posts: "../frontend/images/default-cover.jpg",
        logos: "../frontend/images/default-cover.jpg",
        resumes: null,
        voices: null
    };

    const relativeFallback = fallbackByFolder[folder];
    if (!relativeFallback) {
        return next();
    }

    const fallbackPath = path.resolve(__dirname, relativeFallback);
    if (!fs.existsSync(fallbackPath)) {
        return next();
    }

    res.setHeader("Cache-Control", "no-cache");
    return res.sendFile(fallbackPath);
});

// Resume files
app.use("/resumes", express.static(
    path.join(uploadDir, "resumes")
));

// Frontend static files
app.use(express.static(
    path.join(__dirname, "../frontend")
));


// API routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api", feedRoutes);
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

// Health check
app.get("/api/health", (req, res) => {
    res.status(200).json({
        status: "ok",
        service: "ProConnect API"
    });
});

app.get("/api/debug/uploads", protect, authorize("admin"), (req, res) => {

    const uploadDir = path.join(__dirname, "uploads");

    const folders = [
        "avatars",
        "posts",
        "covers",
        "resumes",
        "voices",
        "logos"
    ];

    const result = {};

    folders.forEach(folder => {

        const folderPath = path.join(uploadDir, folder);

        result[folder] = {
            exists: fs.existsSync(folderPath),

            files: fs.existsSync(folderPath)
                ? fs.readdirSync(folderPath).length
                : 0
        };

    });

    res.json(result);
});

// Error handler
app.use(errorHandler);

// HTTP server
const server = http.createServer(app);

// Socket.IO
const io = new Server(server, {
    cors: {
        origin: allowedOrigins,
        methods: ["GET", "POST"],
        credentials: true
    },
    transports: ["websocket", "polling"],
    pingTimeout: 60000,
    pingInterval: 25000
});

notificationSocket(io);

app.set("io", io);

// Server configuration
const PORT = process.env.PORT || 5000;

const MONGO_URI = process.env.MONGO_URI
    ? process.env.MONGO_URI.trim()
    : "";

// Validate MongoDB URI
if (!MONGO_URI) {
    console.error("Missing MONGO_URI environment variable.");
    process.exit(1);
}

// Connect MongoDB before starting server
mongoose.connect(MONGO_URI, {
    serverSelectionTimeoutMS: 10000
})
.then(() => {
    console.log(
        `MongoDB Connected: ${mongoose.connection.host}`
    );

    server.listen(PORT, () => {
        console.log(
            `🚀 ProConnect Server running on port ${PORT}`
        );
    });
})
.catch((err) => {
    console.error(
        "MongoDB connection error:",
        err.message
    );

    process.exit(1);
});
