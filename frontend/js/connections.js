console.log("🚀 connections.js loaded");

let socket = null;
let currentUser = null;

/* ================= AUTH ================= */

function redirectToLogin() {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("user");
  window.location.replace("/auth/login.html");
}

async function requireAuth() {
  const token = localStorage.getItem("accessToken");

  if (!token) {
    redirectToLogin();
    return null;
  }

  try {
    const res = await fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (res.status === 401) {
      redirectToLogin();
      return null;
    }

    const user = await res.json();
    localStorage.setItem("user", JSON.stringify(user));
    return user;

  } catch (err) {
    console.error("❌ Auth error:", err.message);
    redirectToLogin();
    return null;
  }
}

/* ================= INIT ================= */

document.addEventListener("DOMContentLoaded", async () => {
  const user = await requireAuth();
  if (!user) return;

  currentUser = user;

  console.log("✅ Authenticated:", user._id);

  setupSocket();
  setupSearch();

  await Promise.all([
    loadRequests(),
    loadConnections(),
    loadSuggestions()
  ]);
});

/* ================= SOCKET ================= */

function setupSocket() {
  if (socket) return;

  socket = io("http://localhost:5000", {
    auth: {
      token: localStorage.getItem("accessToken")
    },
    transports: ["websocket"]
  });

  socket.on("connect", () => {
    updateStatus("online");
    console.log("✅ SOCKET CONNECTED:", socket.id);

    // resync after reconnect
    loadRequests();
    loadConnections();
    loadSuggestions();
  });

  socket.on("disconnect", () => {
    updateStatus("offline");
  });

  socket.on("connect_error", (err) => {
    updateStatus("offline");
    console.error("❌ SOCKET ERROR:", err.message);
  });

  socket.on("connectionRequest", (data) => {
    if (document.querySelector(`[data-id="${data._id}"]`)) return;
    addRequestToUI(data);
  });

  socket.on("connectionAccepted", (data) => {
    document.querySelector(`[data-id="${data._id}"]`)?.remove();
    updatePendingEmpty();
    loadConnections();
  });

  socket.on("connectionRejected", (data) => {
    document.querySelector(`[data-id="${data._id}"]`)?.remove();
    updatePendingEmpty();
    loadRequests();
  });

  socket.on("newSuggestion", () => {
    loadSuggestions();
  });
}

/* ================= STATUS ================= */

function updateStatus(state) {
  const el = document.getElementById("socketStatus");
  if (!el) return;

  const isOnline = state === "online";

  el.textContent = isOnline ? "● Connected" : "● Disconnected";
  el.classList.remove("online", "offline");
  el.classList.add(isOnline ? "online" : "offline");
}

/* ================= SEARCH ================= */

function setupSearch() {
  const input = document.getElementById("connectionSearch");
  if (!input) return;

  input.addEventListener("input", debounce((e) => {
    const value = e.target.value.toLowerCase();

    const cards = document.querySelectorAll(".connection-card");

    cards.forEach(card => {
      const text =
        card.dataset.search ||
        card.innerText.toLowerCase();

      card.style.display = text.includes(value) ? "flex" : "none";
    });

  }, 300));
}

/* ================= REQUESTS ================= */

async function loadRequests() {
  try {
    const requests = await apiGet("/connections/requests");

    const container = document.getElementById("requestsList");
    const empty = document.getElementById("pendingEmpty");

    if (!container) return;

    container.replaceChildren();

    if (!Array.isArray(requests) || requests.length === 0) {
      if (empty) empty.style.display = "block";
      return;
    }

    empty.style.display = "none";

    requests.forEach(req => {
      container.appendChild(createRequestCard(req));
    });

  } catch (err) {
    console.error("Load requests error:", err);
  }
}

