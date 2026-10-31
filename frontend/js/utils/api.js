const API_BASE = window.API || "http://localhost:5000/api";

function getToken() {
  return localStorage.getItem("accessToken");
}

function setToken(token) {
  localStorage.setItem("accessToken", token);
}

function clearAuth() {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("user");
}


async function api(url, options = {}) {
  const token = getToken();

  const method = typeof options.method === "string"
    ? options.method
    : "GET";

  const isFormData = options.body instanceof FormData;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  const config = {
    method,
    signal: controller.signal,
    credentials: "include",

    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      "Cache-Control": "no-cache",
      "Pragma": "no-cache",

      ...(!isFormData && options.body && {
        "Content-Type": "application/json"
      }),

      ...(options.headers || {})
    },

    body: options.body
  };

  console.log(`📡 API: ${method} ${url}`);

  try {
    const res = await fetch(`${API_BASE}${url}`, config);
    clearTimeout(timeout);

    if (res.status === 401) {
      console.warn("🔒 Unauthorized → redirect login");

      clearAuth();
      window.location.href = "/auth/login.html";
      return;
    }

    let data = null;
    try {
      data = await res.json();
    } catch {
      // no JSON response
    }

    if (!res.ok) {
      console.error("❌ API ERROR:", {
        status: res.status,
        data
      });

      throw new Error(data?.message || `Error ${res.status}`);
    }

    return data;

  } catch (err) {
    clearTimeout(timeout);

    if (err.name === "AbortError") {
      console.error("⏱ Request timeout");
      throw new Error("Request timeout");
    }

    console.error("❌ Network/API error:", err.message);
    throw err;
  }
}


function apiGet(url) {
  return api(url, { method: "GET" });
}

function apiPost(url, body) {
  return api(url, {
    method: "POST",
    body: body instanceof FormData ? body : JSON.stringify(body)
  });
}

function apiPut(url, body) {
  return api(url, {
    method: "PUT",
    body: JSON.stringify(body)
  });
}

function apiDelete(url) {
  return api(url, { method: "DELETE" });
}


// =====================================
// GLOBAL API EXPORTS
// =====================================

window.api = api;


window.authFetch = api;

window.apiGet = apiGet;
window.apiPost = apiPost;
window.apiPut = apiPut;
window.apiDelete = apiDelete;

window.setToken = setToken;
window.clearAuth = clearAuth;

console.log("✅ ProConnect API initialized:", API_BASE);