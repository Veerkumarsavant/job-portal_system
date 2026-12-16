(() => {
    "use strict";

    // Prevent duplicate initialization
    if (window.__PROCONNECT_CONFIG_LOADED__) return;
    window.__PROCONNECT_CONFIG_LOADED__ = true;

    // API configuration
    const API = (
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1"
    )
        ? "http://localhost:5000/api"
        : (
            window.PROCONNECT_CONFIG?.API_BASE_URL ||
            `${window.location.origin}/api`
        );

    // Normalize API URL
    window.API = API.replace(/\/+$/, "");

    // Get access token
    function getToken() {
        return localStorage.getItem("accessToken");
    }

    // Generate authentication headers
    function authHeaders(extraHeaders = {}) {

        const token = getToken();

        const headers = {
            ...extraHeaders
        };

        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }

        return headers;
    }

    // Require login
    function requireAuth() {

        const token = getToken();

        if (!token) {
            window.location.replace("/auth/login.html");
            return false;
        }

        return true;
    }

    // Clear authentication
    function clearAuth() {

        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");
    }

    // Expose global functions
    window.getToken = getToken;
    window.authHeaders = authHeaders;
    window.requireAuth = requireAuth;
    window.clearAuth = clearAuth;

    console.log("ProConnect CONFIG loaded");
    console.log("API:", window.API);

})();
