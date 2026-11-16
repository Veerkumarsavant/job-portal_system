/*
 * ProConnect Authentication
 *
 * Public API:
 * window.ProConnectAuth
 * window.requireAuth
 * window.logout
 * window.googleLogin
 */

(() => {
    "use strict";
    if (window.PROCONNECT_AUTH_INITIALIZED) return;
    window.PROCONNECT_AUTH_INITIALIZED = true;

    const LOGIN_URL = "/pages/login.html";

    // Normalize role
    function normalizeRole(user) {
        return String(user?.role || "user").toLowerCase().trim();
    }

    // Check authentication token
    function isAuthenticated() {
        return (
            typeof window.getToken === "function" &&
            Boolean(window.getToken())
        );
    }

    // Get cached user
    function getCurrentUser() {
        try {
            const raw = localStorage.getItem("user");
            return raw ? JSON.parse(raw) : null;

        } catch {
            return null;
        }
    }

    // Update cached user
    function updateCurrentUser(updatedUser) {
        if (!updatedUser) return;

        try {
            localStorage.setItem("user",JSON.stringify(updatedUser));
        } catch (error) {
            console.error("Could not cache user:", error);
        }
    }

    // Clear authentication
    function clearAuthentication() {
        if (typeof window.clearAuth === "function") {
            window.clearAuth();
        } else {
            localStorage.removeItem("accessToken");
            localStorage.removeItem("user");
        }
    }

    // Fetch current user from backend
    async function fetchCurrentUser() {

        if (typeof window.apiGet !== "function") {
            throw new Error(
                "API helper is not initialized. Check script loading order."
            );
        }

        try {

            const data = await window.apiGet("/auth/me", {
                redirectOn401: false
            });

            const user = data?.user || data;

            if (!user || typeof user !== "object" || !user.role) {
                return null;
            }

            updateCurrentUser(user);

            return user;

        } catch (error) {

            if (
                error?.status === 401 ||
                error?.code === "SESSION_EXPIRED"
            ) {
                return null;
            }

            throw error;
        }
    }

    // Redirect to login
    function goToLogin() {
        window.location.replace(LOGIN_URL);
    }

    // Require authentication
    async function requireAuth(options = {}) {

        const {
            redirect = true,
            refreshUser = false
        } = options;

        if (!isAuthenticated()) {

            if (redirect) {
                goToLogin();
            }

            return null;
        }

        let user = getCurrentUser();

        if (refreshUser || !user) {

            try {

                user = await fetchCurrentUser();

            } catch (error) {

                // Do not log out during network/server errors.
                console.error(
                    "Could not verify session:",
                    error?.message || error
                );

                return null;
            }
        }

        if (!user) {

            if (redirect) {
                goToLogin();
            }

            return null;
        }

        return user;
    }

    // Get role
    function getUserRole() {
        return normalizeRole(getCurrentUser());
    }

    // Check role
    function hasRole(...roles) {

        const normalizedRoles = roles.map(role =>
            String(role).toLowerCase().trim()
        );

        return normalizedRoles.includes(getUserRole());
    }

    // Redirect based on role
    function redirectByRole(user = getCurrentUser()) {

        if (!user) {
            goToLogin();
            return;
        }

        const routes = {
            admin: "/admin/dashboard.html",
            recruiter: "/recruiter/dashboard.html",
            user: "/pages/feed.html"
        };

        const role = normalizeRole(user);

        window.location.replace(
            routes[role] || routes.user
        );
    }

    // Require specific role
    async function requireRole(...allowedRoles) {

        // Refresh the server-side user record before role-based UI decisions.
        const user = await requireAuth({
            refreshUser: true
        });

        if (!user) return null;

        const allowed = allowedRoles.map(role =>
            String(role).toLowerCase().trim()
        );

        if (!allowed.includes(normalizeRole(user))) {

            window.location.replace("/pages/feed.html");

            return null;
        }

        return user;
    }

    // Logout
    async function logout() {

        try {

            if (typeof window.apiPost === "function") {

                await window.apiPost("/auth/logout",
                    {},
                    {
                        redirectOn401: false
                    }
                );
            }

        } catch (error) {

            console.warn(
                "Server logout request failed:",
                error?.message
            );

        } finally {

            // Disconnect shared socket
            const sockets = [
                window.socket,
                window.proconnectSocket,
                window.notificationSocket
            ];

            sockets.forEach(socket => {

                if (socket && typeof socket.disconnect === "function") {
                    socket.disconnect();
                }

            });

            clearAuthentication();

            sessionStorage.removeItem(
                "pendingVerificationEmail"
            );

            sessionStorage.removeItem(
                "pending2FAUserId"
            );

            goToLogin();
        }
    }

    // Google login
    function googleLogin() {

        const apiBase =
            typeof window.getApiBase === "function"
                ? window.getApiBase()
                : window.API;

        if (!apiBase) {

            console.error(
                "API configuration missing."
            );

            return;
        }

        const base = String(apiBase).replace(/\/+$/, "");

        window.location.href = `${base}/auth/google`;
    }

    // Public authentication API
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
        updateCurrentUser

    };

    // Global compatibility functions
    window.googleLogin = googleLogin;
    window.logout = logout;
    window.requireAuth = requireAuth;

})();