
if (!window.socket) {
  window.socket = io(window.location.origin, {
    transports: ["websocket"],
    withCredentials: true,

    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,

    auth: {
      token: localStorage.getItem("accessToken")
    }
  });
}

const socket = window.socket;

socket.on("connect", () => {
  console.log("✅ Socket connected:", socket.id);
});

socket.on("connect_error", (err) => {
  console.error("❌ Socket error:", err.message);
});

socket.on("disconnect", (reason) => {
  console.warn("⚠️ Socket disconnected:", reason);
});

socket.off("newPost");

socket.on("newPost", () => {

  clearTimeout(feedReloadTimeout);

  feedReloadTimeout = setTimeout(() => {
    loadFeed();
  }, 1000);

});

window.addEventListener("beforeunload", () => {
  if (socket.connected) {
    socket.disconnect();
  }
});


socket.on("postReactionUpdate", (post) => {
  const btn = document.querySelector(
    `[data-post-id="${post._id}"] .like-btn`
  );

  if (btn) {
    btn.innerText = `👍 ${post.likes.length}`;
  }
});

let isRefreshingSocket = false;

function refreshSocketAuth() {
  if (isRefreshingSocket) return;
  isRefreshingSocket = true;

  socket.auth = { token: localStorage.getItem("accessToken") };

  if (socket.connected) {
    socket.disconnect();
  }

  if (!socket.connected) {
  socket.connect();
}

 socket.once("connect", () => {
  isRefreshingSocket = false;
});

socket.once("connect_error", () => {
  isRefreshingSocket = false;
});
}


let lastFeedHash = "";

function hashPosts(posts) {
  let hash = 0;

  const sorted = posts.slice().sort((a, b) =>
    String(a._id).localeCompare(String(b._id))
  );

  for (const p of sorted) {
    const str =
      p._id +
      (p.likes?.length || 0) +
      (p.content || "") +
      (p.image || "");

    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i);
      hash |= 0;
    }
  }

  return hash;
}

function escapeHTML(str = "") {
  return str.replace(/[&<>"']/g, m => ({
    "&":"&amp;",
    "<":"&lt;",
    ">":"&gt;",
    '"':"&quot;",
    "'":"&#39;"
  }[m]));
}

let CURRENT_USER = null;

document.addEventListener("DOMContentLoaded", async () => {
  try {
    await requireAuth();
    await initProfilePage();
  } catch (err) {
    console.error(err);
    window.location = "/auth/login.html";
  }
});

const $ = (id) => document.getElementById(id);


async function initProfilePage() {
  CURRENT_USER = await apiGet("/auth/me");
  if (!CURRENT_USER) return;

  const profileId = getProfileIdFromURL() || CURRENT_USER._id;

  if (socket.connected) {
    socket.emit("joinProfile", CURRENT_USER._id);
  } else {
    socket.once("connect", () => {
      socket.emit("joinProfile", CURRENT_USER._id);
    });
  }

  if (profileId !== CURRENT_USER._id) {
    await trackProfileVisit(profileId);
  }

  await Promise.all([
    loadProfile(profileId),
    loadFeed()
  ]);

  setupVisitorListener();
  loadSuggestedUsers();
  loadVisitors();
}

function setupVisitorListener() {
  if (socket._visitorBound) return;

  const bind = () => {
    socket.off("newVisitor", handleNewVisitor);
    socket.on("newVisitor", handleNewVisitor);
  };

  if (socket.connected) {
    bind();
  } else {
    socket.once("connect", bind);
  }

  socket._visitorBound = true;
}

function getProfileIdFromURL() {
  return new URLSearchParams(window.location.search).get("id");
}

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value || "";
}


function getImageUrl(
  path,
  fallback = "/images/default-cover.jpg"
) {

  if (!path) {
    return fallback;
  }

  if (path.startsWith("http")) {
    return path;
  }

  if (
    path.startsWith("/uploads") ||
    path.startsWith("/images")
  ) {
    return window.location.origin + path;
  }

  return window.location.origin + "/uploads/" + path;
}




