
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

//const API_BASE = window.API || "http://localhost:5000/api";
//const API_BASE = window.API || `${window.location.origin}/api`;
const API_BASE_URL = window.API || `${window.location.origin}/api`;
let refreshPromise = null;

async function api(url, options = {}) {
  let token = getToken();

  const isFormData = options.body instanceof FormData;

  let config = {
    method: options.method || "GET",
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(!isFormData && options.body && {
        "Content-Type": "application/json"
      }),
      ...(options.headers || {})
    },
    body: options.body,
    credentials: "include"
  };

  let res = await fetch(`${API_BASE_URL}${url}`, config);


if (res.status === 401) {
  try {
    if (!refreshPromise) {
      refreshPromise = fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include"
      })
        .then(r => {
          if (!r.ok) throw new Error("Refresh failed");
          return r.json();
        })
        .then(data => {
          const newToken = data.accessToken;

          setToken(newToken);
          return newToken;
        })
        .finally(() => {
          refreshPromise = null;
        });
    }

    const newToken = await refreshPromise;

    config.headers = {
  ...(config.headers || {}),
  Authorization: `Bearer ${newToken}`
};

    res = await fetch(`${API_BASE_URL}${url}`, config);

    if (res.status === 401) {
      clearAuth();
      window.location.href = "/auth/login.html";
      throw new Error("Unauthorized after refresh");
    }

  } catch (err) {
    console.error("Session expired");
    clearAuth();
    window.location.href = "/auth/login.html";
    throw err;
  }
}

let data = null;
const isJSON = res.headers.get("content-type")?.includes("application/json");

if (res.status !== 204 && isJSON) {
  try {
    data = await res.json();
  } catch {
    data = null;
  }
}

  if (!res.ok) {
    throw new Error(data?.message || "API Error");
  }

  return data;
}


function apiPut(url, body) {
  return api(url, {
    method: "PUT",
    body: JSON.stringify(body)
  });
}

function apiDelete(url) {
  return api(url, {
    method: "DELETE"
  });
}


function apiGet(url) {
  return api(url, {
    method: "GET"
  });
}

function apiPost(url, body) {
  const options = {
    method: "POST"
  };

  if (body instanceof FormData) {
    options.body = body;
  } else if (body !== undefined) {
    options.body = JSON.stringify(body);
  }

  return api(url, options);
}




window.getToken = getToken;
window.setToken = setToken;
window.clearAuth = clearAuth;

window.api = api;
window.apiGet = apiGet;
window.apiPost = apiPost;
window.apiPut = apiPut;
window.apiDelete = apiDelete;