
document.addEventListener("DOMContentLoaded", init);

let socket = null;
<<<<<<< HEAD
let retryingSocket = false;
=======
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2

async function init(){
  console.log("🔥 INIT STARTED");

  const token = localStorage.getItem("accessToken");
  if (!token) return redirectToLogin();

  await loadUser();
  initLogout();
  connectSocket();
  loadFeed();
}


function escapeHTML(str = "") {
  return str.replace(/[&<>"']/g, m => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[m]));
}

function redirectToLogin(){
  localStorage.removeItem("accessToken");
  window.location.replace("/auth/login.html");
}

async function apiGet(url){
  const token = localStorage.getItem("accessToken");

  try{
    const res = await fetch(`/api${url}`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if(res.status === 401) return null;
    return await res.json();

  }catch(err){
    console.error("GET ERROR:", err);
    return null;
  }
}

async function apiPost(url, body){
  const token = localStorage.getItem("accessToken");

  try{
    const options = {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` }
    };

    if(body instanceof FormData){
      options.body = body;
    } else {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }

    const res = await fetch(`/api${url}`, options);

    if(res.status === 401) return null;
    return await res.json();

  }catch(err){
    console.error("POST ERROR:", err);
    return null;
  }
}


function getImageUrl(
  path,
  fallback = "/images/default-avatar.png"
) {

  if (!path) {
    return fallback;
  }

  path = path.replace(/^\/+/, "");


  if (path.startsWith("http")) {
    return path;
  }


  if (path.startsWith("images/")) {
    return `/${path}`;
  }

  if (path.startsWith("uploads/")) {
    return `/${path}`;
  }

  if (path.startsWith("posts/")) {
    return `/uploads/${path}`;
  }


  if (path.startsWith("covers/")) {
    return `/uploads/${path}`;
  }

  if (path.startsWith("avatars/")) {
    return `/uploads/${path}`;
  }

  if (!path.includes("/")) {
    return `/uploads/posts/${path}`;
  }

  return `/uploads/${path}`;
}

<<<<<<< HEAD
async function loadUser() {
  const user = await apiGet("/auth/me");

  if (!user) {
    redirectToLogin();
    return;
  }

  const profileName = document.getElementById("profileName");
  const profileHeadline = document.getElementById("profileHeadline");
  const avatar = document.getElementById("profileAvatar");

  if (profileName) {
    profileName.textContent = user.name || "User";
  }

  if (profileHeadline) {
    profileHeadline.textContent =
      user.headline || "No headline added";
  }

=======
async function loadUser(){
  const user = await apiGet("/auth/me");
 // if(!user) return redirectToLogin();

  document.getElementById("profileName").innerText = user.name || "User";
  document.getElementById("profileHeadline").innerText = user.headline || "No headline added";

  const avatar = document.getElementById("profileAvatar");
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
  if (avatar && user.avatar) {
    avatar.src = getImageUrl(user.avatar);
  }
}

<<<<<<< HEAD

=======
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
function showNotification(msg) {
  const container = document.getElementById("notificationContainer");
  if (!container) return;

  const div = document.createElement("div");
  div.className = "notification";
  div.innerText = msg;

  container.appendChild(div);

  setTimeout(() => div.remove(), 3000);
}


window.addEventListener("beforeunload", () => {
  if (socket) socket.disconnect();
});

function updateNotificationBadge(count) {
  const badge = document.getElementById("notificationBadge");
  if (badge) badge.innerText = count;
}

<<<<<<< HEAD
function initLogout() {
  const logoutButtons = document.querySelectorAll(
    'button, a'
  );

  let count = 0;

  logoutButtons.forEach(button => {
    if (button.textContent.trim().toLowerCase() !== "logout") {
      return;
    }

    if (button.dataset.logoutInitialized === "true") {
      return;
    }

    button.dataset.logoutInitialized = "true";

    button.addEventListener("click", event => {
      event.preventDefault();
      localStorage.removeItem("accessToken");
      window.location.replace("/auth/login.html");
    });

    count++;
  });

  console.log(`Initialized ${count} logout button(s).`);
}



=======


function initLogout(){
  document.getElementById("logoutBtn").onclick = () => {
    localStorage.removeItem("accessToken");
    window.location.replace("/auth/login.html");
  };
}

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
function connectSocket() {
  const token = localStorage.getItem("accessToken");

  if (!token) {
    console.log("❌ No token, skipping socket");
    return;
  }

  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
  }

  socket = io(window.location.origin, {
    transports: ["websocket"],
    auth: { token }
  });

  socket.on("connect", () => {
    console.log("✅ Socket connected:", socket.id);
  });

  socket.on("connect_error", (err) => {
    console.error("❌ Socket error:", err.message);

    if (err.message === "Auth error" && !retryingSocket) {
      retryingSocket = true;

      const newToken = localStorage.getItem("accessToken");

      if (!newToken) {
        redirectToLogin();
        return;
      }

      socket.auth = { token: newToken };

      setTimeout(() => {
        socket.connect();
        retryingSocket = false;
      }, 1000);
    }
  });

  socket.on("newPost", (post) => {
    renderPost(post, true);
  });

  socket.on("notification", (data) => {
    showNotification(data.message);

    const badge = document.getElementById("notificationBadge");
    const current = Number(badge?.innerText || 0);
    updateNotificationBadge(current + 1);
  });

  socket.on("postReactionUpdate", (post) => {
    updatePostUI(post);
  });
}

document.getElementById("postImage")?.addEventListener("change", e => {
  const file = e.target.files[0];
  if(!file) return;

  document.getElementById("imagePreview").innerHTML =
    `<img src="${URL.createObjectURL(file)}" width="100%">`;
});

document.getElementById("publishPost").onclick = async () => {

  const content = document.getElementById("postContent").value.trim();
  const image = document.getElementById("postImage").files[0];

  if(!content && !image){
    return alert("Post cannot be empty");
  }

  const formData = new FormData();
  if(content) formData.append("content", content);
  if(image) formData.append("image", image);

  const post = await apiPost("/posts", formData);
  if(!post) return redirectToLogin();

  document.getElementById("postContent").value = "";
  document.getElementById("postImage").value = "";
  document.getElementById("imagePreview").innerHTML = "";

  renderPost(post, true);
};


async function loadFeed() {
  console.log("📡 Loading feed...");

  const container = document.getElementById("feedPosts");
  const empty = document.getElementById("emptyFeed");
  container.innerHTML = `
    <div class="skeleton skeleton-post"></div>
    <div class="skeleton skeleton-post"></div>
    <div class="skeleton skeleton-post"></div>
  `;

  const posts = await apiGet("/posts/feed");

  if (!posts) return redirectToLogin();

  container.innerHTML = "";

  if (posts.length === 0) {
    if (empty) empty.classList.remove("hidden");
    return;
  }

  if (empty) empty.classList.add("hidden");

  posts.forEach(post => renderPost(post));
}


function renderPost(post, prepend=false){

  if (document.getElementById(`post-${post._id}`)) return;

  const div = document.createElement("div");
  div.className = "post-card";
  div.id = `post-${post._id}`;

  div.innerHTML = `
    <strong>${post.author?.name || "User"}</strong>
    <p>${escapeHTML(post.content || "")}</p>

    ${post.image ? `
      <img 
        src="${getImageUrl(post.image)}" 
        width="100%" 
        class="post-image"
        onclick="openImage(this.src)"
      >
    ` : ""}

    <button 
      class="like-btn"
      id="like-btn-${post._id}"
    >
      👍 <span id="likes-${post._id}">
        ${post.likes?.length || 0}
      </span>
    </button>
  `;

  const btn = div.querySelector(`#like-btn-${post._id}`);
  btn.onclick = () => likePost(post._id);

  const container = document.getElementById("feedPosts");
  prepend ? container.prepend(div) : container.appendChild(div);
}

function openImage(src){
  const overlay = document.createElement("div");

  overlay.style = `
    position:fixed;
    top:0;left:0;
    width:100%;height:100%;
    background:rgba(0,0,0,0.8);
    display:flex;
    justify-content:center;
    align-items:center;
    z-index:999;
  `;

  overlay.innerHTML = `
    <img src="${src}" style="max-width:90%; max-height:90%; border-radius:10px;">
  `;

  overlay.onclick = () => overlay.remove();

  document.body.appendChild(overlay);
}

function updatePostUI(post){
  const btn = document.getElementById(`like-btn-${post._id}`);
  const countEl = document.getElementById(`likes-${post._id}`);
  if (!btn || !countEl) return;
  if (btn.dataset.localUpdate === "true") {
    btn.dataset.localUpdate = "false";
    return;
  }
  countEl.innerText = post.likes.length;
  btn.classList.add("liked");
  setTimeout(() => btn.classList.remove("liked"), 300);
}

async function likePost(postId) {
  const btn = document.getElementById(`like-btn-${postId}`);
  const countEl = document.getElementById(`likes-${postId}`);

  if (!btn || !countEl) return;
  if (btn.dataset.loading === "true") return;

  btn.dataset.loading = "true";
  btn.dataset.localUpdate = "true";
  btn.disabled = true;

  const current = Number(countEl.innerText || 0);

  // ⚡ Optimistic UI
  countEl.innerText = current + 1;
  btn.classList.add("liked");

  setTimeout(() => btn.classList.remove("liked"), 300);

  try {
    const res = await apiPost(`/posts/${postId}/like`);

    if (!res) {
      // rollback only if still optimistic
      if (Number(countEl.innerText) === current + 1) {
        countEl.innerText = current;
      }
      redirectToLogin();
      return;
    }

    countEl.innerText = res.likes.length;

  } catch (err) {
    console.error("Like error:", err);

    if (Number(countEl.innerText) === current + 1) {
      countEl.innerText = current;
    }

  } finally {
    btn.dataset.loading = "false";
    btn.disabled = false;
  }
}