async function loadProfile(profileId) {

  try {

    const user =
      profileId && profileId !== CURRENT_USER._id
        ? await apiGet(`/users/${profileId}`)
        : CURRENT_USER;

    if (!user) return;

    setText("name", user.name);
    setText("headline", user.headline);
    setText("location", user.location);
    setText("about", user.about);
    setText("email", user.email || "Not added");
    setText("phone", user.phone || "Not added");
    setText("address", user.address || "Not added");

    // ✅ Profile image
    const profileImg = $("profile-img");

    profileImg.onerror = function () {
      this.onerror = null;
      this.src = "/images/default-avatar.png";
    };

    profileImg.src = getImageUrl(
      user.avatar,
      "/images/default-avatar.png"
    );

    // ✅ Cover image
    const coverImg = $("cover-img");

    coverImg.onerror = function () {
      this.onerror = null;
      this.src = "/images/default-cover.jpg";
    };

    coverImg.src = getImageUrl(
      user.cover,
      "/images/default-cover.jpg"
    );

    setText("connectionCount",user.connections?.length || 0);

    if ($("visitorCount")) {
      setText(
        "visitorCount",
        user.visitors?.length || 0
      );
    }

    // ✅ Resume
    const resumeLink = $("resumeLink");

    if (user.resume) {

      resumeLink.href = getImageUrl(
        user.resume,
        ""
      );

      resumeLink.innerText = "View Resume";

      resumeLink.target = "_blank";

    } else {

      resumeLink.removeAttribute("href");

      resumeLink.innerText =
        "No resume uploaded";
    }

    renderEducation(user.education || []);
    renderProjects(user.projects || []);
    renderCertificates(user.certificates || []);
    renderSkills(user.skills || []);

  } catch (err) {

    console.error(
      "Profile load error:",
      err
    );
  }
}



window.openEdit = () => {
  $("editModal").style.display = "flex";

  ["name","headline","location","email","phone","address","about"]
    .forEach(id => {
      const input = $("edit" + capitalize(id));
      if (input) input.value = $(id).innerText;
    });
};

window.closeEdit = () => {
  $("editModal").style.display = "none";
};

window.saveProfile = async () => {
  const data = {
    name: $("editName").value,
    headline: $("editHeadline").value,
    location: $("editLocation").value,
    email: $("editEmail").value,
    phone: $("editPhone").value,
    address: $("editAddress").value,
    about: $("editAbout").value
  };

  await apiPut("/users/me", data);
  closeEdit();

  Object.entries(data).forEach(([key, value]) => {
    if ($(key)) $(key).innerText = value;
  });
};

const handleNewVisitor = (visitor) => {
  if (!visitor) return;

  const container = $("visitorsList");
  if (!container) return;

  const id = visitor._id || visitor.userId || visitor.email;
  if (!id) return;

  if (visitorIds.has(id)) return;
  visitorIds.add(id);

  const div = document.createElement("div");
  div.dataset.visitorId = id;

  const name = document.createElement("strong");
  name.textContent = visitor.name || "User";

  const headline = document.createElement("p");
  headline.textContent = visitor.headline || "";

  div.append(name, headline);
  container.prepend(div);

  const countEl = $("visitorCount");
  if (countEl) {
    countEl.innerText = String(visitorIds.size);
  }
};

const visitorIds = new Set();

async function loadVisitors() {
  const container = $("visitorsList");
  if (!container) return;

  const visitors = await apiGet("/users/visitors").catch(err => {
    console.error("Failed to load visitors:", err);
    return null;
  });
  if (!visitors) return;

  container.innerHTML = "";

  const fragment = document.createDocumentFragment();
  visitorIds.clear();

  visitors.forEach(v => {
    if (!v || !v.user) return;

    const id = v.user._id || v.user.id || v.user.email;
    if (!id || visitorIds.has(id)) return;

    visitorIds.add(id);

    const div = document.createElement("div");
    div.dataset.visitorId = id;

    const name = document.createElement("strong");
    name.textContent = v.user.name || "User";

    const headline = document.createElement("p");
    headline.textContent = v.user.headline || "";

    div.append(name, headline);
    fragment.appendChild(div);
  });

  container.appendChild(fragment);

  const countEl = $("visitorCount");
  if (countEl) {
    countEl.innerText = String(visitorIds.size);
  }
}


function renderSkills(skills) {
  const container = $("skillsList");
  container.innerHTML = "";

  skills.forEach(s => {
    const span = document.createElement("span");
    span.className = "skill-chip";
    span.textContent = s.name || s;
    container.appendChild(span);
  });
}

window.addSkill = async () => {
  const input = $("skillInput");
  const skill = input.value.trim();
  if (!skill) return;

  await apiPost("/users/skills", { skill });

  const span = document.createElement("span");
  span.className = "skill-chip";
  span.textContent = skill;

  $("skillsList").prepend(span);
  input.value = "";
};


