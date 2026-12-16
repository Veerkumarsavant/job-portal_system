const jwt = require("jsonwebtoken");
const User = require("../models/User");

const getAccessToken = (req) => {
    const authHeader = req.headers.authorization;

    if (authHeader?.startsWith("Bearer ")) {
        return authHeader.slice(7).trim();
    }

    return req.cookies?.accessToken || null;
};

const protect = async (req, res, next) => {
    try {
        const token = getAccessToken(req);

        if (!token) {
            return res.status(401).json({
                message: "Access token missing."
            });
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET
        );

        if (
            decoded.type !== "access" ||
            !decoded.id
        ) {
            return res.status(401).json({
                message: "Invalid access token."
            });
        }

        const user = await User.findById(decoded.id)
            .select("-password -refreshToken -twoFASecret -emailOTP -otpExpires");

        if (!user || !user.isVerified) {
            return res.status(401).json({
                message: "User not found or email not verified."
            });
        }

        if (user.status === "suspended") {
            return res.status(403).json({
                message: "Account suspended."
            });
        }

        req.user = user;

        return next();

    } catch (error) {
        if (
            error.name === "TokenExpiredError" ||
            error.name === "JsonWebTokenError"
        ) {
            return res.status(401).json({
                message: "Invalid or expired access token."
            });
        }

        console.error("Authentication error:", error);

        return res.status(500).json({
            message: "Authentication failed."
        });
    }
};

// Role authorization
const authorize = (...roles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                message: "Not authenticated."
            });
        }

        if (!roles.includes(req.user.role)) {
            return res.status(403).json({
                message: "Access denied."
            });
        }

        return next();
    };
};

// Optional authentication
const optionalAuth = async (req, res, next) => {
    try {
        const token = getAccessToken(req);

        if (!token) {
            return next();
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET
        );

        if (
            decoded.type !== "access" ||
            !decoded.id
        ) {
            return next();
        }

        const user = await User.findById(decoded.id)
            .select("-password -refreshToken -twoFASecret -emailOTP -otpExpires");

        if (user?.isVerified && user.status !== "suspended") {
            req.user = user;
        }

        return next();

    } catch (error) {
        // Public routes remain accessible if optional authentication fails.
        return next();
    }
};

module.exports = {
    protect,
    authorize,
    optionalAuth
};