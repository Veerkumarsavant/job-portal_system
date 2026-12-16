const express = require("express");
const router = express.Router();
const passport = require("passport");
const jwt = require("jsonwebtoken");
const authController = require("../controllers/authController");
const { loginLimiter } = require("../middleware/rateLimiter");
const { protect } = require("../middleware/authMiddleware");
const { allowRoles } = require("../middleware/roleMiddleware");
const User = require("../models/User");
const crypto = require("crypto");
const {issueTokens,refreshCookieOptions} = require("../utils/issueTokens");

router.get("/admin/dashboard",protect,allowRoles("admin"),
  (req, res) => {
    res.json({ message: "Admin dashboard" });
  }
);
router.get("/recruiter",protect,allowRoles("recruiter"),
  (req, res) => {
    res.json({ message: "Recruiter dashboard" });
  }
);

router.get("/google", (req, res, next) => {
    if (!passport.googleOAuthEnabled) {
        return res.status(503).json({ message: "Google sign-in is not configured." });
    }
    return passport.authenticate("google", { scope: ["profile", "email"] })(req, res, next);
});

router.get("/google/callback",
    (req, res, next) => {
        if (!passport.googleOAuthEnabled) {
            return res.status(503).json({ message: "Google sign-in is not configured." });
        }
        return next();
    },
    passport.authenticate("google", {
        session: false,
        failureRedirect: "/auth/login.html"
    }),
    async (req, res) => {
        try {
            if (!req.user) {
                return res.redirect("/auth/login.html");
            }

            const accessToken = await issueTokens(
                req.user,
                res
            );

            return res.redirect(
                `/auth/success.html?login=success`
            );

        } catch (error) {
            console.error("Google OAuth error:", error);

            return res.redirect("/auth/login.html");
        }
    }
);

router.post("/refresh", async (req, res) => {
    try {
        const token = req.cookies?.refreshToken;

        if (!token) {
            return res.status(401).json({
                message: "Refresh token missing"
            });
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET
        );

        if (decoded.type !== "refresh" || !decoded.id) {
            return res.status(401).json({
                message: "Invalid refresh token"
            });
        }

        const user = await User.findById(decoded.id);

        if (!user || !user.isVerified || !user.refreshToken) {
            return res.status(401).json({
                message: "Refresh token revoked"
            });
        }

        // Hash incoming refresh token
        const incomingHash = crypto
            .createHash("sha256")
            .update(token)
            .digest("hex");

        // Timing-safe comparison
        const storedHash = Buffer.from(user.refreshToken, "hex");
        const receivedHash = Buffer.from(incomingHash, "hex");

        if (
            storedHash.length !== receivedHash.length ||
            !crypto.timingSafeEqual(storedHash, receivedHash)
        ) {
            return res.status(401).json({
                message: "Refresh token mismatch"
            });
        }

        // Generate new access and refresh tokens
        const accessToken = await issueTokens(user, res);

        return res.status(200).json({
            message: "Token refreshed successfully",
            accessToken
        });

    } catch (err) {
        console.error("Refresh error:", err.message);

        return res.status(401).json({
            message: "Invalid or expired refresh token"
        });
    }
});

router.get("/me", protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id)
            .select(
                "name email avatar cover headline role company skills experience education projects certificates followers following connections isVerified createdAt"
            )
            .lean();

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        return res.status(200).json(user);

    } catch (error) {
        console.error("Get profile error:", error);

        return res.status(500).json({
            message: "Server error"
        });
    }
});

router.post("/register", authController.register);
router.post("/login",loginLimiter,authController.login);
router.post("/verify-otp", authController.verifyEmailOTP);
router.post("/forgot-password", authController.forgotPassword);
router.post("/reset-password", authController.resetPassword);
router.post("/resend-otp", authController.resendOTP);
router.post("/2fa/verify-login", authController.verify2FALogin);
router.post("/logout", async (req, res) => {
    try {
        const token = req.cookies?.refreshToken;

        if (token) {
            try {
                const decoded = jwt.verify(
                    token,
                    process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET
                );

                await User.findByIdAndUpdate(decoded.id, {
                    $unset: {
                        refreshToken: 1
                    }
                });

            } catch (err) {
                // Invalid tokens cannot be used to authenticate.
            }
        }

       res.clearCookie(
    "refreshToken",
    refreshCookieOptions
);

        return res.json({
            message: "Logged out successfully"
        });

    } catch (err) {
        console.error("Logout error:", err.message);

        return res.status(500).json({
            message: "Logout failed"
        });
    }
});
module.exports = router;