async function loadConnections() {
  const container = document.getElementById("acceptedList");
  const empty = document.getElementById("acceptedEmpty");
  const loader = document.getElementById("connectionsLoader");

  if (!container) return;

  // 🔄 Reset UI
  container.innerHTML = "";
  if (empty) empty.style.display = "none";
  if (loader) loader.style.display = "block";

  try {
    const users = await apiGet("/connections");

    // ✅ Hide loader after fetch
    if (loader) loader.style.display = "none";

    // 📭 Empty state
    if (!Array.isArray(users) || users.length === 0) {
      if (empty) empty.style.display = "block";
      return;
    }

    // 📌 Render connections
    const fragment = document.createDocumentFragment();

    users.forEach(u => {
      const div = document.createElement("div");
      div.className = "connection-card";
      div.dataset.search = `${u.name} ${u.headline || ""}`.toLowerCase();

      div.innerHTML = `
        <img class="avatar" src="${u.avatar || "/images/default-avatar.png"}">
        <div>
          <h4>${u.name}</h4>
          <p>${u.headline || ""}</p>
        </div>
      `;

      fragment.appendChild(div);
    });

    container.appendChild(fragment);

  } catch (err) {
    console.error("Load connections error:", err);

    if (loader) loader.style.display = "none";
    if (empty) empty.style.display = "block";
  }
}


async function loadSuggestions() {
  const container = document.getElementById("suggestions");
  const empty = document.getElementById("suggestionsEmpty");

  if (!container) return;

  container.replaceChildren();

  try {
    const raw = await apiGet("/connections/people-you-may-know") || [];

    const users = Array.isArray(raw)
      ? raw.filter(u => u._id !== currentUser?._id)
      : [];

    if (!users.length) {
      if (empty) empty.style.display = "block";
      return;
    }

    empty.style.display = "none";

    users.forEach(u => {
      const div = document.createElement("div");
      div.className = "connection-card";

      div.innerHTML = `
        <img class="avatar" src="${u.avatar || "/images/default-avatar.png"}">
        <div>
          <h4>${u.name}</h4>
          <p>${u.headline || ""}</p>
          <small>${u.mutualCount || 0} mutual connections</small>
        </div>
        <button class="connect-btn">Connect</button>
      `;

      const btn = div.querySelector(".connect-btn");

      btn.addEventListener("click", async () => {
        btn.disabled = true;
        btn.textContent = "Sending...";
        await sendRequest(u._id);
      });

      container.appendChild(div);
    });

  } catch (err) {
    console.error("Suggestions error:", err);
  }
}

/* ================= UI HELPERS ================= */

function createRequestCard(req) {
  const div = document.createElement("div");
  div.className = "connection-card";
  div.dataset.id = req._id;

  div.innerHTML = `
    <img class="avatar" src="${req.sender.avatar || "/images/default-avatar.png"}">
    <div>
      <h4>${req.sender.name}</h4>
      <p>${req.sender.headline || ""}</p>
    </div>
    <div class="actions">
      <button class="accept-btn">Accept</button>
      <button class="reject-btn">Reject</button>
    </div>
  `;

  div.querySelector(".accept-btn")
    .addEventListener("click", () => accept(req._id));

  div.querySelector(".reject-btn")
    .addEventListener("click", () => reject(req._id));

  return div;
}

function addRequestToUI(req) {
  if (document.querySelector(`[data-id="${req._id}"]`)) return;

  const container = document.getElementById("requestsList");
  container?.prepend(createRequestCard(req));

  updatePendingEmpty();
}

function updatePendingEmpty() {
  const container = document.getElementById("requestsList");
  const empty = document.getElementById("pendingEmpty");

  if (!container || !empty) return;

  empty.style.display =
    container.children.length === 0 ? "block" : "none";
}

/* ================= ACTIONS ================= */

async function accept(id) {
  const card = document.querySelector(`[data-id="${id}"]`);
  if (!card) return;

  card.querySelectorAll("button").forEach(b => b.disabled = true);
  card.remove();
  updatePendingEmpty();

  try {
    await apiPost(`/connections/accept/${id}`);
    loadConnections();
  } catch (err) {
    console.error(err);
    loadRequests();
  }
}

async function reject(id) {
  const card = document.querySelector(`[data-id="${id}"]`);
  if (!card) return;

  card.remove();
  updatePendingEmpty();

  try {
    await apiPost(`/connections/reject/${id}`);
  } catch (err) {
    console.error(err);
    loadRequests();
  }
}

async function sendRequest(userId) {
  try {
    await apiPost(`/connections/request/${userId}`);
    loadSuggestions();
  } catch (err) {
    console.error(err);
  }
}

/* ================= UTILS ================= */

function debounce(fn, delay = 300) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), delay);
  };
}

window.addEventListener("beforeunload", () => {
  socket?.disconnect();
});