/* profile.js
   Load order (classic scripts, all `defer`, in this order):
     config.js, utils/api.js, socket.io.js, auth.js, profile.js

   Globals this file expects from your existing scripts:
     apiGet, apiPost, apiPut, apiDelete, apiRequest, requireAuth
   Optional: getToken, clearAuth, ProConnectAuth, PROCONNECT_CONFIG, io

   Everything lives inside one IIFE, so nothing leaks onto window except what
   other scripts already rely on (window.socket, window.refreshSocketAuth). */
(() => {
  "use strict";

  /* ================= CONSTANTS ================= */

  const DEFAULT_AVATAR = "/images/default-avatar.png";
  const DEFAULT_COVER = "/images/default-cover.jpg";
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const MAX_RESUME_BYTES = 5 * 1024 * 1024;
  const RESUME_TYPES = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];
  const TOAST_MS = 3000;
  const UPLOAD_TIMEOUT = 60000;          // api.js default is 15s: too short for photos on mobile
  const MAX_VISITORS_SHOWN = 10;

  // NOTE: this is the logged-in user's FEED, not this profile's own posts.
  // Point it at a "posts by user" route (e.g. `/posts/user/${id}`) if you have one.
  const POSTS_ENDPOINT = "/posts/feed";

  const $ = (id) => document.getElementById(id);

  const state = {
    me: null,
    isOther: false,           // viewing someone else's profile
    viewOnly: false,          // UI hint only; the server must enforce permissions
    likes: new Map(),         // postId -> { liked, count, pending }
    visitorIds: new Set(),
    unbindSocket: null,
  };

  /* ================= SMALL HELPERS ================= */

  // Builds DOM without innerHTML: strings become text nodes, never markup.
  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === "class") el.className = value;
      else if (key === "dataset") Object.assign(el.dataset, value);
      else if (value !== false && value != null) el.setAttribute(key, value === true ? "" : value);
    }
    el.append(...children.filter((c) => c != null && c !== false));
    return el;
  }

  // Input/textarea whose value is set as a property and saved on `change`.
  function field(tag, value, attrs, onSave) {
    const el = h(tag, attrs);
    el.value = value ?? "";
    el.addEventListener("change", () => onSave(el.value.trim()));
    return el;
  }

  function getToken() {
    const fromHelper = typeof window.getToken === "function" ? window.getToken() : "";
    return fromHelper || localStorage.getItem("accessToken") || "";
  }

  function getImageUrl(path, fallback = DEFAULT_COVER) {
    if (!path || typeof path !== "string") return fallback;
    if (/^https?:\/\//i.test(path)) return path;
    return `${window.location.origin}/${path.replace(/^\/+/, "")}`;
  }

  function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value || "";
  }

  // Sets an image once, falling back (a single time) if it fails to load.
  function setImage(img, path, fallback) {
    if (!img) return;
    img.addEventListener("error", () => { img.src = fallback; }, { once: true });
    img.src = getImageUrl(path, fallback);
  }

  // Replaces an image after an upload, cache-busted, with a dimmed loading state.
  function swapImage(img, path, fallback) {
    if (!img) return;
    const url = getImageUrl(path, fallback);
    img.style.opacity = "0.5";
    img.addEventListener("load", () => { img.style.opacity = ""; }, { once: true });
    img.addEventListener("error", () => { img.src = fallback; img.style.opacity = ""; }, { once: true });
    img.src = `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
  }

  function showToast(message, type = "info") {
    let container = $("toastContainer");
    if (!container) {
      container = h("div", {
        id: "toastContainer", class: "toast-container",
        role: "status", "aria-live": "polite",
      });
      document.body.append(container);
    }
    const toast = h("div", { class: `toast toast-${type}` }, message);
    container.append(toast);
    setTimeout(() => toast.remove(), TOAST_MS);
  }

  // Log the real error, show the user something safe. Validation errors (4xx) and
  // network problems carry a message worth showing; everything else stays generic.
  function report(err, message) {
    console.error(message, err);
    const showable = [400, 409, 413, 415, 422].includes(err?.status) ||
      err?.code === "NETWORK" || err?.code === "TIMEOUT";
    showToast(showable && err.message ? err.message : message, "error");
  }

  // Keep the cached user (read by other pages via ProConnectAuth) in step with edits.
  function cacheMe() {
    window.ProConnectAuth?.updateCurrentUser?.(state.me);
  }

  // Disables the submit button while a request is in flight (no double submits).
  async function runForm(form, task) {
    const submit = form?.querySelector?.('[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      await task();
    } finally {
      if (submit) submit.disabled = false;
    }
  }

  function validateImage(file) {
    if (!file.type.startsWith("image/")) return "Please choose an image file.";
    if (file.size > MAX_IMAGE_BYTES) return "Image must be under 5 MB.";
    return null;
  }

  function validateResume(file) {
    if (!RESUME_TYPES.includes(file.type)) return "Only PDF, DOC or DOCX files are allowed.";
    if (file.size > MAX_RESUME_BYTES) return "Resume must be under 5 MB.";
    return null;
  }

  const myId = () => state.me?._id ?? state.me?.id;

  // Works whether `likes` is an array of ids or of populated users.
  function isLikedBy(post, userId) {
    if (!userId) return false;
    return (post.likes || []).some((l) => String(l?._id ?? l) === String(userId));
  }

  /* ================= INIT ================= */

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  async function init() {
    syncNetworkStatus();
    bindUI();

    // requireAuth() returns the user, or null (after redirecting) when logged out.
    // It also returns null WITHOUT redirecting if the server is unreachable.
    if (!(await requireAuth())) return;

    const me = await apiGet("/auth/me", { redirectOn401: false }).catch((err) => {
      console.error("Could not load current user", err);
      return null;
    });
    state.me = me?.user || me;

    if (!state.me?._id) {
      setText("name", "Couldn't load your profile");
      showToast("Couldn't load your profile. Please refresh.", "error");
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const profileId = params.get("id") || state.me._id;
    state.isOther = profileId !== state.me._id;
    state.viewOnly = state.isOther || params.get("viewOnly") === "true";
    document.body.classList.toggle("view-only", state.viewOnly);

    if (state.isOther) {
      // The visitors list is MY visitors, so it must not show on someone else's profile.
      $("visitorsCard")?.setAttribute("hidden", "");
      trackProfileVisit(profileId);
    }

    // allSettled: one failing section must never block (or log out) the rest.
    await Promise.allSettled([loadProfile(profileId), loadFeed()]);

    loadSuggestedUsers();
    if (!state.isOther) loadVisitors();
    loadCount();
    connectRealtime();
  }

  /* ================= UI WIRING (replaces every inline onclick) ================= */

  function bindUI() {
    const actions = {
      logout, openEdit, closeEdit, saveProfile,
      addEducation, addProject, addCertificate, addSkill, createPost,
    };

    document.addEventListener("click", (e) => {
      const trigger = e.target.closest("[data-trigger]");
      if (trigger) {
        $(trigger.dataset.trigger)?.click();
        return;
      }
      const btn = e.target.closest("button[data-action]");
      if (btn) actions[btn.dataset.action]?.(e);
    });

    document.addEventListener("submit", (e) => {
      const form = e.target.closest("form[data-action]");
      if (!form) return;
      e.preventDefault();
      actions[form.dataset.action]?.(e, form);
    });

    bindUpload("coverUpload", {
      field: "cover", endpoint: "/users/cover", resultKey: "cover",
      validate: validateImage, success: "Cover updated",
      onDone: (value) => {
        if (state.me) { state.me.cover = value; cacheMe(); }
        swapImage($("cover-img"), value, DEFAULT_COVER);
      },
    });

    bindUpload("avatarUpload", {
      field: "avatar", endpoint: "/users/upload-avatar", resultKey: "avatar",
      validate: validateImage, success: "Profile picture updated",
      onDone: (value) => {
        if (state.me) { state.me.avatar = value; cacheMe(); }
        swapImage($("profile-img"), value, DEFAULT_AVATAR);
      },
    });

    bindUpload("resumeUpload", {
      field: "resume", endpoint: "/users/resume", resultKey: "resume",
      validate: validateResume, success: "Resume uploaded",
      onDone: (value) => {
        if (state.me) { state.me.resume = value; cacheMe(); }
        paintResume(value);
      },
    });

    $("feedPosts")?.addEventListener("click", onFeedClick);

    window.addEventListener("online", () => {
      syncNetworkStatus();
      showToast("Back online", "success");
    });
    window.addEventListener("offline", () => {
      syncNetworkStatus();
      showToast("You are offline", "error");
    });

    // pagehide is reliable (beforeunload is not, especially on mobile). utils/socket.js closes the socket.
    window.addEventListener("pagehide", () => state.unbindSocket?.());
    // Restored from the back/forward cache: sockets are gone, so start clean.
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) window.location.reload();
    });
  }

  function syncNetworkStatus() {
    const el = $("networkStatus");
    if (!el) return;
    el.hidden = navigator.onLine;                    // only shown when something is wrong
    el.textContent = navigator.onLine ? "" : "🔴 Offline";
  }

  /* ================= PROFILE ================= */

  async function loadProfile(profileId) {
    try {
      const user = state.isOther
        ? await apiGet(`/users/${encodeURIComponent(profileId)}`)
        : state.me;
      if (!user) throw new Error("Profile not found");

      paintProfile(user);
      renderSections(user);
    } catch (err) {
      console.error("Profile load error:", err);
      setText("name", "Profile unavailable");
      showToast("Couldn't load this profile.", "error");
    }
  }

  function paintProfile(user) {
    setText("name", user.name || "Your name");
    setText("headline", user.headline);
    setText("location", user.location);
    setText("about", user.about);
    setText("email", user.email || "Not added");
    setText("phone", user.phone || "Not added");
    setText("address", user.address || "Not added");
    setText("connectionCount", user.connections?.length || 0);
    if (!state.isOther) setText("visitorCount", user.visitors?.length || 0);

    document.title = user.name ? `${user.name} | ProConnect` : "Profile | ProConnect";

    const avatar = $("profile-img");
    if (avatar) {
      avatar.alt = user.name ? `${user.name}'s profile picture` : "Profile picture";
      setImage(avatar, user.avatar, DEFAULT_AVATAR);
    }
    setImage($("cover-img"), user.cover, DEFAULT_COVER);
    paintResume(user.resume);
  }

  function paintResume(resume) {
    const link = $("resumeLink");
    if (!link) return;
    if (resume) {
      link.href = getImageUrl(resume, "");
      link.textContent = "View resume";
    } else {
      link.removeAttribute("href");
      link.textContent = "No resume uploaded";
    }
  }

  /* ---------- edit dialog ---------- */

  function openEdit() {
    if (state.viewOnly) return;
    // Fill from DATA, not from the page text. (The old code read the DOM, so the
    // "Not added" placeholders were saved back to the server as real values.)
    const map = {
      editName: "name", editHeadline: "headline", editLocation: "location",
      editEmail: "email", editPhone: "phone", editAddress: "address", editAbout: "about",
    };
    for (const [id, key] of Object.entries(map)) $(id).value = state.me[key] || "";
    $("editModal").showModal();
  }

  function closeEdit() {
    $("editModal").close();
  }

  async function saveProfile(_e, form) {
    if (state.viewOnly) return;
    const data = {
      name: $("editName").value.trim(),
      headline: $("editHeadline").value.trim(),
      location: $("editLocation").value.trim(),
      email: $("editEmail").value.trim(),
      phone: $("editPhone").value.trim(),
      address: $("editAddress").value.trim(),
      about: $("editAbout").value.trim(),
    };
    if (!data.name) return showToast("Name is required.", "error");

    await runForm(form, async () => {
      try {
        await apiPut("/users/me", data);
        Object.assign(state.me, data);
        cacheMe();
        paintProfile(state.me);
        closeEdit();                                  // only after the server accepted it
        showToast("Profile updated", "success");
      } catch (err) {
        report(err, "Couldn't save your profile.");
      }
    });
  }

  /* ================= UPLOADS (one helper instead of three copies) ================= */

  function bindUpload(inputId, { field: fieldName, endpoint, resultKey, validate, success, onDone }) {
    const input = $(inputId);
    if (!input) return;

    input.addEventListener("change", async () => {
      const file = input.files[0];
      if (!file) return;

      const problem = validate(file);
      if (problem) {
        input.value = "";
        return showToast(problem, "error");
      }

      const body = new FormData();
      body.append(fieldName, file);

      try {
        const data = await apiRequest(endpoint, { method: "POST", body, timeout: UPLOAD_TIMEOUT });
        const value = data?.[resultKey];
        if (!value) throw new Error(`${resultKey} missing from response`);
        onDone(value);
        showToast(success, "success");
      } catch (err) {
        report(err, "Upload failed. Please try again.");
      } finally {
        input.value = "";                             // lets the same file be chosen again
      }
    });
  }

  /* ================= PROFILE SECTIONS ================= */

  function renderSections(user) {
    renderEducation(user.education || []);
    renderProjects(user.projects || []);
    renderCertificates(user.certificates || []);
    renderSkills(user.skills || []);
  }

  function renderList(containerId, items, build, emptyText) {
    const box = $(containerId);
    if (!box) return;
    if (!items.length) {
      box.replaceChildren(h("p", { class: "empty-state" }, emptyText));
      return;
    }
    box.replaceChildren(...items.map(build));
  }

  // Server lists are addressed by INDEX, so after every add/delete we re-fetch.
  // (The old code unshift()ed locally; if the server appended, indexes drifted and
  // "delete #0" removed a different item on the server than the one on screen.)
  async function refreshMe() {
    const data = await apiGet("/auth/me");
    if (!data) throw new Error("Refresh failed");
    state.me = data.user || data;
    cacheMe();
    renderSections(state.me);
  }

  async function saveItemField(resource, index, fieldName, value) {
    try {
      await apiPut(`/users/${resource}/${index}`, { field: fieldName, value });
      showToast("Saved", "success");
    } catch (err) {
      report(err, "Couldn't save that change.");
    }
  }

  async function removeItem(resource, index, label) {
    if (state.viewOnly) return;
    try {
      await apiDelete(`/users/${resource}/${index}`);
      await refreshMe();
      showToast(`${label} deleted`, "success");
    } catch (err) {
      report(err, `Couldn't delete that ${label.toLowerCase()}.`);
    }
  }

  async function addItem(form, resource, payload, label) {
    if (state.viewOnly) return;
    await runForm(form, async () => {
      try {
        await apiPost(`/users/${resource}`, payload);
        await refreshMe();
        form.reset();
        showToast(`${label} added`, "success");
      } catch (err) {
        report(err, `Couldn't add that ${label.toLowerCase()}.`);
      }
    });
  }

  function deleteButton(label, onClick) {
    const btn = h("button", { type: "button", class: "delete-btn", "aria-label": `Delete ${label}` }, "Delete");
    btn.addEventListener("click", onClick);
    return btn;
  }

  /* ---------- education ---------- */

  function renderEducation(list) {
    renderList("educationList", list, (e, i) => {
      if (state.viewOnly) {
        return h("div", { class: "card-item editable-card" },
          h("strong", { class: "item-title" }, e.collegeName || "College"),
          h("p", { class: "item-meta" }, [e.degree, e.result].filter(Boolean).join(" · ")),
        );
      }
      return h("div", { class: "card-item editable-card" },
        field("input", e.collegeName, { placeholder: "College name", "aria-label": "College name", maxlength: 120 },
          (v) => saveItemField("education", i, "collegeName", v)),
        field("input", e.degree, { placeholder: "Degree", "aria-label": "Degree", maxlength: 120 },
          (v) => saveItemField("education", i, "degree", v)),
        field("input", e.result, { placeholder: "CGPA / Percentage", "aria-label": "CGPA or percentage", maxlength: 10 },
          (v) => saveItemField("education", i, "result", v)),
        deleteButton(`education: ${e.collegeName || "entry"}`, () => removeItem("education", i, "Education")),
      );
    }, "No education added");
  }

  function addEducation(_e, form) {
    const collegeName = $("collegeName").value.trim();
    const degree = $("degree").value.trim();
    const result = $("result").value.trim();
    if (!collegeName || !degree || !result) return showToast("Fill all fields.", "error");
    return addItem(form, "education", { collegeName, degree, result }, "Education");
  }

  /* ---------- projects ---------- */

  function renderProjects(list) {
    renderList("projectList", list, (p, i) => {
      if (state.viewOnly) {
        return h("div", { class: "card-item editable-card" },
          h("strong", { class: "item-title" }, p.title || "Project"),
          h("p", { class: "item-meta" }, p.description || ""),
        );
      }
      return h("div", { class: "card-item editable-card" },
        field("input", p.title, { placeholder: "Title", "aria-label": "Project title", maxlength: 120 },
          (v) => saveItemField("projects", i, "title", v)),
        field("textarea", p.description, { placeholder: "Description", "aria-label": "Project description", maxlength: 500 },
          (v) => saveItemField("projects", i, "description", v)),
        deleteButton(`project: ${p.title || "entry"}`, () => removeItem("projects", i, "Project")),
      );
    }, "No projects added");
  }

  function addProject(_e, form) {
    const title = $("projectTitle").value.trim();
    const description = $("projectDesc").value.trim();
    if (!title || !description) return showToast("Fill all fields.", "error");
    return addItem(form, "projects", { title, description }, "Project");
  }

  /* ---------- certificates ---------- */

  function renderCertificates(list) {
    renderList("certificateList", list, (c, i) => {
      if (state.viewOnly) {
        return h("div", { class: "card-item editable-card" },
          h("strong", { class: "item-title" }, c.name || "Certificate"),
          h("p", { class: "item-meta" }, c.organization || ""),
        );
      }
      return h("div", { class: "card-item editable-card" },
        field("input", c.name, { placeholder: "Name", "aria-label": "Certificate name", maxlength: 120 },
          (v) => saveItemField("certificates", i, "name", v)),
        field("input", c.organization, { placeholder: "Organization", "aria-label": "Issuing organization", maxlength: 120 },
          (v) => saveItemField("certificates", i, "organization", v)),
        deleteButton(`certificate: ${c.name || "entry"}`, () => removeItem("certificates", i, "Certificate")),
      );
    }, "No certificates added");
  }

  function addCertificate(_e, form) {
    const name = $("certName").value.trim();
    const organization = $("certOrg").value.trim();
    if (!name) return showToast("Certificate name is required.", "error");
    return addItem(form, "certificates", { name, organization }, "Certificate");
  }

  /* ---------- skills ---------- */

  function renderSkills(list) {
    renderList("skillsList", list, (s, i) => {
      const name = typeof s === "string" ? s : s?.name ?? "";

      if (state.viewOnly) {
        return h("span", { class: "skill-chip skill-chip--static" }, name);
      }

      const input = field("input", name, { "aria-label": `Skill ${i + 1}`, maxlength: 50 }, async (v) => {
        if (!v) return refreshMe();                   // empty edit: restore the old value
        try {
          await apiPut(`/users/skills/${i}`, { value: v });
          showToast("Saved", "success");
        } catch (err) {
          report(err, "Couldn't save that skill.");
        }
      });

      const del = h("button", { type: "button", "aria-label": `Remove skill ${name}` }, "×");
      del.addEventListener("click", () => removeItem("skills", i, "Skill"));

      return h("div", { class: "skill-chip" }, input, del);
    }, "No skills added");
  }

  function addSkill(_e, form) {
    const skill = $("skillInput").value.trim();
    if (!skill) return;
    return addItem(form, "skills", { skill }, "Skill");
  }

  /* ================= POSTS ================= */

  async function loadFeed() {
    const box = $("feedPosts");
    if (!box) return;
    box.setAttribute("aria-busy", "true");

    try {
      const posts = await apiGet(POSTS_ENDPOINT);
      if (!Array.isArray(posts)) throw new Error("Unexpected feed response");

      box.replaceChildren();
      state.likes.clear();
      if (!posts.length) box.append(h("p", { class: "empty-state" }, "No posts yet"));
      posts.forEach((p) => renderPost(p));
    } catch (err) {
      console.error("Feed load failed:", err);
      box.replaceChildren(buildErrorState(loadFeed));
    } finally {
      box.setAttribute("aria-busy", "false");
    }
  }

  function buildErrorState(onRetry) {
    const retry = h("button", { type: "button", class: "btn btn--primary btn--sm" }, "Retry");
    retry.addEventListener("click", onRetry);
    return h("div", { class: "empty-state" }, h("p", {}, "Couldn't load posts."), retry);
  }

  function renderPost(post, { prepend = false } = {}) {
    const id = post?._id;
    const box = $("feedPosts");
    if (!id || !box || $(`post-${id}`)) return;       // dedupe (e.g. socket echo of your own post)

    box.querySelector(".empty-state")?.remove();

    state.likes.set(id, {
      liked: isLikedBy(post, myId()),
      count: post.likes?.length ?? 0,
      pending: false,
    });

    const card = h("article", { class: "post-card", id: `post-${id}`, dataset: { postId: id } },
      h("strong", { class: "post-author" }, post.author?.name || "User"),
      h("p", { class: "post-body" }, post.content || ""),
    );

    if (post.image && typeof post.image === "string") {
      const img = h("img", { alt: "Post image", loading: "lazy", decoding: "async" });
      setImage(img, post.image, DEFAULT_COVER);
      card.append(h("button", { type: "button", class: "post-card__media", "aria-label": "View image full size" }, img));
    }

    card.append(
      h("button", { type: "button", class: "like-btn" },
        h("span", { "aria-hidden": "true" }, "👍"),
        h("span", { class: "like-count" }, "0"),
      ),
    );

    prepend ? box.prepend(card) : box.append(card);
    paintLike(id);
  }

  function onFeedClick(e) {
    const card = e.target.closest(".post-card");
    if (!card) return;
    if (e.target.closest(".like-btn")) toggleLike(card.dataset.postId);
    else if (e.target.closest(".post-card__media")) openImage(card.querySelector("img").src);
  }

  /* ---------- composer ---------- */

  async function createPost(_e, form) {
    const textarea = $("postContent");
    const fileInput = $("postImage");
    const content = textarea.value.trim();
    const image = fileInput.files[0];

    if (!content && !image) {
      showToast("Post cannot be empty.", "error");
      return textarea.focus();
    }
    if (image) {
      const problem = validateImage(image);
      if (problem) {
        fileInput.value = "";
        return showToast(problem, "error");
      }
    }

    const body = new FormData();
    if (content) body.append("content", content);
    if (image) body.append("image", image);

    await runForm(form, async () => {
      try {
        const post = await apiRequest("/posts", { method: "POST", body, timeout: UPLOAD_TIMEOUT });
        textarea.value = "";
        fileInput.value = "";
        if (post?._id) renderPost(post, { prepend: true });
        else await loadFeed();
        showToast("Posted", "success");
      } catch (err) {
        report(err, "Couldn't publish your post.");   // draft stays in the box
      }
    });
  }

  /* ---------- likes ---------- */

  function paintLike(postId, { pop = false } = {}) {
    const s = state.likes.get(postId);
    const btn = $(`post-${postId}`)?.querySelector(".like-btn");
    if (!s || !btn) return;

    btn.setAttribute("aria-pressed", String(s.liked));
    btn.querySelector(".like-count").textContent = s.count;

    if (pop) {
      btn.classList.add("pop");
      btn.addEventListener("animationend", () => btn.classList.remove("pop"), { once: true });
    }
  }

  async function toggleLike(postId) {
    const s = state.likes.get(postId);
    if (!s || s.pending) return;

    const before = { liked: s.liked, count: s.count };
    s.pending = true;
    s.liked = !s.liked;                               // optimistic: +1 OR -1
    s.count += s.liked ? 1 : -1;
    paintLike(postId, { pop: s.liked });

    try {
      const res = await apiPost(`/posts/${postId}/like`);
      if (Array.isArray(res?.likes)) {                // server is the source of truth
        s.liked = isLikedBy(res, myId());
        s.count = res.likes.length;
      }
    } catch (err) {
      Object.assign(s, before);                       // rollback
      report(err, "Couldn't update your like.");
    } finally {
      s.pending = false;
      paintLike(postId);
    }
  }

  // Socket update carries absolute values, so no "localUpdate" flag is needed.
  function applyReaction(post) {
    const s = state.likes.get(post?._id);
    if (!s || s.pending) return;
    s.count = post.likes?.length ?? s.count;
    s.liked = isLikedBy(post, myId());
    paintLike(post._id);
  }

  /* ---------- lightbox ---------- */

  function openImage(src) {
    const opener = document.activeElement;
    const overlay = h("div", {
      class: "lightbox", role: "dialog", "aria-modal": "true",
      "aria-label": "Image viewer", tabindex: "-1",
    }, h("img", { src, alt: "Post image, enlarged" }));

    const close = () => {
      overlay.remove();
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
    const onKey = (e) => { if (e.key === "Escape") close(); };

    overlay.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    document.body.append(overlay);
    overlay.focus();
  }

  /* ================= VISITORS ================= */

  function visitorItem(user, id) {
    const name = user.name || "User";
    return h("div", { class: "visitor-item", dataset: { visitorId: id } },
      user._id
        ? h("a", { href: `/user/profile.html?id=${encodeURIComponent(user._id)}` }, name)
        : h("strong", {}, name),
      user.headline ? h("p", {}, user.headline) : null,
    );
  }

  function updateVisitorCount() {
    setText("visitorCount", String(state.visitorIds.size));
  }

  async function loadVisitors() {
    const box = $("visitorsList");
    if (!box) return;

    try {
      const visitors = await apiGet("/users/visitors");
      state.visitorIds.clear();
      box.replaceChildren();

      for (const v of visitors || []) {
        const user = v?.user;
        const id = user?._id || user?.id || user?.email;
        if (!id || state.visitorIds.has(id)) continue;
        state.visitorIds.add(id);
        if (box.children.length < MAX_VISITORS_SHOWN) box.append(visitorItem(user, id));
      }
      updateVisitorCount();
    } catch (err) {
      console.error("Failed to load visitors:", err);
    }
  }

  function handleNewVisitor(visitor) {
    const box = $("visitorsList");
    const id = visitor?._id || visitor?.userId || visitor?.email;
    if (!box || !id || state.visitorIds.has(id)) return;

    state.visitorIds.add(id);
    box.prepend(visitorItem(visitor, id));
    while (box.children.length > MAX_VISITORS_SHOWN) box.lastElementChild.remove();
    updateVisitorCount();
  }

  async function trackProfileVisit(id) {
    const key = `viewed_${id}_${new Date().toDateString()}`;
    if (sessionStorage.getItem(key)) return;
    try {
      await apiPost(`/users/view/${encodeURIComponent(id)}`);
      sessionStorage.setItem(key, "true");
    } catch (err) {
      console.error("Visitor tracking failed", err);
    }
  }

  /* ================= SUGGESTIONS ================= */

  async function loadSuggestedUsers() {
    const box = $("suggestedUsers");
    if (!box) return;
    box.textContent = "Loading suggestions...";

    try {
      const result = await apiGet("/users/suggestions");
      const users = Array.isArray(result)
        ? result
        : result?.users || result?.suggestions || result?.data || [];

      box.replaceChildren();
      if (!users.length) {
        box.textContent = "No suggestions available.";
        return;
      }

      for (const user of users) {
        const id = user._id || user.id;
        if (!id) continue;
        box.append(suggestionItem(user, id));
      }
    } catch (err) {
      console.error("Load suggestions error:", err);
      box.textContent = "Unable to load suggestions.";
    }
  }

  function suggestionItem(user, id) {
    const name = user.name || "ProConnect Member";

    const avatar = h("img", {
      class: "suggestion-avatar", alt: `${name}'s profile picture`,
      width: 52, height: 52, loading: "lazy",
    });
    setImage(avatar, user.avatar || user.profileImage, DEFAULT_AVATAR);

    const view = h("a", {
      class: "view-profile-btn",
      href: `/user/profile.html?id=${encodeURIComponent(id)}`,
    }, "View profile");

    const follow = h("button", { type: "button", class: "follow-btn", "aria-label": `Follow ${name}` }, "Follow");
    follow.addEventListener("click", async () => {
      if (follow.disabled) return;
      follow.disabled = true;
      try {
        await apiPost(`/users/follow/${encodeURIComponent(id)}`);
        follow.textContent = "Following";
        showToast("User followed", "success");
      } catch (err) {
        follow.disabled = false;
        report(err, "Couldn't follow this user.");
      }
    });

    return h("div", { class: "suggestion-item" },
      avatar,
      h("div", { class: "suggestion-details" },
        h("h3", {}, name),
        h("p", {}, user.headline || user.title || "Member"),
      ),
      h("div", { class: "suggestion-actions" }, view, follow),
    );
  }

  /* ================= NOTIFICATIONS ================= */

  async function loadCount() {
    const badge = $("notificationBadge");
    if (!badge) return;
    try {
      const data = await apiGet("/notifications/unread-count");
      const n = Number(data?.count) || 0;
      badge.textContent = n > 99 ? "99+" : String(n);
      badge.hidden = n <= 0;
    } catch (err) {
      console.error("Notification count error:", err);
    }
  }

  /* ================= REALTIME ================= */

  // The shared connection is created once by utils/socket.js.
  const getSocket = () => window.socket || null;

  function connectRealtime() {
    const socket = getSocket();
    if (!socket) return;

    // Socket.IO rooms are cleared server-side on disconnect, so re-join on EVERY
    // connect. (The old `once("connect")` stopped live visitor updates after any blip.)
    const joinProfile = () => socket.emit("joinProfile", state.me._id);

    // Named handlers, removed individually. The old `socket.off("newPost")` with no
    // handler removed EVERYONE's listeners for that event, including other scripts'.
    const handlers = {
      connect: joinProfile,
      newPost: (post) => (post?._id ? renderPost(post, { prepend: true }) : loadFeed()),
      postReactionUpdate: applyReaction,
      notificationUpdate: loadCount,
    };
    if (!state.isOther) handlers.newVisitor = handleNewVisitor;

    for (const [event, fn] of Object.entries(handlers)) socket.on(event, fn);
    if (socket.connected) joinProfile();

    state.unbindSocket = () => {
      for (const [event, fn] of Object.entries(handlers)) socket.off(event, fn);
    };
  }

  /* ================= SESSION ================= */

  async function logout() {
    if (window.ProConnectAuth?.logout) {
      await window.ProConnectAuth.logout();
      return;
    }
    window.socket?.disconnect();
    window.clearAuth?.();
    window.location.replace("/auth/login.html");
  }
})();