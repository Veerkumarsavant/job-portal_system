(async () => {

  if (window.__AUTO_LOGIN_DONE__) return;
  window.__AUTO_LOGIN_DONE__ = true;

  if (!window.location.pathname.includes("login.html")) return;

  const token = localStorage.getItem("accessToken");
  if (!token) return;

  try {
    const data = await authFetch("/auth/me");
<<<<<<< HEAD
    if (!data) return;
    const user = data.user || data;
    if (!user) return;
    localStorage.setItem("user", JSON.stringify(user));
    const role = (user.role || "").toLowerCase();
    console.log("✅ Auto-login redirect");
    console.log("AUTO LOGIN ROLE:", role);
=======

    if (!data) return;

    const user = data.user || data;

    if (!user) return;

    localStorage.setItem("user", JSON.stringify(user));

    const role = (user.role || "").toLowerCase();

    console.log("✅ Auto-login redirect");
    console.log("AUTO LOGIN ROLE:", role);

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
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


const form = document.getElementById("loginForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
<<<<<<< HEAD
const errorMsg = document.getElementById("errorMsg");
const btn = document.getElementById("loginBtn");
const btnText = document.getElementById("btnText");
const spinner = document.getElementById("spinner");
const successOverlay = document.getElementById("successOverlay");

=======

const errorMsg = document.getElementById("errorMsg");

const btn = document.getElementById("loginBtn");
const btnText = document.getElementById("btnText");
const spinner = document.getElementById("spinner");

const successOverlay = document.getElementById("successOverlay");


>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
document.getElementById("togglePassword")?.addEventListener("click", () => {
  passwordInput.type =
    passwordInput.type === "password" ? "text" : "password";
});

<<<<<<< HEAD
=======


>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value.trim();
<<<<<<< HEAD
=======

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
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
<<<<<<< HEAD
    const message = data.message || "Login failed.";

    if (
        res.status === 403 &&
        message.toLowerCase().includes("verify")
    ) {
        sessionStorage.setItem("pendingVerificationEmail", email);

        window.location.replace(
            `/pages/verify-otp.html?email=${encodeURIComponent(email)}`
        );

        return;
    }

    throw new Error(message);
}

const user = data.user || data;
if (!data.user || !data.accessToken) {
    throw new Error("Access token or user details are missing.");
}
const isEmailVerified =user.isEmailVerified === true || user.emailVerified === true || user.isVerified === true;

if (!isEmailVerified) {
    sessionStorage.setItem("pendingVerificationEmail", email);
    localStorage.removeItem("accessToken");
    localStorage.removeItem("user");
    window.location.replace(
        `/pages/verify-otp.html?email=${encodeURIComponent(email)}`
    );
    return;
}

if (!data.accessToken || !data.user) {
    throw new Error(
        "The server response is missing the access token or user details."
    );
}

localStorage.setItem("accessToken", data.accessToken);
localStorage.setItem("user", JSON.stringify(data.user));
=======
      throw new Error(data.message || "Login failed");
    }

  

    localStorage.setItem("accessToken", data.accessToken);
    localStorage.setItem("user", JSON.stringify(data.user));

   
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2

    document.querySelector(".auth-wrapper")?.classList.add("hidden");
    successOverlay?.classList.remove("hidden");

  

    setTimeout(() => {
<<<<<<< HEAD
  const role = (data.user?.role || "user").toString().toLowerCase().trim();
=======
  const role = (data.user?.role || "user")
    .toString()
    .toLowerCase()
    .trim();
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2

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