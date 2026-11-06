/* notifications.js
   Load order (classic scripts, all `defer`):
     config.js, utils/api.js, socket.io.js, utils/socket.js, auth.js, notifications.js

   Replaces the inline script. It used its own fetch wrapper, which duplicated (and got
   wrong) the token refresh that api.js already does.

   Fixed on the way:
   - The "open notification" link came straight from the server and was assigned to
     location.href, so a `javascript:` link would run code. Links are now same-origin only.
   - Rollback after a failed action did nothing: the old code never checked the HTTP status,
     and its "copy" of the list shared the same objects, so read/unread stayed changed.
   - The fallback link pointed at /notifications.html, which does not exist.
   - Each action re-rendered the whole list, replaying the animation on every row. */
(() => {
  "use strict";

  const DEFAULT_AVATAR = "/images/default-avatar.png";
  const FALLBACK_LINK = "/pages/notifications.html";
  const TYPES = ["application", "message", "interview", "system"];
  const TOAST_MS = 3000;
  const REFRESH_DEBOUNCE = 500;

  const $ = (id) => document.getElementById(id);

  const state = {
    items: [],
    loading: false,
    failed: false,
    unbindSocket: null,
    refreshTimer: null,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  async function init() {
    if (!(await requireAuth())) return;               // returns the user, or null after redirecting

    $("markAllBtn").addEventListener("click", markAllRead);
    $("logoutBtn").addEventListener("click", logout);
    window.addEventListener("pagehide", () => state.unbindSocket?.());
    window.addEventListener("pageshow", (e) => { if (e.persisted) window.location.reload(); });

    await load();
    connectRealtime();
  }

  /* ================= HELPERS ================= */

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

  // Notification links come from the server, and may contain text another user influenced.
  // Only same-origin paths are allowed; `javascript:`, `data:` and other sites fall back.
  function safeLink(link, fallback = FALLBACK_LINK) {
    if (typeof link !== "string" || !link.trim()) return fallback;
    try {
      const url = new URL(link, window.location.origin);
      if (url.origin !== window.location.origin) return fallback;
      return url.pathname + url.search + url.hash;
    } catch {
      return fallback;
    }
  }

  function getImageUrl(path, fallback = DEFAULT_AVATAR) {
    if (!path || typeof path !== "string") return fallback;
    if (/^https?:\/\//i.test(path)) return path;
    return `${window.location.origin}/${path.replace(/^\/+/, "")}`;
  }

  function timeAgo(date) {
    const seconds = Math.round((Date.now() - date.getTime()) / 1000);
    if (seconds < 45) return "just now";
    const steps = [[60, "minute"], [3600, "hour"], [86400, "day"]];
    if (seconds < 86400 * 7) {
      const [size, unit] = seconds < 3600 ? steps[0] : seconds < 86400 ? steps[1] : steps[2];
      const n = Math.max(1, Math.round(seconds / size));
      return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
    }
    return date.toLocaleDateString();
  }

  function showToast(message, type = "info") {
    const container = $("toastContainer");
    if (!container) return;
    const text = String(message).slice(0, 140);
    const toast = h("div", { class: `toast toast-${type}` }, text);
    container.append(toast);
    setTimeout(() => toast.remove(), TOAST_MS);
  }

  function report(err, fallback) {
    console.error(fallback, err);
    const showable = err?.code === "NETWORK" || err?.code === "TIMEOUT";
    showToast(showable && err.message ? err.message : fallback, "error");
  }

  const find = (id) => state.items.find((n) => n._id === id);
  const unreadCount = () => state.items.filter((n) => !n.read).length;

  // A real copy. (The old `[...notifications]` shared the objects, so rollback could not undo anything.)
  const snapshot = () => state.items.map((n) => ({ ...n }));

  function restore(snap) {
    state.items = snap;
    renderAll();
    updateChrome();
  }

  /* ================= RENDERING ================= */

  function setState(node) {
    $("notificationsState").replaceChildren(...(node ? [node] : []));
  }

  function itemEl(n) {
    const type = TYPES.includes(n.type) ? n.type : "";
    const li = h("li", {
      class: `card notif${type ? ` notif--${type}` : ""}${n.read ? "" : " unread"}`,
      dataset: { id: n._id },
    });

    const avatar = h("img", { class: "notif__avatar", alt: "", width: 52, height: 52, loading: "lazy" });
    avatar.addEventListener("error", () => { avatar.src = DEFAULT_AVATAR; }, { once: true });
    avatar.src = getImageUrl(n.sender?.avatar);

    const sender = n.sender?.name || (type === "system" ? "ProConnect" : "Someone");
    const when = new Date(n.createdAt);
    const time = Number.isNaN(when.getTime())
      ? null
      : h("time", { datetime: when.toISOString(), title: when.toLocaleString() }, timeAgo(when));

    const main = h("a", { class: "notif__main", href: safeLink(n.link) },
      avatar,
      h("div", { class: "notif__text" },
        h("div", {},
          n.read ? null : h("span", { class: "visually-hidden" }, "Unread: "),
          h("strong", {}, sender),
          h("span", {}, ` ${n.message || ""}`),
        ),
        time,
      ),
      n.read ? null : h("span", { class: "notif__dot", "aria-hidden": "true" }),
    );
    // Plain link: keyboard, middle-click and "open in new tab" all work.
    // The PUT uses keepalive (see markRead), so it survives the navigation.
    main.addEventListener("click", () => markRead(n._id));

    const actions = h("div", { class: "notif__actions" });
    if (!n.read) {
      const mark = h("button", { type: "button", class: "icon-btn", "aria-label": "Mark as read" }, "✓");
      mark.addEventListener("click", () => markRead(n._id));
      actions.append(mark);
    }
    const del = h("button", { type: "button", class: "icon-btn icon-btn--delete", "aria-label": "Delete notification" }, "✕");
    del.addEventListener("click", () => removeItem(n._id));
    actions.append(del);

    li.append(main, actions);
    return li;
  }

  function renderAll() {
    $("notificationsList").replaceChildren(...state.items.map(itemEl));
  }

  // Replace ONE row, so the others do not flash or replay their animation.
  function refreshRow(id) {
    const item = find(id);
    const row = $("notificationsList").querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (item && row) row.replaceWith(itemEl(item));
  }

  function updateChrome() {
    const unread = unreadCount();
    const badge = $("notificationBadge");
    badge.textContent = unread > 99 ? "99+" : String(unread);
    badge.hidden = unread === 0;

    $("markAllBtn").disabled = unread === 0;
    document.title = `${unread ? `(${unread}) ` : ""}Notifications | ProConnect`;

    if (!state.loading && !state.failed) {
      setState(state.items.length ? null : h("p", { class: "empty-state" }, "No notifications yet"));
    }
  }

  /* ================= DATA ================= */

  async function load({ silent = false } = {}) {
    const list = $("notificationsList");
    list.setAttribute("aria-busy", "true");
    state.loading = true;
    state.failed = false;
    if (!silent) setState(h("p", { class: "loading" }, "Loading..."));

    try {
      const data = await apiGet("/notifications");
      const items = Array.isArray(data) ? data : data?.notifications;
      if (!Array.isArray(items)) throw new Error("Unexpected response");   // not "no notifications"

      state.items = items.filter((n) => n && n._id);
      renderAll();
    } catch (err) {
      console.error("Load error:", err);
      if (!silent) {
        state.failed = true;
        const retry = h("button", { type: "button", class: "btn btn--primary btn--sm" }, "Retry");
        retry.addEventListener("click", () => load());
        setState(h("div", { class: "empty-state" }, h("p", {}, "Couldn't load your notifications."), retry));
      }
    } finally {
      state.loading = false;
      list.setAttribute("aria-busy", "false");
      updateChrome();
    }
  }

  async function markRead(id) {
    const item = find(id);
    if (!item || item.read) return;

    const snap = snapshot();
    item.read = true;                                // optimistic
    refreshRow(id);
    updateChrome();

    try {
      await apiPut(`/notifications/read/${encodeURIComponent(id)}`, undefined, { keepalive: true });
    } catch (err) {
      restore(snap);
      report(err, "Couldn't mark it as read.");
    }
  }

  async function markAllRead() {
    if (!unreadCount()) return;
    const snap = snapshot();
    state.items.forEach((n) => { n.read = true; });
    renderAll();
    updateChrome();

    try {
      await apiPut("/notifications/read/all");
    } catch (err) {
      restore(snap);
      report(err, "Couldn't mark everything as read.");
    }
  }

  async function removeItem(id) {
    const snap = snapshot();
    state.items = state.items.filter((n) => n._id !== id);
    $("notificationsList").querySelector(`[data-id="${CSS.escape(id)}"]`)?.remove();
    updateChrome();

    try {
      await apiDelete(`/notifications/${encodeURIComponent(id)}`);
    } catch (err) {
      restore(snap);
      report(err, "Couldn't delete that notification.");
    }
  }

  /* ================= REALTIME ================= */

  function connectRealtime() {
    const socket = window.socket;                    // created once by utils/socket.js
    if (!socket) return;

    const handlers = {
      notification: (n) => {
        showToast(n?.message || "New notification");
        if (!n?._id) return load({ silent: true });
        if (find(n._id)) return;                     // already have it
        state.items.unshift(n);
        $("notificationsList").prepend(itemEl(n));
        updateChrome();
      },
      // Something changed elsewhere (another tab, another device): refetch quietly.
      notificationUpdate: () => {
        clearTimeout(state.refreshTimer);
        state.refreshTimer = setTimeout(() => load({ silent: true }), REFRESH_DEBOUNCE);
      },
    };

    for (const [event, fn] of Object.entries(handlers)) socket.on(event, fn);
    state.unbindSocket = () => {
      for (const [event, fn] of Object.entries(handlers)) socket.off(event, fn);
    };
  }

  /* ================= SESSION ================= */

  async function logout() {
    if (window.ProConnectAuth?.logout) return window.ProConnectAuth.logout();
    window.clearAuth?.();
    window.location.replace("/auth/login.html");
  }
})();