function renderEducation(list) {
  $("educationList").innerHTML = list.map(e => `
    <div class="card-item">
      <strong>${e.collegeName}</strong>
      <p>${e.degree}</p>
      <small>${e.result}</small>
    </div>
  `).join("");
}

window.addEducation = async () => {
  const data = {
    collegeName: $("collegeName").value,
    degree: $("degree").value,
    result: $("result").value
  };

  await apiPost("/users/education", data);

  $("educationList").insertAdjacentHTML("afterbegin", `
    <div class="card-item">
      <strong>${data.collegeName}</strong>
      <p>${data.degree}</p>
      <small>${data.result}</small>
    </div>
  `);
};


function renderProjects(list) {
  $("projectList").innerHTML = list.map(p => `
    <div class="card-item">
      <strong>${p.title}</strong>
      <p>${p.description}</p>
    </div>
  `).join("");
}

window.addProject = async () => {
  const data = {
    title: $("projectTitle").value,
    description: $("projectDesc").value
  };

  await apiPost("/users/projects", data);

  $("projectList").insertAdjacentHTML("afterbegin", `
    <div class="card-item">
      <strong>${data.title}</strong>
      <p>${data.description}</p>
    </div>
  `);
};

function renderCertificates(list) {
  $("certificateList").innerHTML = list.map(c => `
    <div class="card-item">
      <strong>${c.name}</strong>
      <p>${c.organization}</p>
    </div>
  `).join("");
}

window.addCertificate = async () => {
  const data = {
    name: $("certName").value,
    organization: $("certOrg").value
  };

  await apiPost("/users/certificates", data);

  $("certificateList").insertAdjacentHTML("afterbegin", `
    <div class="card-item">
      <strong>${data.name}</strong>
      <p>${data.organization}</p>
    </div>
  `);
};



const resumeUpload = $("resumeUpload");

if (resumeUpload) {

  resumeUpload.addEventListener("change", async function () {

    const file = this.files[0];

    if (!file) return;


    const allowedTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ];

    if (!allowedTypes.includes(file.type)) {
      return alert("Only PDF or DOC/DOCX files allowed");
    }

  
    if (file.size > 5 * 1024 * 1024) {
      return alert("Resume must be under 5MB");
    }

    const formData = new FormData();
    formData.append("resume", file);

    try {

      const res = await fetch("/api/users/resume", {
        method: "POST",
        headers: {
          Authorization:
            "Bearer " + localStorage.getItem("accessToken")
        },
        body: formData
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.message || "Resume upload failed"
        );
      }

      if (!data.resume) {
        throw new Error("Resume URL missing");
      }

      const resumeLink = $("resumeLink");

      resumeLink.href = getImageUrl(data.resume, "");
      resumeLink.innerText = "View Resume";

      alert("✅ Resume uploaded successfully");

    } catch (err) {

      console.error(
        "❌ Resume upload failed:",
        err
      );

      alert(err.message);
    }

  });

}

let isLoadingFeed = false;
let lastFeedLoad = 0;

async function loadFeed() {

  const now = Date.now();

  // ✅ Prevent spam reloads
  if (now - lastFeedLoad < 2000) {
    return;
  }

  lastFeedLoad = now;

  if (isLoadingFeed) return;

  isLoadingFeed = true;

  const container = $("feedPosts");

  // ✅ Prevent flicker
  if (container && !container.dataset.loaded) {
    container.innerHTML = "<p>Loading feed...</p>";
  }

  try {

    const posts = await apiGet("/posts/feed")
      .catch(err => {
        console.error("Feed load failed:", err);
        return null;
      });

    if (!posts || !container) return;

    const newHash = hashPosts(posts);

    // ✅ Skip identical feed renders
    if (newHash === lastFeedHash) {
      return;
    }

    lastFeedHash = newHash;

    container.innerHTML = "";

    const fragment = document.createDocumentFragment();

    const seen = new Set();

    posts.forEach(post => {

      if (!post || !post._id || seen.has(post._id)) {
        return;
      }

      seen.add(post._id);

      const div = document.createElement("div");

      div.className = "post-card";

      div.dataset.postId = post._id;

      const author = escapeHTML(
        post.author?.name || "User"
      );

      const content = escapeHTML(
        post.content || ""
      );

      const nameEl = document.createElement("b");

      nameEl.textContent = author;

      const contentEl = document.createElement("p");

      contentEl.textContent = content;

      div.appendChild(nameEl);

      div.appendChild(contentEl);

      // ✅ Safe post image handling
      if (
        post.image &&
        typeof post.image === "string"
      ) {

        const img = document.createElement("img");

        img.className = "post-image";

        img.loading = "lazy";

        img.decoding = "async";

        img.alt = "Post image";

        img.onerror = function () {

          this.onerror = null;

          this.src = "/images/default-cover.jpg";
        };

        img.src = getImageUrl(
          post.image,
          "/images/default-cover.jpg"
        );

        div.appendChild(img);
      }

      // ✅ Like button
      const btn = document.createElement("button");

      btn.className = "like-btn";

      btn.innerText =
        `👍 ${post.likes?.length || 0}`;

      btn.addEventListener("click", () => {
        likePost(post._id, btn);
      });

      div.appendChild(btn);

      fragment.appendChild(div);
    });

    container.appendChild(fragment);

    container.dataset.loaded = "true";

  } finally {

    isLoadingFeed = false;
  }
}

