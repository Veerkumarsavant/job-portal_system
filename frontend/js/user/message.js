/* ================= SOCKET ================= */

const socket = io(API, {
  transports: ["websocket"],
  auth: {
    token: localStorage.getItem("accessToken")
  }
});

/* ================= GLOBAL STATE ================= */

let currentUser = null;
let activeChatUser = null;
let unreadCounts = {};

/* ================= INIT ================= */

async function init() {
  try {
    currentUser = await apiGet("/auth/me");

    if (!currentUser) return;

    // ✅ JOIN SOCKET ROOM (IMPORTANT)
    socket.emit("join", currentUser._id);

    loadConversations();

  } catch (err) {
    console.error("Init error:", err);
    window.location = "/auth/login.html";
  }
}

init();

/* ================= LOAD CONVERSATIONS ================= */

async function loadConversations() {
  const users = await apiGet("/users");

  const list = document.getElementById("conversationList");
  list.innerHTML = "";

  users.forEach(user => {
    if (user._id === currentUser._id) return;

    const div = document.createElement("div");
    div.className = "conversation-item";
    div.dataset.userid = user._id;

    div.innerHTML = `
      <div class="conversation-name">
        ${user.name}
        <span class="online-dot"></span>
      </div>
      <div class="conversation-preview">Click to chat</div>
      <span class="unread-badge" id="badge-${user._id}"></span>
    `;

    div.onclick = () => openChat(user);

    list.appendChild(div);
  });
  
}

/* ================= OPEN CHAT ================= */

async function openChat(user) {

  const currentUserId = currentUser._id;
  const chatUserId = user._id;

  /* ================= LEAVE PREVIOUS CHAT ================= */
  if (activeChatUser) {
    socket.emit("leaveChat", {
      userId: currentUserId,
      otherUserId: activeChatUser
    });
  }

  activeChatUser = chatUserId;

  document.getElementById("chatUser").innerText = user.name;

  const container = document.getElementById("messages");
  container.innerHTML = "";

  /* ================= CLEAR UNREAD ================= */
  clearUnread(chatUserId);

  /* ================= JOIN CHAT ================= */
  socket.emit("joinChat", {
    userId: currentUserId,
    otherUserId: chatUserId
  });

  /* ================= LOAD MESSAGES ================= */
  const messages = await apiGet(`/messages/${chatUserId}`);

  messages.forEach(msg => {
    appendMessage(
      msg.text,
      msg.sender._id === currentUserId ? "sent" : "received"
    );
  });
}
/* ================= SEND MESSAGE ================= */

async function sendMessage() {
  const input = document.getElementById("messageInput");
  const text = input.value.trim();

  if (!text || !activeChatUser) return;

  try {
    // ✅ ONLY API CALL (socket handled by backend)
    await apiPost(`/messages/${activeChatUser}`, {
      text: text
    });

    appendMessage(text, "sent");

    input.value = "";

  } catch (err) {
    console.error("Send error:", err);
  }
}

/* ================= RECEIVE MESSAGE ================= */

socket.on("receiveMessage", (msg) => {

  if (msg.sender === activeChatUser) {
    appendMessage(msg.text, "received");
  } else {
    unreadCounts[msg.sender] =
      (unreadCounts[msg.sender] || 0) + 1;

    updateBadge(msg.sender);
  }

});

/* ================= APPEND MESSAGE ================= */

function appendMessage(text, type) {
  const container = document.getElementById("messages");

  const msg = document.createElement("div");
  msg.className = `message ${type}`;

  msg.innerHTML = `
    <span>${text}</span>
    <small>${new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    })}</small>
  `;

  container.appendChild(msg);
  container.scrollTop = container.scrollHeight;
}

/* ================= EVENTS ================= */

document.getElementById("sendBtn").onclick = sendMessage;

document.getElementById("messageInput")
.addEventListener("keypress", e => {
  if (e.key === "Enter") sendMessage();
});

/* ================= UNREAD ================= */

function updateBadge(userId) {
  const badge = document.getElementById(`badge-${userId}`);
  if (!badge) return;

  badge.innerText = unreadCounts[userId];
  badge.style.display = "inline-block";
}

function clearUnread(userId) {
  unreadCounts[userId] = 0;

  const badge = document.getElementById(`badge-${userId}`);
  if (badge) badge.style.display = "none";
}

/* ================= ONLINE USERS ================= */

socket.on("onlineUsers", (users) => {
  document.querySelectorAll(".conversation-item")
  .forEach(item => {
    const id = item.dataset.userid;
    const dot = item.querySelector(".online-dot");

    dot.style.background =
      users.includes(id) ? "#1dbf73" : "#ccc";
  });
});

/* ================= TYPING ================= */

let typingTimeout;

const input = document.getElementById("messageInput");

input.addEventListener("input", () => {
  if (!activeChatUser) return;

  socket.emit("typing", { to: activeChatUser });

  clearTimeout(typingTimeout);

  typingTimeout = setTimeout(() => {
    socket.emit("stopTyping", { to: activeChatUser });
  }, 1500);
});

socket.on("userTyping", ({ from }) => {
  if (from === activeChatUser) {
    document.getElementById("typingIndicator").style.display = "block";
  }
});

socket.on("userStoppedTyping", () => {
  document.getElementById("typingIndicator").style.display = "none";
});

/* ================= SEARCH ================= */

document.getElementById("searchInput")
.addEventListener("input", function () {

  const value = this.value.toLowerCase();

  document.querySelectorAll(".conversation-item")
  .forEach(item => {
    const name = item.innerText.toLowerCase();

    item.style.display =
      name.includes(value) ? "block" : "none";
  });

});