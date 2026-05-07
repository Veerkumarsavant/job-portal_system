//const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const {sendPasswordResetEmail,sendEmail} = require("../utils/emailService");
const generateResetToken = require("../utils/generateResetToken");
const { generateAccessToken } = require("../utils/generateToken");
const { verify2FA } = require("../utils/2fa");

const register = async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const existing = await User.findOne({ email });
    if (existing && existing.isVerified) {
      return res.status(400).json({ message: "Email already exists" });
    }
    if (existing && !existing.isVerified) {
      await sendEmail({
        to: email,
        subject: "Verify Your Email",
        html: `
          <div style="font-family:Arial">
            <h2>ProConnect OTP</h2>
            <p>Your OTP is:</p>
            <h1 style="color:#0a66c2">${otp}</h1>
            <p>This OTP expires in 10 minutes.</p>
          </div>
        `
      });
      existing.emailOTP = otp;
      existing.otpExpires = Date.now() + 10 * 60 * 1000;
      await existing.save();
      return res.json({ message: "OTP resent" });
    }
    await sendEmail({
      to: email,
      subject: "Verify Your Email",
      html: `
        <div style="font-family:Arial">
          <h2>Welcome to ProConnect</h2>
          <p>Your OTP is:</p>
          <h1 style="color:#0a66c2">${otp}</h1>
          <p>This OTP expires in 10 minutes.</p>
        </div>
      `
    });
    await User.create({
      name,
      email,
      password,
      role: role || "user",
      emailOTP: otp,
      otpExpires: Date.now() + 10 * 60 * 1000,
      isVerified: false
    });
    res.json({ message: "User registered successfully" });
  } catch (err) {
    console.error("❌ Register error:", err.message);
    res.status(500).json({ message: "Failed to register user" });
  }
};
const verifyEmailOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;
    const user = await User.findOne({
      email,
      emailOTP: otp,
      otpExpires: { $gt: Date.now() }
    });
    if (!user) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }
    user.isVerified = true;
    user.emailOTP = undefined;
    user.otpExpires = undefined;
    await user.save();
    const accessToken = generateAccessToken(user);
    res.json({
      message: "Email verified successfully",
      accessToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};
const resendOTP = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await sendEmail({
      to: email,
      subject: "Resend OTP",
      html: `
        <div style="font-family:Arial">
          <h2>ProConnect OTP</h2>
          <p>Your new OTP is:</p>
          <h1 style="color:#0a66c2">${otp}</h1>
          <p>This OTP expires in 10 minutes.</p>
        </div>
      `
    });
    user.emailOTP = otp;
    user.otpExpires = Date.now() + 10 * 60 * 1000;
    await user.save();
    const response = {
      message: "OTP resent successfully"
    };
    if (process.env.NODE_ENV === "development") {
      response.otpFallback = otp;
    }
    res.json(response);
  } catch (err) {
    console.error("❌ Resend OTP error:", err.message);
    res.status(500).json({ message: "Failed to resend OTP" });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "User not found" });
    }
    if (!user.isVerified) {
      return res.status(403).json({ message: "Verify email first" });
    }
    if (password !== user.password) {
  return res.status(400).json({ message: "Invalid password" });
}
    if (user.is2FAEnabled) {
      return res.json({
        require2FA: true,
        userId: user._id
      });
    }
    const accessToken = generateAccessToken(user);
    res.json({
      message: "Login successful",
      accessToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (err) {
    res.status(500).json({ message: "Login failed" });
  }
};
const verify2FALogin = async (req, res) => {
  try {
    const { userId, token } = req.body;
    const user = await User.findById(userId);
    const valid = verify2FA(user.twoFASecret, token);
    if (!valid) {
      return res.status(400).json({ message: "Invalid OTP" });
    }
    const accessToken = generateAccessToken(user);
    res.json({
      message: "Login successful",
      accessToken
    });
  } catch (err) {
    res.status(500).json({ message: "2FA failed" });
  }
};
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const genericResponse = {
      message: "If an account exists, email sent"
    };
    if (!email) {
      return res.json(genericResponse);
    }
    const user = await User.findOne({ email });
    if (!user) {
      return res.json(genericResponse);
    }
    const token = generateResetToken(user._id);
    const link = `${process.env.CLIENT_URL}/auth/reset-password.html?token=${token}`;
    await sendPasswordResetEmail(user.email, link);
    return res.json(genericResponse);
  } catch (err) {
    console.error("❌ Forgot password error:", err.message);
    return res.json({
      message: "If an account exists, email sent"
    });
  }
};
const resetPassword = async (req, res) => {
  try {
    const token = req.params.token;
    const { password } = req.body;
    if (!password || password.length < 8) {
      return res.status(400).json({ message: "Weak password" });
    }
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(400).json({ message: "Invalid token" });
    }
    if (
      decoded.tokenVersion !== undefined &&
      decoded.tokenVersion !== user.tokenVersion
    ) {
      return res.status(400).json({ message: "Token invalidated" });
    }
    user.password = password;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    res.json({ message: "Password reset successful" });
  } catch (err) {
    res.status(400).json({ message: "Invalid or expired token" });
  }
};

module.exports = {
  register,
  verifyEmailOTP,
  resendOTP,
  login,
  verify2FALogin,
  forgotPassword,
  resetPassword
};