const crypto = require("crypto");

const {
    generateAccessToken,
    generateRefreshToken
} = require("./generateToken");

const refreshCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/api/auth"
};

async function issueTokens(user, res) {
    if (!user || !user._id) {
        throw new Error("Valid user is required to generate tokens.");
    }

    if (!res || typeof res.cookie !== "function") {
        throw new Error("Valid Express response object is required.");
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    user.refreshToken = crypto
        .createHash("sha256")
        .update(refreshToken)
        .digest("hex");

    await user.save();

    res.cookie(
        "refreshToken",
        refreshToken,
        refreshCookieOptions
    );

    return accessToken;
}

module.exports = {
    issueTokens,
    refreshCookieOptions
};