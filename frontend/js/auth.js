function getToken() {
return localStorage.getItem("accessToken");
}

function setToken(token) {
if (token) {
localStorage.setItem("accessToken", token);
}
}

function clearAuth() {
localStorage.removeItem("accessToken");
localStorage.removeItem("user");
}

const API_BASE_URL = window.API || `${window.location.origin}/api`;

let refreshPromise = null;

async function api(url, options = {}) {

const token = getToken();

const isFormData =typeof FormData !== "undefined" &&options.body instanceof FormData;

const config = {
    method: options.method || "GET",

    headers: {
        ...(token && {
            Authorization: `Bearer ${token}`
        }),

        ...(!isFormData && options.body && {
            "Content-Type": "application/json"
        }),

        ...(options.headers || {})
    },

    body: options.body,
    credentials: "include"
};

let res = await fetch(`${API_BASE_URL}${url}`, config);

if (
    res.status === 401 &&
    !url.includes("/auth/refresh") &&
    !url.includes("/auth/login") &&
    !url.includes("/auth/register") &&
    !url.includes("/auth/verify-otp") &&
    !url.includes("/auth/2fa/verify-login")
) {

    try {

        if (!refreshPromise) {

            refreshPromise = fetch(
                `${API_BASE_URL}/auth/refresh`,
                {
                    method: "POST",
                    credentials: "include"
                }
            )
                .then(async response => {
                    if (!response.ok) {
                        throw new Error("Refresh failed");
                    }
                    return response.json();

                })
                .then(data => {
                    if (!data.accessToken) {
                        throw new Error("New access token missing");
                    }

                    setToken(data.accessToken);
                    return data.accessToken;

                })
                .finally(() => {
                    refreshPromise = null;
                });

        }

        const newToken = await refreshPromise;

        config.headers = {
            ...config.headers,
            Authorization: `Bearer ${newToken}`
        };

        res = await fetch(`${API_BASE_URL}${url}`, config);

        if (res.status === 401) {
            clearAuth();
            window.location.href = "/auth/login.html";
            throw new Error("Session expired");
        }

    } catch (err) {
        console.error("Session refresh failed:", err.message);
        clearAuth();
        window.location.href = "/auth/login.html";
        throw err;

    }
}

let data = null;

const isJSON = res.headers
    .get("content-type")
    ?.includes("application/json");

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

function apiGet(url) {
return api(url, {
method: "GET"
});
}

function apiPost(url, body) {


const options = {
    method: "POST"
};

if (
    typeof FormData !== "undefined" &&
    body instanceof FormData
) {
    options.body = body;

} else if (body !== undefined) {
    options.body = JSON.stringify(body);
}

return api(url, options);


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

window.getToken = getToken;
window.setToken = setToken;
window.clearAuth = clearAuth;
window.api = api;
window.apiGet = apiGet;
window.apiPost = apiPost;
window.apiPut = apiPut;
window.apiDelete = apiDelete;