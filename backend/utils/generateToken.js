const jwt = require("jsonwebtoken");

exports.generateAccessToken = (user) => {
 return jwt.sign(
  { id: user._id },
  process.env.JWT_SECRET,
  { expiresIn: "15m" }
 );

};

exports.generateRefreshToken = (user) => {
 return jwt.sign(
  { id: user._id },
  process.env.JWT_SECRET,
  { expiresIn: "7d" }
 );

};

<<<<<<< HEAD
=======

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
console.log("SIGN SECRET:", process.env.JWT_SECRET);