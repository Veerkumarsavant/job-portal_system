const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true, // SSL
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS 
  }
});

transporter.verify((err, success) => {
  if (err) {
    console.error("❌ SMTP ERROR:", err.message);
  } else {
    console.log("✅ SMTP READY");
  }
});

const sendEmail = async ({ to, subject, html }) => {
  try {
    await transporter.sendMail({
      from: `"ProConnect" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      html
    });

    console.log("📧 Email sent to:", to);

  } catch (err) {
    console.error("❌ Email error:", err.message);
    throw err;
  }
};

const sendPasswordResetEmail = async (to, link) => {
  const html = `
    <div style="font-family:Arial;padding:20px">
      <h2>ProConnect Password Reset</h2>
      <p>Click below to reset your password:</p>

      <a href="${link}"
        style="background:#0073b1;color:white;padding:10px 15px;text-decoration:none;border-radius:5px;">
        Reset Password
      </a>

      <p>This link expires in 10 minutes.</p>
    </div>
  `;

  return sendEmail({
    to,
    subject: "Reset Your Password",
    html
  });
};

const sendInterviewEmail = async (to, name, jobTitle, date) => {
  const html = `
    <div style="font-family:Arial;padding:20px">
      <h2>Hello ${name || "Candidate"}</h2>

      <p>Your interview has been scheduled.</p>

      <p><b>Job:</b> ${jobTitle}</p>
      <p><b>Date:</b> ${new Date(date).toLocaleString()}</p>

      <br>
      <p>Good luck! 🚀</p>
    </div>
  `;

  return sendEmail({
    to,
    subject: "Interview Scheduled 🎉",
    html
  });
};

module.exports = {
  sendEmail,
  sendPasswordResetEmail,
  sendInterviewEmail
};