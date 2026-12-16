const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const User = require("../models/User");

const googleOAuthEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
);

if (googleOAuthEnabled) passport.use(
new GoogleStrategy(
{
clientID: process.env.GOOGLE_CLIENT_ID,
clientSecret: process.env.GOOGLE_CLIENT_SECRET,


        callbackURL:
            process.env.GOOGLE_CALLBACK_URL ||
            "https://job-portal-system-y666.onrender.com/api/auth/google/callback"
    },

    async (accessToken, refreshToken, profile, done) => {
        try {
            const email = profile.emails?.[0]?.value
                ?.trim()
                .toLowerCase();

            const googleEmailVerified =
                profile._json?.email_verified === true;

            if (!email || !googleEmailVerified) {
                return done(
                    new Error("A verified Google email is required"),
                    null
                );
            }

            let user = await User.findOne({ email });

            if (!user) {
                user = await User.create({
                    name: profile.displayName,
                    email,
                    avatar: profile.photos?.[0]?.value,
                    isVerified: true,
                    googleId: profile.id
                });

            } else if (
                user.googleId &&
                user.googleId !== profile.id
            ) {
                return done(
                    new Error("Google account mismatch"),
                    null
                );

            } else if (!user.googleId) {
                // Existing email account: link only after
                // Google has confirmed ownership of the email.
                user.googleId = profile.id;
                await user.save();
            }

            if (user.status === "suspended") {
                return done(null, false);
            }

            return done(null, user);

        } catch (err) {
            console.error("Google authentication error:", err.message);
            return done(err, null);
        }
    }
)

);

passport.googleOAuthEnabled = googleOAuthEnabled;
if (!googleOAuthEnabled) {
    console.warn("Google OAuth is disabled: configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable it.");
}

module.exports = passport;
