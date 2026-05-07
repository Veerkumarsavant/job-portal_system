const jwt = require("jsonwebtoken");

const generateResetToken = (userId) => {
  return jwt.sign(
    { id: userId },
    process.env.JWT_SECRET,
    { expiresIn: "10m" }
  );
};

module.exports = generateResetToken;