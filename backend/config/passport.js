const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const User = require("../models/User");

passport.use(
new GoogleStrategy(
{
clientID: process.env.GOOGLE_CLIENT_ID,
clientSecret: process.env.GOOGLE_CLIENT_SECRET,
callbackURL:
process.env.GOOGLE_CALLBACK_URL ||
"https://job-portal-system-y666.onrender.com/api/auth/google/callback",
},
async (accessToken, refreshToken, profile, done) => {
try {
const email = profile.emails?.[0]?.value;


    if (!email) {
      return done(new Error("Google account did not provide an email"));
    }

    let user = await User.findOne({ email });

    if (!user) {
      user = await User.create({
        name: profile.displayName,
        email,
        avatar: profile.photos?.[0]?.value,
        isVerified: true,
        googleId: profile.id,
      });
    } else if (user.googleId !== profile.id) {
      user.googleId = profile.id;
      await user.save();
    }

    return done(null, user);
  } catch (err) {
    return done(err, null);
  }
}


)
);

module.exports = passport;
