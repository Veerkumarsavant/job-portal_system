const jwt = require("jsonwebtoken");
<<<<<<< HEAD
const generateResetToken = (userId) => {
  return jwt.sign(
    {
      id: userId.toString(),
      purpose: "password-reset"
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "10m"
    }
  );
};

module.exports = generateResetToken;
=======

const generateResetToken = (userId) => {
  return jwt.sign(
    { id: userId },
    process.env.JWT_SECRET,
    { expiresIn: "10m" }
  );
};

module.exports = generateResetToken;
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
