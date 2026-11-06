/* feed.js
   Load order (classic scripts, all `defer`, in this order):
     config.js, utils/api.js, socket.io.js, utils/socket.js, auth.js, feed.js

   This replaces the earlier module version, which had its own fetch wrapper that
   logged the user out on the first 401. This one goes through api.js, so the
   access token is refreshed and the request retried automatically.

   Uses: apiGet, apiPost, apiRequest, requireAuth, ProConnectAuth.logout, window.socket */
(() => {
  "use strict";

  const DEFAULT_AVATAR = "/images/default-avatar.png";
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const UPLOAD_TIMEOUT = 60000;
  const TOAST_MS = 3000;

  const $ = (id) => document.getElementById(id);

  const state = {
    me: null,
    unread: 0,
    previewUrl: null,
    likes: new Map(),                 // postId -> { liked, count, pending }
    unbindSocket: null,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  async function init() {
    bindUI();

    const user = await requireAuth();                 // redirects to login only if truly logged out
    if (!user) return;

    if (!(await loadUser())) return;                  // need my id first to compute "liked by me"
    await loadFeed();
    loadUnreadCount();
    connectRealtime();                                // after the feed, so loadFeed can't wipe a live post
  }

  /* ---------------- tiny DOM helper (safe by construction) ---------------- */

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

  /* ---------------- helpers ---------------- */

  function getImageUrl(path, fallback = DEFAULT_AVATAR) {
    if (!path || typeof path !== "string") return fallback;
    if (/^https?:\/\//i.test(path)) return path;

    const clean = path.replace(/^\/+/, "");
    if (/^(images|uploads)\//.test(clean)) return `/${clean}`;
    if (/^(posts|covers|avatars)\//.test(clean)) return `/uploads/${clean}`;
    if (!clean.includes("/")) return `/uploads/posts/${clean}`;
    return `/uploads/${clean}`;
  }

  function setImage(img, path, fallback) {
    img.addEventListener("error", () => { img.src = fallback; }, { once: true });
    img.src = getImageUrl(path, fallback);
  }

  const myId = () => state.me?._id ?? state.me?.id;

  // Works whether `likes` is an array of ids or of populated users.
  function isLikedBy(post, userId) {
    if (!userId) return false;
    return (post.likes || []).some((l) => String(l?._id ?? l) === String(userId));
  }

  function showNotification(message, type = "info") {
    const container = $("notificationContainer");
    if (!container) return;
    const toast = h("div", { class: `toast toast-${type}` }, message);
    container.append(toast);
    setTimeout(() => toast.remove(), TOAST_MS);
  }

  // Log the real error, show the user something safe. Validation errors (4xx) and
  // network problems carry a message worth showing; everything else stays generic.
  function report(err, fallback) {
    console.error(fallback, err);
    const showable = [400, 409, 413, 415, 422].includes(err?.status) ||
      err?.code === "NETWORK" || err?.code === "TIMEOUT";
    showNotification(showable && err.message ? err.message : fallback, "error");
  }

  function setBadge(count) {
    const badge = $("notificationBadge");
    if (!badge) return;
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.hidden = count <= 0;
  }

  function updateEmptyState() {
    $("emptyFeed")?.classList.toggle("hidden", $("feedPosts").children.length > 0);
  }

  /* ---------------- user / session ---------------- */

  async function loadUser() {
    try {
      const data = await apiGet("/auth/me");
      const user = data?.user || data;
      if (!user?._id && !user?.id) throw new Error("User missing from response");
      state.me = user;

      $("profileName").textContent = user.name || "User";
      $("profileHeadline").textContent = user.headline || "No headline added";
      setImage($("profileAvatar"), user.avatar, DEFAULT_AVATAR);
      return true;
    } catch (err) {
      // A real 401 was already handled (redirect) by api.js / requireAuth.
      if (err?.status !== 401) report(err, "Couldn't load your profile.");
      return false;
    }
  }

  async function logout() {
    if (window.ProConnectAuth?.logout) return window.ProConnectAuth.logout();
    window.clearAuth?.();
    window.location.replace("/auth/login.html");
  }

  async function loadUnreadCount() {
    try {
      const data = await apiGet("/notifications/unread-count");
      state.unread = Number(data?.count) || 0;
      setBadge(state.unread);
    } catch { /* badge stays hidden */ }
  }

  /* ---------------- UI wiring ---------------- */

  function bindUI() {
    ["navbarLogoutBtn", "profileLogoutBtn"].forEach((id) => $(id)?.addEventListener("click", logout));

    $("postImage")?.addEventListener("change", onImageChosen);
    $("publishPost")?.addEventListener("click", publishPost);
    $("feedPosts")?.addEventListener("click", onFeedClick);

    window.addEventListener("pagehide", () => state.unbindSocket?.());
    window.addEventListener("pageshow", (e) => { if (e.persisted) window.location.reload(); });
  }

  function onFeedClick(e) {
    const card = e.target.closest(".post-card");
    if (!card) return;

    if (e.target.closest(".like-btn")) toggleLike(card.dataset.postId);
    else if (e.target.closest(".post-card__media")) openImage(card.querySelector("img").src);
  }

  /* ---------------- composer ---------------- */

  function clearPreview() {
    if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
    state.previewUrl = null;
    $("imagePreview").replaceChildren();
  }

  function onImageChosen(e) {
    clearPreview();                                   // also handles "user cancelled the dialog"
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      e.target.value = "";
      return showNotification("Please choose an image file.", "error");
    }
    if (file.size > MAX_IMAGE_BYTES) {
      e.target.value = "";
      return showNotification("Image must be under 5 MB.", "error");
    }

    state.previewUrl = URL.createObjectURL(file);
    $("imagePreview").append(h("img", { src: state.previewUrl, alt: "Selected image preview" }));
  }

  async function publishPost() {
    const btn = $("publishPost");
    const textarea = $("postContent");
    const content = textarea.value.trim();
    const image = $("postImage").files[0];

    if (!content && !image) {
      showNotification("Post cannot be empty.", "error");
      return textarea.focus();
    }

    const body = new FormData();
    if (content) body.append("content", content);
    if (image) body.append("image", image);

    btn.disabled = true;                              // no double posts
    try {
      const post = await apiRequest("/posts", { method: "POST", body, timeout: UPLOAD_TIMEOUT });
      textarea.value = "";
      $("postImage").value = "";
      clearPreview();
      if (post?._id) renderPost(post, { prepend: true });
      else await loadFeed();
      updateEmptyState();
    } catch (err) {
      report(err, "Couldn't publish your post.");     // the draft stays in the box
    } finally {
      btn.disabled = false;
    }
  }

  /* ---------------- feed ---------------- */

  function buildErrorState(onRetry) {
    const retry = h("button", { type: "button", class: "btn btn--primary btn--sm" }, "Retry");
    retry.addEventListener("click", onRetry);
    return h("div", { class: "empty-state" }, h("p", {}, "Couldn't load your feed."), retry);
  }

  async function loadFeed() {
    const container = $("feedPosts");
    container.setAttribute("aria-busy", "true");
    container.replaceChildren(
      ...Array.from({ length: 3 }, () => h("div", { class: "skeleton skeleton-post" })),
    );

    try {
      const posts = await apiGet("/posts/feed");
      if (!Array.isArray(posts)) throw new Error("Unexpected feed response");
      container.replaceChildren();
      state.likes.clear();
      posts.forEach((p) => renderPost(p));
    } catch (err) {
      console.error("Feed load failed:", err);
      container.replaceChildren(buildErrorState(loadFeed));
    } finally {
      container.setAttribute("aria-busy", "false");
      updateEmptyState();
    }
  }

  function renderPost(post, { prepend = false } = {}) {
    const id = post?._id;
    if (!id || $(`post-${id}`)) return;               // dedupe (e.g. socket echo of your own post)

    state.likes.set(id, {
      liked: isLikedBy(post, myId()),
      count: post.likes?.length ?? 0,
      pending: false,
    });

    const card = h("article", { class: "post-card", id: `post-${id}`, dataset: { postId: id } },
      h("strong", { class: "post-author" }, post.author?.name || "User"),
      h("p", { class: "post-body" }, post.content || ""),
    );

    if (post.image) {
      const img = h("img", { alt: "Post image", loading: "lazy", decoding: "async" });
      setImage(img, post.image, "/images/default-cover.jpg");
      card.append(h("button", { class: "post-card__media", type: "button", "aria-label": "View image full size" }, img));
    }

    card.append(
      h("button", { class: "like-btn", type: "button" },
        h("span", { "aria-hidden": "true" }, "👍"),
        h("span", { class: "like-count" }, "0"),
      ),
    );

    const container = $("feedPosts");
    prepend ? container.prepend(card) : container.append(card);
    paintLike(id);
  }

  /* ---------------- likes ---------------- */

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
  function applyReactionUpdate(post) {
    const s = state.likes.get(post?._id);
    if (!s || s.pending) return;                      // our own response will settle it
    s.count = post.likes?.length ?? s.count;
    s.liked = isLikedBy(post, myId());
    paintLike(post._id);
  }

  /* ---------------- lightbox ---------------- */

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

  /* ---------------- realtime (shared socket from utils/socket.js) ---------------- */

  function connectRealtime() {
    const socket = window.socket;
    if (!socket) return;

    // Named handlers, removed individually: socket.off("event") with no handler
    // would also remove every OTHER script's listeners for that event.
    const handlers = {
      newPost: (post) => {
        renderPost(post, { prepend: true });
        updateEmptyState();
      },
      notification: (data) => {
        showNotification(data?.message || "New notification");
        setBadge(++state.unread);
      },
      notificationUpdate: loadUnreadCount,
      postReactionUpdate: applyReactionUpdate,
    };

    for (const [event, fn] of Object.entries(handlers)) socket.on(event, fn);
    state.unbindSocket = () => {
      for (const [event, fn] of Object.entries(handlers)) socket.off(event, fn);
    };
  }
})();