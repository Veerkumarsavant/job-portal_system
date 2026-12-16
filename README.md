<div align="center">

# 🚀 ProConnect — Smart Job Portal Platform

### Connecting Talent with Opportunity Through Modern Technology

<img src="https://img.shields.io/badge/Frontend-HTML5%20%7C%20CSS3%20%7C%20JavaScript-blue?style=for-the-badge" />
<img src="https://img.shields.io/badge/Backend-Node.js%20%7C%20Express.js-green?style=for-the-badge" />
<img src="https://img.shields.io/badge/Database-MongoDB-success?style=for-the-badge" />
<img src="https://img.shields.io/badge/RealTime-Socket.IO-orange?style=for-the-badge" />
<img src="https://img.shields.io/badge/Auth-JWT-red?style=for-the-badge" />

<br>

### 🌐 Full-Stack MERN Job Portal for Recruiters & Job Seekers

</div>

---

# 📖 About The Project

**ProConnect** is a modern full-stack job portal application built to simplify recruitment and hiring workflows. The platform enables recruiters to manage jobs and candidates efficiently while helping job seekers discover opportunities, build profiles, and track applications in real time.

The system is designed with:
- Secure Authentication
- Real-Time Communication
- Responsive UI/UX
- Scalable Backend APIs
- Modern Dashboard Analytics

---

# ✨ Features

## 🔐 Authentication & Security
- JWT Authentication
- Secure Login & Registration
- Role-Based Access Control
- OTP Verification
- Password Reset System
- Protected Routes & Middleware

---

## 👨‍💼 Job Seeker Features
- Professional User Profile
- Resume Builder
- Apply for Jobs
- Track Application Status
- Personalized Job Feed
- Real-Time Notifications
- Messaging System
- Search & Filter Jobs

---

## 🏢 Recruiter Features
- Recruiter Dashboard
- Create & Manage Jobs
- View Applicants
- Candidate Ranking
- Interview Scheduling
- Recruiter Analytics
- Live Updates

---

## 🛡️ Admin Features
- Admin Dashboard
- User Management
- Job Monitoring
- Content Moderation
- Platform Analytics

---

## ⚡ Real-Time Features
- Socket.IO Integration
- Instant Messaging
- Live Notifications
- Real-Time Dashboard Updates

---

# 🛠️ Tech Stack

| Category | Technologies |
|----------|--------------|
| Frontend | HTML5, CSS3, JavaScript |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JWT |
| Real-Time | Socket.IO |
| Charts & Analytics | Chart.js |
| Tools | Git, GitHub, REST APIs |

---

# 🏗️ Project Structure

```plaintext
job_portal/
│
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── sockets/
│   ├── utils/
│   └── server.js
│
├── frontend/
│   ├── auth/
│   ├── css/
│   ├── js/
│   ├── pages/
│   ├── recruiter/
│   ├── user/
│   └── index.html
│
├── uploads/
├── .env
├── .gitignore
├── package.json
└── README.md
```

---

# ⚙️ Installation

## 📥 Clone Repository

```bash
git clone https://github.com/Veerkumarsavant/job-portal_system.git
```

---

## 📂 Navigate to Project Directory

```bash
cd job-portal_system
```

---

## 📦 Install Dependencies

```bash
cd backend
npm install
```

---

## 🔑 Configure Environment Variables

Create `backend/.env`:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_password_reset_secret
JWT_ACCESS_SECRET=your_access_token_secret
JWT_REFRESH_SECRET=your_refresh_token_secret
CLIENT_URL=http://localhost:5000
RESEND_API_KEY=your_resend_api_key
EMAIL_FROM=your_verified_sender_address
```

You can copy `backend/.env.example` as a starting point. MongoDB and the three JWT secrets are required. Email delivery, AI resume analysis, Google sign-in, Redis caching, and SMS use optional credentials; those features stay unavailable until configured. If you host the frontend separately, set `CLIENT_URL` to its public URL for email links and `FRONTEND_URL` to that same origin for API and socket connections.

---

### Existing database upgrade

Back up the database and stop the existing server before upgrading an existing deployment. From the `backend` directory, run the idempotent migration to move embedded job applications into the `applications` collection:

```bash
npm run migrate:applications
```

## ▶️ Run Development Server

Run this from the `backend` directory:

```bash
npm start
```

---

# 📡 API Modules

- Authentication APIs
- User Profile APIs
- Job Management APIs
- Recruiter APIs
- Messaging APIs
- Notification APIs
- Analytics APIs

---

# 🔒 Security Features

✅ JWT Authentication  
✅ Password Encryption  
✅ Protected API Routes  
✅ Role-Based Middleware  
✅ Secure API Validation  

---

# 📈 Future Enhancements

- 🤖 AI-Based Job Recommendations
- 🧠 AI Resume Analyzer
- 🎥 Video Interview System
- 📱 Mobile Application
- 🌍 Multi-Language Support
- ☁️ Cloud Deployment Automation

---

# 🚀 Deployment

| Service | Platform |
|----------|----------|
| Frontend | Vercel / Netlify |
| Backend | Render / Railway |
| Database | MongoDB Atlas |

---

# 👨‍💻 Author

## Veerkumar Savant

---

# 📜 License

This project is licensed under the **MIT License**.

---

# 🌟 Support

If you found this project useful:

⭐ Star the Repository  
🍴 Fork the Project  
🛠️ Contribute to Development  

---

<div align="center">

# 💙 Thank You for Visiting ProConnect

### Empowering Recruitment Through Technology 🚀

</div>
