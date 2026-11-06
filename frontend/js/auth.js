/* auth.js
   Same public API as before (window.ProConnectAuth, requireAuth, logout, googleLogin).

   What is different:
   - requireAuth() only redirects when the user really is logged out (no token, or a
     401). A network or server error no longer sends people to the login page.
   - googleLogin() uses the same API base as api.js (it used to fail when only the
     /api fallback was in effect).
   - logout() also closes the shared socket.
   - No console noise.

   REMINDER: getUserRole()/hasRole()/requireRole() read a role from localStorage,
   which anyone can edit in DevTools. They only decide what the UI shows. Every
   admin/recruiter API route must check the role again on the SERVER. */
(function () {
  "use strict";

  if (window.PROCONNECT_AUTH_INITIALIZED) return;
  window.PROCONNECT_AUTH_INITIALIZED = true;

  const LOGIN_URL = "/auth/login.html";

  const normalizeRole = (user) => (user?.role || "user").toString().toLowerCase().trim();

  function isAuthenticated() {
    return typeof window.getToken === "function" && Boolean(window.getToken());
  }

  function getCurrentUser() {
    try {
      const raw = localStorage.getItem("user");
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      console.error("User data parsing failed:", error);
      return null;
    }
  }

  function updateCurrentUser(updatedUser) {
    if (!updatedUser) return;
    try {
      localStorage.setItem("user", JSON.stringify(updatedUser));
    } catch (error) {
      console.error("Could not cache user:", error);
    }
  }

  // Returns the user, or null when logged out. THROWS on network/server errors so the
  // caller can tell "not logged in" apart from "something is down".
  async function fetchCurrentUser() {
    try {
      const data = await window.apiGet("/auth/me", { redirectOn401: false });
      const user = data?.user || data;
      if (!user || typeof user !== "object") return null;
      updateCurrentUser(user);
      return user;
    } catch (error) {
      if (error?.status === 401 || error?.code === "SESSION_EXPIRED") return null;
      throw error;
    }
  }

  function goToLogin() {
    window.location.replace(LOGIN_URL);
  }

  async function requireAuth(options = {}) {
    const { redirect = true, refreshUser = false } = options;

    if (!isAuthenticated()) {
      if (redirect) goToLogin();
      return null;
    }

    let user = getCurrentUser();

    if (refreshUser || !user) {
      try {
        user = await fetchCurrentUser();
      } catch (error) {
        // Server down or offline: the session may be fine, so do NOT log the user out.
        console.error("Could not verify session:", error?.message || error);
        return null;
      }
    }

    if (!user) {                          // a real 401: the session is gone
      if (redirect) goToLogin();
      return null;
    }
    return user;
  }

  function getUserRole() {
    return normalizeRole(getCurrentUser());
  }

  function hasRole(...roles) {
    return roles.map((role) => role.toLowerCase()).includes(getUserRole());
  }

  function redirectByRole(user = getCurrentUser()) {
    if (!user) return goToLogin();

    const routes = {
      admin: "/admin/dashboard.html",
      recruiter: "/recruiter/dashboard.html",
      user: "/pages/feed.html",
    };
    window.location.replace(routes[normalizeRole(user)] || routes.user);
  }

  async function requireRole(...allowedRoles) {
    const user = await requireAuth();
    if (!user) return null;

    const allowed = allowedRoles.map((item) => item.toLowerCase());
    if (!allowed.includes(normalizeRole(user))) {
      window.location.replace("/pages/feed.html");
      return null;
    }
    return user;
  }

  async function logout() {
    try {
      if (typeof window.apiPost === "function") {
        await window.apiPost("/auth/logout", {}, { redirectOn401: false });
      }
    } catch (error) {
      console.warn("Server logout request failed:", error?.message);
    } finally {
      window.socket?.disconnect();
      window.clearAuth?.();
      sessionStorage.removeItem("pendingVerificationEmail");
      goToLogin();
    }
  }

  function googleLogin() {
    const apiBase =
      (typeof window.getApiBase === "function" && window.getApiBase()) ||
      window.PROCONNECT_CONFIG?.API_BASE_URL ||
      window.API;

    if (!apiBase) {
      console.error("API configuration missing");
      return;
    }
    window.location.href = `${apiBase}/auth/google`;
  }

  window.ProConnectAuth = {
    isAuthenticated,
    getCurrentUser,
    fetchCurrentUser,
    requireAuth,
    getUserRole,
    hasRole,
    redirectByRole,
    requireRole,
    logout,
    googleLogin,
    updateCurrentUser,
  };

  window.googleLogin = googleLogin;
  window.logout = logout;
  window.requireAuth = requireAuth;
})();