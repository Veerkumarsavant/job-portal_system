
//const API_BASE_URL =window.location.hostname === "localhost" ||window.location.hostname === "127.0.0.1"? "http://localhost:5000": window.location.origin;
(() => {
    "use strict";

    // Prevent duplicate initialization
    if (window.__LOGIN_SCRIPT_INITIALIZED__) return;
    window.__LOGIN_SCRIPT_INITIALIZED__ = true;

    // Normalize backend API URL
    const API_BASE = String(window.API || `${window.location.origin}/api`)
        .replace(/\/+$/, "");

    console.log("LOGIN SCRIPT RUNNING:", window.location.pathname);
    console.log("BACKEND API:", API_BASE);

    // DOM elements
    const form = document.getElementById("loginForm");
    const emailInput = document.getElementById("email");
    const passwordInput = document.getElementById("password");
    const errorMsg = document.getElementById("errorMsg");
    const btn = document.getElementById("loginBtn");
    const btnText = document.getElementById("btnText");
    const spinner = document.getElementById("spinner");
    const successOverlay = document.getElementById("successOverlay");

    // Helper: show error
    function showError(message) {
        if (errorMsg) {
            errorMsg.innerText = message;
        }
    }

    // Helper: role-based redirect
    function redirectByRole(user) {
        const role = String(user?.role || "user")
            .toLowerCase()
            .trim();

        console.log("LOGIN ROLE:", role);

        if (role === "admin") {
            window.location.replace("/admin/dashboard.html");
        } else if (role === "recruiter") {
            window.location.replace("/recruiter/dashboard.html");
        } else {
            window.location.replace("/pages/feed.html");
        }
    }

    // Helper: save authentication
    function saveAuth(accessToken, user) {
        localStorage.setItem("accessToken", accessToken);
        localStorage.setItem("user", JSON.stringify(user));
    }

    // Helper: clear authentication
    function clearAuth() {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");
    }

    // Password visibility toggle
    document.getElementById("togglePassword")
        ?.addEventListener("click", () => {
            if (!passwordInput) return;

            passwordInput.type =
                passwordInput.type === "password"
                    ? "text"
                    : "password";
        });

    // Google login
    window.googleLogin = function () {
        window.location.href = `${API_BASE}/auth/google`;
    };

    // AUTO LOGIN
    async function autoLogin() {
        if (!window.location.pathname.includes("login.html")) return;

        if (window.__AUTO_LOGIN_DONE__) return;
        window.__AUTO_LOGIN_DONE__ = true;

        const token = localStorage.getItem("accessToken");

        if (!token) return;

        try {
            let user;

            // Prefer existing API helper so refresh-token logic can run.
            if (typeof window.apiGet === "function") {
                const data = await window.apiGet("/auth/me", {
                    redirectOn401: false
                });

                user = data?.user || data;
            } else {
                const response = await fetch(`${API_BASE}/auth/me`, {
                    method: "GET",
                    headers: {
                        Authorization: `Bearer ${token}`
                    },
                    credentials: "include"
                });

                if (!response.ok) {
                    // Do not clear tokens for network errors or server errors.
                    if (response.status === 401) {
                        clearAuth();
                    }
                    return;
                }

                const data = await response.json();
                user = data?.user || data;
            }

            if (!user || !user.role) return;

            saveAuth(token, user);
            redirectByRole(user);

        } catch (error) {
            console.warn("Auto-login failed:", error);
        }
    }

    // LOGIN FORM
    form?.addEventListener("submit", async (event) => {
        event.preventDefault();

        const email = emailInput?.value.trim();
        // Do not trim passwords; spaces can be valid password characters.
        const password = passwordInput?.value ?? "";

        showError("");

        if (!email || !password) {
            showError("Email and password are required.");
            return;
        }

        if (!btn || !btnText) {
            showError("Login form configuration error.");
            return;
        }

        btn.disabled = true;
        btnText.innerText = "Logging in...";
        spinner?.classList.remove("hidden");

        try {
            const response = await fetch(`${API_BASE}/auth/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "include",
                body: JSON.stringify({
                    email,
                    password
                })
            });

            const responseText = await response.text();

            let data = {};

            try {
                data = responseText ? JSON.parse(responseText) : {};
            } catch {
                throw new Error(
                    "Backend returned an invalid JSON response."
                );
            }

            // Handle failed login
            if (!response.ok) {
                const message = data.message || "Login failed.";

                if (
                    response.status === 403 &&
                    message.toLowerCase().includes("verify")
                ) {
                    sessionStorage.setItem(
                        "pendingVerificationEmail",
                        email
                    );

                    window.location.replace(
                        `/pages/verify-otp.html?email=${encodeURIComponent(email)}`
                    );

                    return;
                }

                throw new Error(message);
            }

            // Handle two-factor authentication
            if (data.require2FA === true) {
                if (!data.userId) {
                    throw new Error(
                        "Two-factor authentication response is incomplete."
                    );
                }

                sessionStorage.setItem(
                    "pending2FAUserId",
                    data.userId
                );

                window.location.replace(
                    `/pages/verify-2fa.html?userId=${encodeURIComponent(data.userId)}`
                );

                return;
            }

            // Validate login response
            const user = data.user;

            if (!user || !data.accessToken) {
                throw new Error(
                    "Access token or user details are missing."
                );
            }

            // Verify email status
            const isVerified =
                user.isVerified === true ||
                user.isEmailVerified === true ||
                user.emailVerified === true;

            if (!isVerified) {
                clearAuth();

                sessionStorage.setItem(
                    "pendingVerificationEmail",
                    email
                );

                window.location.replace(
                    `/pages/verify-otp.html?email=${encodeURIComponent(email)}`
                );

                return;
            }

            // Save authentication
            saveAuth(data.accessToken, user);

            // Show success overlay
            document.querySelector(".auth-wrapper")
                ?.classList.add("hidden");

            successOverlay?.classList.remove("hidden");

            setTimeout(() => {
                redirectByRole(user);
            }, 800);

        } catch (error) {
            console.error("Login error:", error);
            showError(error.message || "Something went wrong.");
        } finally {
            btn.disabled = false;
            btnText.innerText = "Login";
            spinner?.classList.add("hidden");
        }
    });

    // Start auto-login
    autoLogin();

})();


function googleLogin() {
window.location.href = `${window.API}/auth/google`;
}


const form = document.getElementById("loginForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const errorMsg = document.getElementById("errorMsg");
const btn = document.getElementById("loginBtn");
const btnText = document.getElementById("btnText");
const spinner = document.getElementById("spinner");
const successOverlay = document.getElementById("successOverlay");

document.getElementById("togglePassword")?.addEventListener("click", () => {
passwordInput.type =passwordInput.type === "password" ? "text" : "password";
});


form?.addEventListener("submit", async (e) => {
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
spinner?.classList.remove("hidden");
try {
    const res = await fetch(`${window.API}/auth/login`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        credentials: "include",
        body: JSON.stringify({
            email,
            password
        })
    });


    const responseText = await res.text();
    let data = {};
    try {
        data = responseText ? JSON.parse(responseText) : {};
    } catch {
        throw new Error(
            "Backend returned an invalid JSON response."
        );

    }


    if (!res.ok) {
        const message = data.message || "Login failed.";
        if (
            res.status === 403 &&
            message.toLowerCase().includes("verify")
        ) {

            sessionStorage.setItem(
                "pendingVerificationEmail",
                email
            );

            window.location.replace(
                `/pages/verify-otp.html?email=${encodeURIComponent(email)}`
            );

            return;

        }

        throw new Error(message);

    }


    const user = data.user;

    if (!user || !data.accessToken) {

        throw new Error(
            "Access token or user details are missing."
        );

    }

    const isEmailVerified =
        user.isEmailVerified === true ||
        user.emailVerified === true ||
        user.isVerified === true;

    if (!isEmailVerified) {

        sessionStorage.setItem(
            "pendingVerificationEmail",
            email
        );

        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");

        window.location.replace(
            `/pages/verify-otp.html?email=${encodeURIComponent(email)}`
        );

        return;

    }


    localStorage.setItem(
        "accessToken",
        data.accessToken
    );

    localStorage.setItem(
        "user",
        JSON.stringify(user)
    );


    document
        .querySelector(".auth-wrapper")
        ?.classList.add("hidden");

    successOverlay?.classList.remove("hidden");

    setTimeout(() => {

        const role = (user.role || "user").toString().toLowerCase().trim();

        console.log("LOGIN SUCCESS");
        console.log("USER ROLE:", role);

        if (role === "admin") {

            window.location.replace(
                "/admin/dashboard.html"
            );

        } else if (role === "recruiter") {

            window.location.replace(
                "/recruiter/dashboard.html"
            );

        } else {

            window.location.replace(
                "/pages/feed.html"
            );

        }

    }, 800);


} catch (err) {
    console.error("Login error:", err);
    errorMsg.innerText = err.message;
} finally {

    btn.disabled = false;
    btnText.innerText = "Login";
    spinner?.classList.add("hidden");

}


});


console.log(
"LOGIN SCRIPT RUNNING ON:",
window.location.pathname
);

console.log("BACKEND API:", window.API);