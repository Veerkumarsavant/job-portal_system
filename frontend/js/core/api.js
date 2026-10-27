/* ================= BASE ================= */

const API_BASE = "/api";

/* ================= TOKEN ================= */

function getToken() {
  return localStorage.getItem("accessToken");
}

/* ================= CORE REQUEST ================= */

async function apiRequest(url, options = {}, retry = true) {

  if (typeof options !== "object" || Array.isArray(options)) {
    throw new Error("Invalid options passed to apiRequest");
  }

  const token = getToken();
  const isFormData = options.body instanceof FormData;

  const method =
    typeof options.method === "string"
      ? options.method.toUpperCase()
      : "GET";

  const headers = {
    ...(token && { Authorization: `Bearer ${token}` }),
    ...(options.headers || {})
  };

  if (!isFormData && options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const config = {
    method,
    headers,
    body: method === "GET" ? undefined : options.body,
    credentials: "include"
  };

  let res = await fetch(API_BASE + url, config);

  /* 🔁 REFRESH FLOW */
  if (res.status === 401 && retry) {
    try {
      const refreshRes = await fetch(API_BASE + "/auth/refresh", {
        method: "POST",
        credentials: "include"
      });

      if (!refreshRes.ok) throw new Error("Refresh failed");

      const data = await refreshRes.json();
      localStorage.setItem("accessToken", data.accessToken);

      return apiRequest(url, options, false);

    } catch (err) {
      console.error("Session expired");
      localStorage.removeItem("accessToken");
      window.location.href = "/auth/login.html";
      throw err;
    }
  }

  if (!res.ok) {
    let err;
    try {
      err = await res.json();
    } catch {
      err = { message: "Request failed" };
    }
    throw new Error(err.message || "Error");
  }

  try {
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

async function authFetch(
  url,
  options = {}
) {

  const token = getToken();

  return fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`
    }
  });
}

async function requireAuth() {

  const token =
    localStorage.getItem("accessToken");

  if (!token) {
    window.location.href =
      "/auth/login.html";

    return null;
  }

  try {

    return await apiGet("/auth/me");

  } catch {

    localStorage.removeItem(
      "accessToken"
    );

    window.location.href =
      "/auth/login.html";

    return null;
  }
}
function clearAuth() {

  localStorage.removeItem(
    "accessToken"
  );

  localStorage.removeItem(
    "user"
  );
}



const apiGet = (url) => apiRequest(url);

const apiPost = (url, data) =>
  apiRequest(url, {
    method: "POST",
    body: data instanceof FormData ? data : JSON.stringify(data)
  });

const apiPut = (url, data) =>
  apiRequest(url, {
    method: "PUT",
    body: JSON.stringify(data)
  });

const apiDelete = (url) =>
  apiRequest(url, {
    method: "DELETE"
  });

  window.apiGet = apiGet;
<<<<<<< HEAD
window.api = apiRequest;
=======
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
window.apiPost = apiPost;
window.apiPut = apiPut;
window.apiDelete = apiDelete;
window.authFetch = authFetch;
window.requireAuth = requireAuth;
window.clearAuth = clearAuth;