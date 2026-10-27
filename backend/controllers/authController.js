//const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
<<<<<<< HEAD
const { sendOTPEmail,
  sendPasswordResetEmail
} = require("../services/emailService");
=======
const {
  sendPasswordResetEmail,
  sendVerificationEmail
} = require("../utils/emailService");
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
const generateResetToken = require("../utils/generateResetToken");
const { generateAccessToken } = require("../utils/generateToken");
const { verify2FA } = require("../utils/2fa");

const register = async (req, res) => {
<<<<<<< HEAD
try {
const { name, email, password, role } = req.body;

    // Validate required fields
    if (!name || !email || !password) {
        return res.status(400).json({
            message: "Name, email, and password are required."
        });
    }

    // Validate password complexity
    const strongPassword =
        password.length >= 8 &&
        /[A-Z]/.test(password) &&
        /[a-z]/.test(password) &&
        /[0-9]/.test(password) &&
        /[^A-Za-z0-9]/.test(password);

    if (!strongPassword) {
        return res.status(400).json({
            message:
                "Password must be at least 8 characters and contain uppercase, lowercase, number, and special character."
        });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Generate a six-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpExpires = new Date(Date.now() + 10 * 60 * 1000);

    let user = await User.findOne({ email: normalizedEmail });

    if (user && user.isVerified) {
        return res.status(409).json({
            message: "Email already exists. Please log in."
        });
    }

    if (user) {
        // Update an existing unverified account
        user.name = name;
        user.password = password;
        user.role = role || user.role || "user";
        user.emailOTP = otp;
        user.otpExpires = otpExpires;

        await user.save();
    } else {
        // Create a new unverified account
        user = await User.create({
            name,
            email: normalizedEmail,
            password,
            role: role || "user",
            emailOTP: otp,
            otpExpires,
            isVerified: false
        });
    }

    // Send OTP after the account and OTP are saved
    await sendOTPEmail(normalizedEmail, otp);

    return res.status(200).json({
        message: "Registration saved. Check your email for the OTP."
    });

} catch (err) {
    console.error("❌ Register error:", err);

    return res.status(500).json({
        message: "Registration failed. Please check the server logs."
    });
}


};

const verifyEmailOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;
    const normalizedEmail = email?.trim().toLowerCase();
=======
  try {
    const { name, email, password, role } = req.body;
    if (
  password.length < 8 ||
  !/[A-Z]/.test(password) ||
  !/[a-z]/.test(password) ||
  !/[0-9]/.test(password) ||
  !/[!@#$%^&*()_\-+=\[\]{};:'",.<>/?\\|`]/.test(password)
) {
  return res.status(400).json({
    message:
      "Password must be at least 8 characters and contain uppercase, lowercase, number and special character"
  });
}
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const existing = await User.findOne({ email });
    if (existing && existing.isVerified) {
      return res.status(400).json({ message: "Email already exists" });
    }
    if (existing && !existing.isVerified) {
      await sendVerificationEmail({
        email,
        emailOTP: otp
      });
      existing.emailOTP = otp;
      existing.otpExpires = Date.now() + 10 * 60 * 1000;
      await existing.save();
      return res.json({ message: "OTP resent" });
    }
    await sendVerificationEmail({
      email,
      emailOTP: otp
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
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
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
<<<<<<< HEAD
        role: user.role,
        isEmailVerified: user.isVerified
=======
        role: user.role
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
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
<<<<<<< HEAD
    const normalizedEmail = email?.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
=======
    const user = await User.findOne({ email });
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    if (user.isVerified) {
      return res.status(400).json({
        message: "User already verified"
      });
    }
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
<<<<<<< HEAD
    await sendOTPEmail(email, otp);
=======
    await sendVerificationEmail({
      email,
      emailOTP: otp
    });
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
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
<<<<<<< HEAD
        role: user.role,
        isEmailVerified: user.isVerified
=======
        role: user.role
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
      }
    });
  } catch (err) {

  console.error(
    "❌ Login error:",
    err.message
  );

  res.status(500).json({
    message: "Login failed"
  });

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

    const { token, password } = req.body;

    if (!/^\d{4}$/.test(password)) {

  return res.status(400).json({
    message: "Password must be exactly 4 digits"
  });

}

    const decoded = jwt.verify(
<<<<<<< HEAD
  token,
  process.env.JWT_SECRET
);

if (decoded.purpose !== "password-reset") {
  return res.status(400).json({
    message: "Invalid password reset token"
  });
}
=======
      token,
      process.env.JWT_SECRET
    );
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2

    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(400).json({
        message: "Invalid token"
      });
    }

    user.password = password;

    await user.save();

    res.json({
      message: "Password reset successful"
    });

  } catch (err) {

    console.log("RESET ERROR:", err.message);

    res.status(400).json({
      message: err.message
    });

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
