(async () => {

  if (window.__AUTO_LOGIN_DONE__) return;
  window.__AUTO_LOGIN_DONE__ = true;

  if (!window.location.pathname.includes("login.html")) return;

  const token = localStorage.getItem("accessToken");
  if (!token) return;

  try {
    // ✅ authFetch should return JSON user (or null)
    const data = await authFetch("/auth/me");

    if (!data) return;

    // ✅ handle both shapes safely
    const user = data.user || data;

    if (!user) return;

    // ✅ keep storage in sync
    localStorage.setItem("user", JSON.stringify(user));

    const role = (user.role || "").toLowerCase();

    console.log("✅ Auto-login redirect");
    console.log("AUTO LOGIN ROLE:", role);

    if (role === "admin") {
      window.location.replace("/admin/dashboard.html");
    } else if (role === "recruiter") {
      window.location.replace("/recruiter/dashboard.html");
    } else {
      window.location.replace("/pages/feed.html");
    }

  } catch (err) {
    console.warn("Auto-login failed", err);
  }

})();

function googleLogin(){
  window.location.href = "/api/auth/google";
}
/* ================= ELEMENTS ================= */

const form = document.getElementById("loginForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");

const errorMsg = document.getElementById("errorMsg");

const btn = document.getElementById("loginBtn");
const btnText = document.getElementById("btnText");
const spinner = document.getElementById("spinner");

const successOverlay = document.getElementById("successOverlay");

/* ================= PASSWORD TOGGLE ================= */

document.getElementById("togglePassword")?.addEventListener("click", () => {
  passwordInput.type =
    passwordInput.type === "password" ? "text" : "password";
});

/* ================= LOGIN ================= */

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value.trim();

  errorMsg.innerText = "";

  if (!email || !password) {
    errorMsg.innerText = "Email and password required";
    return;
  }

  btn.disabled = true;
  btnText.innerText = "Logging in...";
  spinner.classList.remove("hidden");

  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ email, password }),
      credentials: "include"
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.message || "Login failed");
    }

    /* ================= SAVE ================= */

    localStorage.setItem("accessToken", data.accessToken);
    localStorage.setItem("user", JSON.stringify(data.user));

    /* ================= SUCCESS UI ================= */

    document.querySelector(".auth-wrapper")?.classList.add("hidden");
    successOverlay?.classList.remove("hidden");

    /* ================= REDIRECT ================= */

    setTimeout(() => {
  const role = (data.user?.role || "user")
    .toString()
    .toLowerCase()
    .trim();

  console.log("FINAL ROLE:", role);

  if (role === "admin") {
    window.location.replace("/admin/dashboard.html");
  } else if (role === "recruiter") {
    window.location.replace("/recruiter/dashboard.html");
  } else {
    window.location.replace("/pages/feed.html");
  }
}, 800);;
  } catch (err) {
    console.error("Login error:", err);
    errorMsg.innerText = err.message;

  } finally {
    btn.disabled = false;
    btnText.innerText = "Login";
    spinner.classList.add("hidden");
  }
});


console.log("LOGIN SCRIPT RUNNING ON:", window.location.pathname);