window.likePost = async (id, btn) => {
  if (btn.disabled) return;
  btn.disabled = true;

  try {
    await apiPost(`/posts/${id}/like`);
    // ❌ No UI update here
    // ✅ Socket will update UI
  } catch (err) {
    console.error("Like failed:", err);
  } finally {
    btn.disabled = false;
  }
};

const coverUpload = $("coverUpload");

if (coverUpload) {
  coverUpload.addEventListener("change", async function () {

    const file = this.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      return alert("Please upload an image file");
    }

    if (file.size > 5 * 1024 * 1024) {
      return alert("Image must be under 5MB");
    }

    const formData = new FormData();
    formData.append("cover", file);

    try {

      const res = await fetch("/api/users/cover", {
        method: "POST",
        headers: {
          Authorization:
            "Bearer " + localStorage.getItem("accessToken")
        },
        body: formData
      });

      let data = null;

      try {
        data = await res.json();
      } catch {
        throw new Error("Invalid server response");
      }

      if (!res.ok) {
        throw new Error(data.message || "Upload failed");
      }

      if (!data.cover) {
        throw new Error("Cover URL missing");
      }

      const img = $("cover-img");

      if (!img) return;
      const imageUrl = getImageUrl(data.cover);
      const newSrc = imageUrl + "?t=" + Date.now();
      img.style.opacity = "0.5";
      img.onload = () => {
        img.style.opacity = "1";
      };

      
      img.onerror = () => {

  img.onerror = null;

  img.src = "/images/default-cover.jpg";
  img.style.opacity = "1";
};

      img.src = newSrc;

    } catch (err) {

      console.error("❌ Cover upload failed:",err);

      alert("Cover upload failed: " +err.message);
    }

  });
}

async function loadSuggestedUsers() {
  const users = await apiGet("/users/suggestions");
  const container = $("suggestedUsers");

  if (!users || !container) return;

  container.innerHTML = users.map(u => `
    <div class="suggestion-item">
      <p>${u.name}</p>
      <button onclick="followUser('${u._id}')">Follow</button>
    </div>
  `).join("");
}

window.followUser = async (id) => {
  await apiPost(`/users/follow/${id}`);
  loadSuggestedUsers();
};

window.logout = () => {
  socket._visitorBound = false;
  socket.disconnect();
  clearAuth();
  window.location = "/auth/login.html";
};

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

async function trackProfileVisit(id) {
  try {
    await apiPost(`/users/view/${id}`);
  } catch (err) {
    console.error("Visitor tracking failed", err);
  }
}


let badge = null;

document.addEventListener("DOMContentLoaded", () => {
  badge = document.getElementById("notificationBadge");
});

async function loadCount() {
  if (!badge) return;
  try {
    const res = await authFetch("/api/notifications/unread-count");
    const data = await res.json();
    badge.innerText = data.count || "";
  } catch (err) {
    console.error(err);
  }
}


window.createPost = async function () {
  const content = $("postContent")?.value.trim();
  const imageFile = $("postImage")?.files[0];

  if (!content && !imageFile) {
    return alert("Write something or select an image");
  }

  const formData = new FormData();

  if (content) {
    formData.append("content", content);
  }

  if (imageFile) {
    formData.append("image", imageFile);
  }

  try {
    const res = await fetch("/api/posts", {
      method: "POST",
      headers: {
        Authorization:
          "Bearer " + localStorage.getItem("accessToken")
      },
      body: formData
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.message || "Post creation failed");
    }

    $("postContent").value = "";
    $("postImage").value = "";

    //await loadFeed();

  } catch (err) {
    console.error("❌ Create post failed:", err);
    alert(err.message);
  }
};