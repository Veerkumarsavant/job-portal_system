/* utils/api.js
   Same globals and signatures as before (apiGet/apiPost/apiPut/apiDelete/apiRequest,
   getToken/setToken/clearAuth, api, authFetch), so no caller has to change.

   What is different:
   - Errors are `ApiError` with `.status`, `.code` and `.data`.
       code: "NETWORK" | "TIMEOUT" | "SESSION_EXPIRED" | "UNAUTHORIZED" | "HTTP"
   - A network blip while refreshing the token no longer logs the user out.
   - A 401 from /auth/login keeps the server's message and does NOT reload the login page.
   - The timeout covers reading the response body, not just the headers.
   - Dispatches "proconnect:token-refreshed" and "proconnect:session-expired" events.
   - Quiet by default. Set PROCONNECT_CONFIG.DEBUG = true to log requests. */
(function () {
  "use strict";

  if (window.PROCONNECT_API_INITIALIZED) return;
  window.PROCONNECT_API_INITIALIZED = true;

  const API_BASE =
    window.PROCONNECT_CONFIG?.API_BASE_URL ||
    window.API ||
    `${window.location.origin}/api`;

  const DEBUG = Boolean(window.PROCONNECT_CONFIG?.DEBUG);
  const DEFAULT_TIMEOUT = 15000;
  const AUTH_ROUTES = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"];

  let refreshPromise = null;

  class ApiError extends Error {
    constructor(message, { status = 0, code = "HTTP", data = null } = {}) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
      this.data = data;
    }
  }

  /* ---------- token storage ---------- */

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

  const isAuthRoute = (url) => AUTH_ROUTES.some((route) => url.startsWith(route));

  function redirectToLogin() {
    // Never reload the login page from the login page.
    if (!window.location.pathname.startsWith("/auth/")) {
      window.location.replace("/auth/login.html");
    }
  }

  function expireSession(redirect) {
    clearAuth();
    window.dispatchEvent(new CustomEvent("proconnect:session-expired"));
    if (redirect) redirectToLogin();
  }

  /* ---------- token refresh (one shared request for all callers) ---------- */

  async function refreshAccessToken() {
    if (!refreshPromise) {
      refreshPromise = (async () => {
        let response;
        try {
          response = await fetch(`${API_BASE}/auth/refresh`, {
            method: "POST",
            credentials: "include",
          });
        } catch {
          // Offline or server unreachable: the session may still be perfectly valid.
          throw new ApiError("Network error while refreshing your session.", { code: "NETWORK" });
        }

        if (!response.ok) {
          // Only 401/403 mean "the refresh token is dead". A 5xx is a server problem.
          const expired = response.status === 401 || response.status === 403;
          throw new ApiError("Refresh token expired", {
            status: response.status,
            code: expired ? "SESSION_EXPIRED" : "HTTP",
          });
        }

        const data = await response.json().catch(() => ({}));
        if (!data.accessToken) {
          throw new ApiError("Access token missing", { code: "SESSION_EXPIRED" });
        }

        setToken(data.accessToken);
        window.dispatchEvent(
          new CustomEvent("proconnect:token-refreshed", { detail: { token: data.accessToken } }),
        );
        return data.accessToken;
      })().finally(() => {
        refreshPromise = null;
      });
    }
    return refreshPromise;
  }

  /* ---------- one request attempt ---------- */

  async function readBody(response) {
    if (response.status === 204) return {};
    const type = response.headers.get("content-type") || "";
    return type.includes("application/json")
      ? response.json().catch(() => null)
      : response.text();
  }

  // The timer stays armed until the BODY is read, so a stalled download also times out.
  async function attempt(endpoint, config, timeout) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(endpoint, { ...config, signal: controller.signal });
      const data = await readBody(response);
      return { response, data };
    } catch (error) {
      if (error.name === "AbortError") throw new ApiError("Request timeout", { code: "TIMEOUT" });
      throw new ApiError("Network error. Check your connection.", { code: "NETWORK" });
    } finally {
      clearTimeout(timer);
    }
  }

  const messageFrom = (data) =>
    (data && typeof data === "object" && (data.message || data.error)) || "";

  /* ---------- public request function ---------- */

  async function apiRequest(url, options = {}, retry = true) {
    if (typeof options !== "object" || options === null || Array.isArray(options)) {
      throw new Error("Invalid API options");
    }

    const { redirectOn401 = true, timeout = DEFAULT_TIMEOUT, ...requestOptions } = options;

    const method = (requestOptions.method || "GET").toUpperCase();
    const isFormData = typeof FormData !== "undefined" && requestOptions.body instanceof FormData;

    const buildHeaders = (token) => {
      const headers = {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(requestOptions.headers || {}),
      };
      if (!isFormData && requestOptions.body && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
      }
      return headers;
    };

    const endpoint = `${API_BASE}${url}`;
    const baseConfig = {
      ...requestOptions,
      method,
      credentials: "include",
      body: ["GET", "HEAD"].includes(method) ? undefined : requestOptions.body,
    };

    if (DEBUG) console.debug(`API ${method} ${url}`);

    let result = await attempt(endpoint, { ...baseConfig, headers: buildHeaders(getToken()) }, timeout);

    // Access token expired: refresh once, then retry once.
    if (result.response.status === 401 && retry && !isAuthRoute(url)) {
      let newToken;
      try {
        newToken = await refreshAccessToken();
      } catch (error) {
        if (error.code === "SESSION_EXPIRED") {
          expireSession(redirectOn401);
          throw new ApiError("Session expired. Please log in again.", {
            status: 401,
            code: "SESSION_EXPIRED",
          });
        }
        throw error;                       // network/server trouble: keep the session, let the caller decide
      }
      result = await attempt(endpoint, { ...baseConfig, headers: buildHeaders(newToken) }, timeout);
    }

    const { response, data } = result;

    if (response.status === 401) {
      // A 401 from /auth/login means "wrong password", not "session expired".
      if (redirectOn401 && !isAuthRoute(url)) {
        clearAuth();
        redirectToLogin();
      }
      throw new ApiError(messageFrom(data) || "Unauthorized", {
        status: 401,
        code: "UNAUTHORIZED",
        data,
      });
    }

    if (!response.ok) {
      throw new ApiError(messageFrom(data) || `Request failed: ${response.status}`, {
        status: response.status,
        data,
      });
    }

    return data;
  }

  /* ---------- helpers ---------- */

  const encodeBody = (body) =>
    body === undefined || body instanceof FormData ? body : JSON.stringify(body);

  const apiGet = (url, options = {}) => apiRequest(url, { ...options, method: "GET" });
  const apiPost = (url, body, options = {}) =>
    apiRequest(url, { ...options, method: "POST", body: encodeBody(body) });
  const apiPut = (url, body, options = {}) =>
    apiRequest(url, { ...options, method: "PUT", body: encodeBody(body) });
  const apiDelete = (url, options = {}) => apiRequest(url, { ...options, method: "DELETE" });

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

  if (DEBUG) console.debug("ProConnect API initialized:", API_BASE);
})();