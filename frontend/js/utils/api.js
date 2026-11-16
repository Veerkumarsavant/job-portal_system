/*
 * ProConnect API Manager
 *
 * Features:
 * - Automatic access-token refresh
 * - HTTP-only refresh cookie
 * - Concurrent refresh protection
 * - Request timeout including response body
 * - Structured ApiError
 * - Automatic session expiration handling
 * - FormData support
 * - Backward-compatible global API functions
 */

(() => {
    "use strict";

    // Prevent duplicate initialization
    if (window.PROCONNECT_API_INITIALIZED) return;
    window.PROCONNECT_API_INITIALIZED = true;

    // API configuration
    const API_BASE = String(
        window.PROCONNECT_CONFIG?.API_BASE_URL ||
        window.API ||
        `${window.location.origin}/api`
    ).replace(/\/+$/, "");

    const DEBUG = Boolean(
        window.PROCONNECT_CONFIG?.DEBUG
    );

    const DEFAULT_TIMEOUT = 15000;

    const AUTH_ROUTES = [
        "/auth/login",
        "/auth/register",
        "/auth/refresh",
        "/auth/logout"
    ];

    let refreshPromise = null;

    // Structured API error
    class ApiError extends Error {

        constructor(message, {
            status = 0,
            code = "HTTP",
            data = null
        } = {}) {

            super(message);

            this.name = "ApiError";
            this.status = status;
            this.code = code;
            this.data = data;
        }
    }

    // TOKEN STORAGE

    function getToken() {
        return localStorage.getItem("accessToken");
    }

    function setToken(token) {

        if (token && typeof token === "string") {
            localStorage.setItem("accessToken", token);
        }
    }

    function clearAuth() {

        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");
    }

    // AUTH ROUTE DETECTION

    function isAuthRoute(url) {

        let pathname;

        try {
            pathname = new URL(url, API_BASE).pathname;
        } catch {
            pathname = String(url).split("?")[0];
        }

        const apiPrefix = new URL(API_BASE).pathname.replace(/\/+$/, "");

        if (apiPrefix && pathname.startsWith(`${apiPrefix}/`)) {
            pathname = pathname.slice(apiPrefix.length);
        }

        pathname = pathname.replace(/\/+$/, "");

        return AUTH_ROUTES.some(route =>
            pathname === route ||
            pathname.startsWith(`${route}/`)
        );
    }

    // LOGIN REDIRECT

    function redirectToLogin() {

        const loginPaths = [
            "/pages/login.html",
            "/auth/login.html"
        ];

        if (!loginPaths.includes(window.location.pathname)) {
            window.location.replace("/pages/login.html");
        }
    }

    // SESSION EXPIRATION

    function expireSession(redirect = true) {

        clearAuth();

        window.dispatchEvent(
            new CustomEvent("proconnect:session-expired")
        );

        if (redirect) {
            redirectToLogin();
        }
    }

    // RESPONSE READER

    async function readBody(response) {

        if (response.status === 204) {
            return {};
        }

        const contentType =
            response.headers.get("content-type") || "";

        if (contentType.includes("application/json")) {
            return response.json().catch(() => null);
        }

        return response.text();
    }

    // REQUEST ATTEMPT

    async function attempt(endpoint, config, timeout) {

        const controller = new AbortController();

        const timer = setTimeout(
            () => controller.abort(),
            timeout
        );

        try {

            const response = await fetch(endpoint, {
                ...config,
                signal: controller.signal
            });

            const data = await readBody(response);

            return {
                response,
                data
            };

        } catch (error) {

            if (error.name === "AbortError") {

                throw new ApiError(
                    "Request timed out. Please try again.",
                    {
                        code: "TIMEOUT"
                    }
                );
            }

            throw new ApiError(
                "Network error. Check your connection.",
                {
                    code: "NETWORK"
                }
            );

        } finally {

            clearTimeout(timer);
        }
    }

    // TOKEN REFRESH

    async function refreshAccessToken() {

        if (!refreshPromise) {

            refreshPromise = (async () => {

                const controller = new AbortController();

                const timer = setTimeout(
                    () => controller.abort(),
                    DEFAULT_TIMEOUT
                );

                try {

                    const response = await fetch(
                        `${API_BASE}/auth/refresh`,
                        {
                            method: "POST",
                            credentials: "include",
                            signal: controller.signal
                        }
                    );

                    const data = await readBody(response);

                    if (!response.ok) {

                        const expired =
                            response.status === 401 ||
                            response.status === 403;

                        throw new ApiError(
                            data?.message ||
                            "Unable to refresh session.",
                            {
                                status: response.status,
                                code: expired
                                    ? "SESSION_EXPIRED"
                                    : "HTTP",
                                data
                            }
                        );
                    }

                    if (
                        !data ||
                        typeof data.accessToken !== "string"
                    ) {

                        throw new ApiError(
                            "Invalid refresh response.",
                            {
                                status: response.status,
                                code: "HTTP",
                                data
                            }
                        );
                    }

                    setToken(data.accessToken);

                    window.dispatchEvent(
                        new CustomEvent(
                            "proconnect:token-refreshed",
                            {
                                detail: {
                                    token: data.accessToken
                                }
                            }
                        )
                    );

                    return data.accessToken;

                } catch (error) {

                    if (error instanceof ApiError) {
                        throw error;
                    }

                    if (error.name === "AbortError") {

                        throw new ApiError(
                            "Refresh request timed out.",
                            {
                                code: "TIMEOUT"
                            }
                        );
                    }

                    throw new ApiError(
                        "Network error while refreshing session.",
                        {
                            code: "NETWORK"
                        }
                    );

                } finally {

                    clearTimeout(timer);
                }

            })().finally(() => {
                refreshPromise = null;
            });
        }

        return refreshPromise;
    }

    // HEADER BUILDER

    function buildHeaders(token, customHeaders, isFormData) {

        const headers = new Headers(customHeaders || {});

        if (token) {
            headers.set("Authorization", `Bearer ${token}`);
        }

        if (
            !isFormData &&
            !headers.has("Content-Type")
        ) {
            headers.set(
                "Content-Type",
                "application/json"
            );
        }

        return headers;
    }

    // MAIN API REQUEST

    async function apiRequest(url, options = {}, retry = true) {

        if (
            typeof options !== "object" ||
            options === null ||
            Array.isArray(options)
        ) {
            throw new Error("Invalid API options.");
        }

        const {
            redirectOn401 = true,
            timeout = DEFAULT_TIMEOUT,
            ...requestOptions
        } = options;

        const method = (
            requestOptions.method || "GET"
        ).toUpperCase();

        const isFormData =
            typeof FormData !== "undefined" &&
            requestOptions.body instanceof FormData;

        const endpoint = /^https?:\/\//i.test(url)
            ? url
            : `${API_BASE}/${String(url).replace(/^\/+/, "")}`;

        const baseConfig = {
            ...requestOptions,
            method,
            credentials: "include",

            body: ["GET", "HEAD"].includes(method)
                ? undefined
                : requestOptions.body
        };

        if (DEBUG) {
            console.debug(
                `ProConnect API: ${method} ${endpoint}`
            );
        }

        // First request
        let result = await attempt(
            endpoint,
            {
                ...baseConfig,
                headers: buildHeaders(
                    getToken(),
                    requestOptions.headers,
                    isFormData
                )
            },
            timeout
        );

        // Refresh on 401
        if (
            result.response.status === 401 &&
            retry &&
            !isAuthRoute(endpoint)
        ) {

            let newToken;

            try {

                newToken = await refreshAccessToken();

            } catch (error) {

                if (error.code === "SESSION_EXPIRED") {

                    expireSession(redirectOn401);

                    throw new ApiError(
                        "Session expired. Please log in again.",
                        {
                            status: 401,
                            code: "SESSION_EXPIRED"
                        }
                    );
                }

                // Network/server error:
                // Keep current authentication information.
                throw error;
            }

            // Retry original request once
            result = await attempt(
                endpoint,
                {
                    ...baseConfig,
                    headers: buildHeaders(
                        newToken,
                        requestOptions.headers,
                        isFormData
                    )
                },
                timeout
            );
        }

        const {
            response,
            data
        } = result;

        // Unauthorized
        if (response.status === 401) {

    if (redirectOn401 && !isAuthRoute(endpoint)) {
        expireSession(true);
    }

    throw new ApiError(
        messageFrom(data) || "Unauthorized",
        {
            status: 401,
            code: "UNAUTHORIZED",
            data
        }
    );
}

        // Other HTTP errors
        if (!response.ok) {

            throw new ApiError(
                messageFrom(data) ||
                `Request failed: ${response.status}`,
                {
                    status: response.status,
                    code: "HTTP",
                    data
                }
            );
        }

        return data;
    }

    // ERROR MESSAGE HELPER

    function messageFrom(data) {

        if (!data || typeof data !== "object") {
            return "";
        }

        return data.message || data.error || "";
    }

    // BODY ENCODER

    function encodeBody(body) {

        if (body === undefined) {
            return undefined;
        }

        if (
            typeof FormData !== "undefined" &&
            body instanceof FormData
        ) {
            return body;
        }

        return JSON.stringify(body);
    }

    // API HELPERS

    function apiGet(url, options = {}) {

        return apiRequest(url, {
            ...options,
            method: "GET"
        });
    }

    function apiPost(url, body, options = {}) {

        return apiRequest(url, {
            ...options,
            method: "POST",
            body: encodeBody(body)
        });
    }

    function apiPut(url, body, options = {}) {

        return apiRequest(url, {
            ...options,
            method: "PUT",
            body: encodeBody(body)
        });
    }

    function apiDelete(url, options = {}) {

        return apiRequest(url, {
            ...options,
            method: "DELETE"
        });
    }

    // GLOBAL EXPORTS

    window.getToken = getToken;
    window.setToken = setToken;
    window.clearAuth = clearAuth;

    window.getApiBase = () => API_BASE;

    window.ApiError = ApiError;

    window.api = apiRequest;
    window.apiRequest = apiRequest;
    window.authFetch = apiRequest;

    window.apiGet = apiGet;
    window.apiPost = apiPost;
    window.apiPut = apiPut;
    window.apiDelete = apiDelete;

    if (DEBUG) {
        console.debug(
            "ProConnect API initialized:",
            API_BASE
        );
    }

})();