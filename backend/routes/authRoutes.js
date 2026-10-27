const express = require("express");
const router = express.Router();
const passport = require("passport");
const jwt = require("jsonwebtoken");
const authController = require("../controllers/authController");
const { loginLimiter } = require("../middleware/rateLimiter") || {};
const { protect } = require("../middleware/authMiddleware");
const { allowRoles } = require("../middleware/roleMiddleware");
const User = require("../models/User");
const { generateAccessToken, generateRefreshToken } = require("../utils/generateToken");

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

router.get("/google",passport.authenticate("google", {scope: ["profile", "email"]}));

router.get("/google/callback",
  passport.authenticate("google", {
    session: false,
    failureRedirect: "/auth/login.html"
  }),
  (req, res) => {
    if (!req.user) {
      return res.redirect("/auth/login.html");
    }
    const token = jwt.sign(
      { id: req.user._id },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );
    res.redirect(`/auth/success.html?token=${token}`);
  }
);

router.post("/refresh", async (req, res) => {
  try {
    const token = req.cookies.refreshToken;
    if (!token) {
      return res.status(401).json({ message: "No refresh token" });
    }
    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    const user = await User.findById(decoded.id);
    const newAccessToken = jwt.sign(
      {
        id: user._id,
        role: user.role,
        type: "access"
      },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: "15m" }
    );
    res.json({ accessToken: newAccessToken });
  } catch {
    res.status(401).json({ message: "Invalid refresh token" });
  }
});

router.get("/me", protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    res.json(user);
  } catch {
    res.status(500).json({ message: "Server error" });
  }
});
router.post("/register", authController.register);
router.post("/login",loginLimiter || ((req, res, next) => next()),authController.login);
router.post("/verify-otp", authController.verifyEmailOTP);
router.post("/forgot-password", authController.forgotPassword);
router.post("/reset-password", authController.resetPassword);
router.post("/resend-otp", authController.resendOTP);
//router.post("/2fa/verify-login", authController.verify2FALogin);
router.post("/logout", (req, res) => {
  res.clearCookie("refreshToken");
  res.json({ message: "Logged out" });
});
module.exports = router;