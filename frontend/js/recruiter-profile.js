/* recruiter-profile.js
   Load order (classic scripts, all `defer`): config.js, utils/api.js, auth.js, recruiter-profile.js
   Uses: apiGet, apiPut, apiRequest, ProConnectAuth.requireRole (or requireAuth)

   Replaces the inline script. Main differences:
   - Uses api.js: no hardcoded localhost, token refresh works, errors reach the user.
   - Role check: only recruiters stay on the page. (UI only: the API must enforce it too.)
   - Save/Cancel flow: a failed save keeps you in edit mode with your edits, Cancel restores.
   - Applicant data is never put into HTML or attributes: the resume `href` and the job id
     used to be injected as strings, which allowed attribute injection.
   - The "Rejected" stat (applicants minus interviews) counted every pending applicant as
     rejected. It now shows what the numbers actually mean. */
(() => {
  "use strict";

  const MAX_LOGO_BYTES = 2 * 1024 * 1024;
  const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];    // not SVG: it can carry script
  const UPLOAD_TIMEOUT = 60000;
  const TOAST_MS = 3000;
  const STATUS_CLASSES = ["pending", "shortlisted", "interview", "rejected", "hired", "accepted"];

  const $ = (id) => document.getElementById(id);

  const FIELDS = {
    companyName: "companyName",
    industry: "industry",
    location: "location",
    website: "companyWebsite",
    about: "aboutText",
  };

  const state = {
    original: {},          // last values known to be saved (used by Cancel and the unsaved-changes check)
    editing: false,
    saving: false,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  /* ================= HELPERS ================= */

  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === "class") el.className = value;
      else if (value !== false && value != null) el.setAttribute(key, value === true ? "" : value);
    }
    el.append(...children.filter((c) => c != null && c !== false));
    return el;
  }

  const str = (v) => (typeof v === "string" ? v : v == null ? "" : String(v));

  // The API wraps some responses as { data: ... } and returns others bare.
  const unwrap = (res) => (res && !Array.isArray(res) && typeof res === "object" && "data" in res ? res.data : res);
  const asList = (res) => {
    const v = unwrap(res);
    return Array.isArray(v) ? v : [];
  };

  function showToast(message, type = "info") {
    const container = $("toastContainer");
    if (!container) return;
    const toast = h("div", { class: `toast toast-${type}` }, message);
    container.append(toast);
    setTimeout(() => toast.remove(), TOAST_MS);
  }

  function report(err, fallback) {
    console.error(fallback, err);
    const showable = [400, 409, 413, 415, 422].includes(err?.status) ||
      err?.code === "NETWORK" || err?.code === "TIMEOUT";
    showToast(showable && err.message ? err.message : fallback, "error");
  }

  // Only http(s) links are ever used in href/src. Bare domains get https://.
  function safeUrl(value) {
    const v = str(value).trim();
    if (!v) return "";
    const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
    try {
      const url = new URL(withScheme);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch {
      return "";
    }
  }

  // Uploaded files live on the API's origin (the old code prefixed http://localhost:5000).
  function assetUrl(path) {
    const p = str(path).trim();
    if (!p) return "";
    if (/^https?:\/\//i.test(p)) return safeUrl(p);
    if (/^[a-z][a-z0-9+.-]*:/i.test(p)) return "";               // javascript:, data:, file: ... never a file path
    if (!p.startsWith("/")) return safeUrl(`${apiOrigin()}/${p}`);
    return safeUrl(`${apiOrigin()}${p}`);
  }

  function apiOrigin() {
    try {
      return new URL(window.getApiBase?.() || "/api", window.location.origin).origin;
    } catch {
      return window.location.origin;
    }
  }

  // Self-contained placeholder (no third-party image service, works offline).
  function placeholderLogo(name) {
    const letter = (str(name).match(/[A-Za-z0-9]/) || ["C"])[0].toUpperCase();
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">' +
      '<rect width="100" height="100" fill="#6366f1"/>' +
      '<text x="50" y="66" font-family="Arial,sans-serif" font-size="48" font-weight="700" ' +
      `fill="#fff" text-anchor="middle">${letter}</text></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }

  function setLogo(path, name, { bust = false } = {}) {
    const img = $("logoPreview");
    const url = assetUrl(path);
    img.alt = name ? `${name} logo` : "Company logo";
    img.addEventListener("error", () => { img.src = placeholderLogo(name); }, { once: true });
    img.src = url ? (bust ? `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}` : url) : placeholderLogo(name);
  }

  /* ================= INIT ================= */

  async function init() {
    // Returns the user, or null after redirecting. UI gate only: the API must check the role too.
    const user = window.ProConnectAuth?.requireRole
      ? await window.ProConnectAuth.requireRole("recruiter")
      : await requireAuth();
    if (!user) return;

    bindUI();
    setLogo("", "");

    // allSettled: one failing section never blocks (or logs out) the others.
    await Promise.allSettled([loadProfile(), loadStats(), loadJobs(), loadApplications()]);
  }

  function bindUI() {
    $("editBtn").addEventListener("click", enterEdit);
    $("cancelBtn").addEventListener("click", cancelEdit);
    $("profileForm").addEventListener("submit", (e) => {
      e.preventDefault();                              // Enter key saves; the page never reloads
      saveProfile();
    });
    $("profileForm").addEventListener("keydown", (e) => {
      if (e.key === "Escape" && state.editing) cancelEdit();
    });

    $("uploadLogoBtn").addEventListener("click", () => $("logoInput").click());
    $("logoInput").addEventListener("change", uploadLogo);

    $("logoutBtn").addEventListener("click", () => {
      if (window.ProConnectAuth?.logout) return window.ProConnectAuth.logout();
      window.clearAuth?.();
      window.location.replace("/auth/login.html");
    });

    window.addEventListener("beforeunload", (e) => {
      if (state.editing && isDirty()) {
        e.preventDefault();
        e.returnValue = "";
      }
    });
  }

  /* ================= PROFILE ================= */

  const readForm = () => Object.fromEntries(
    Object.entries(FIELDS).map(([key, id]) => [key, $(id).value.trim()]),
  );

  function fillForm(data) {
    for (const [key, id] of Object.entries(FIELDS)) $(id).value = str(data[key]);
  }

  const isDirty = () => {
    const now = readForm();
    return Object.keys(FIELDS).some((k) => now[k] !== str(state.original[k]).trim());
  };

  function setEditing(on) {
    state.editing = on;
    $("profileForm").classList.toggle("is-editing", on);
    for (const id of Object.values(FIELDS)) $(id).readOnly = !on;
    $("editBtn").hidden = on;
    $("saveBtn").hidden = !on;
    $("cancelBtn").hidden = !on;
    clearFieldError();
  }

  function enterEdit() {
    setEditing(true);
    $("companyName").focus();
  }

  function cancelEdit() {
    fillForm(state.original);                          // the old code kept `originalData` but never used it
    setEditing(false);
    $("editBtn").focus();
  }

  function clearFieldError() {
    document.querySelectorAll(".field-error").forEach((el) => el.remove());
    document.querySelectorAll('[aria-invalid="true"]').forEach((el) => el.removeAttribute("aria-invalid"));
  }

  function fieldError(id, message) {
    clearFieldError();
    const input = $(id);
    input.setAttribute("aria-invalid", "true");
    const note = h("p", { class: "field-error", id: `${id}-error`, role: "alert" }, message);
    input.setAttribute("aria-describedby", note.id);
    input.closest(".field").append(note);
    input.focus();
  }

  async function loadProfile() {
    try {
      const data = unwrap(await apiGet("/recruiter/profile"));
      if (!data || typeof data !== "object") throw new Error("Unexpected profile response");

      state.original = {
        companyName: str(data.companyName),
        industry: str(data.industry),
        location: str(data.location),
        website: str(data.website),
        about: str(data.about),
        logo: str(data.logo),
      };
      fillForm(state.original);
      setLogo(state.original.logo, state.original.companyName);
    } catch (err) {
      report(err, "Couldn't load your company profile.");
    }
  }

  async function saveProfile() {
    if (state.saving || !state.editing) return;

    const values = readForm();
    if (!values.companyName) return fieldError("companyName", "Company name is required.");

    let website = "";
    if (values.website) {
      website = safeUrl(values.website);
      if (!website) return fieldError("companyWebsite", "Enter a valid website address, like example.com.");
    }

    state.saving = true;
    $("saveBtn").disabled = true;
    try {
      await apiPut("/recruiter/profile", { ...values, website });

      state.original = { ...state.original, ...values, website };
      fillForm(state.original);
      setEditing(false);                               // only after the server accepted it
      setLogo(state.original.logo, state.original.companyName);
      showToast("Profile updated", "success");
      $("editBtn").focus();
    } catch (err) {
      report(err, "Couldn't save your profile. Your changes are still here.");   // stays in edit mode
    } finally {
      state.saving = false;
      $("saveBtn").disabled = false;
    }
  }

  async function uploadLogo() {
    const input = $("logoInput");
    const file = input.files[0];
    if (!file) return;

    if (!LOGO_TYPES.includes(file.type)) {
      input.value = "";
      return showToast("Logo must be a PNG, JPEG or WebP image.", "error");
    }
    if (file.size > MAX_LOGO_BYTES) {
      input.value = "";
      return showToast("Logo must be under 2 MB.", "error");
    }

    const body = new FormData();
    body.append("logo", file);

    try {
      const data = unwrap(await apiRequest("/recruiter/upload-logo", { method: "POST", body, timeout: UPLOAD_TIMEOUT }));
      if (!data?.logo) throw new Error("Logo URL missing from response");

      state.original.logo = str(data.logo);
      setLogo(state.original.logo, state.original.companyName, { bust: true });
      showToast("Logo uploaded", "success");
    } catch (err) {
      report(err, "Logo upload failed.");
    } finally {
      input.value = "";                                // lets the same file be chosen again
    }
  }

  /* ================= STATS ================= */

  async function loadStats() {
    try {
      const data = unwrap(await apiGet("/recruiter/stats")) || {};
      const applicants = Number(data.applicants) || 0;
      const interviews = Number(data.interviews) || 0;

      $("statTotal").textContent = String(applicants);
      $("statInterviews").textContent = String(interviews);

      // Show "Rejected" only if the API really provides it. Otherwise say what the maths means:
      // applicants minus interviews includes people nobody has decided on yet.
      if (Number.isFinite(Number(data.rejected)) && data.rejected !== null && data.rejected !== undefined) {
        $("statThird").textContent = String(Number(data.rejected));
        $("statThirdLabel").textContent = "Rejected";
      } else {
        $("statThird").textContent = String(Math.max(0, applicants - interviews));
        $("statThirdLabel").textContent = "Not interviewed";
      }
    } catch (err) {
      console.error("Stats load failed:", err);
      showToast("Couldn't load your stats.", "error");
    }
  }

  /* ================= JOBS ================= */

  function sectionError(message, retry) {
    const button = h("button", { type: "button", class: "btn btn--primary btn--sm" }, "Retry");
    button.addEventListener("click", retry);
    return h("div", { class: "empty-state" }, h("p", {}, message), button);
  }

  async function loadJobs() {
    const box = $("jobsContainer");
    box.setAttribute("aria-busy", "true");
    try {
      const jobs = asList(await apiGet("/jobs/my"));

      if (!jobs.length) {
        box.replaceChildren(h("p", { class: "empty-state" }, "No jobs posted yet"));
        return;
      }

      box.replaceChildren(...jobs.filter((job) => job && job._id).map((job) => {
        const title = job.title || "Untitled job";
        return h("article", { class: "job-card" },
          h("h3", {}, title),
          h("p", {}, `${job.location || "Remote"} • ${job.salary || "Not specified"}`),
          h("a", {
            class: "btn btn--primary btn--sm",
            href: `/recruiter/applicants.html?jobId=${encodeURIComponent(job._id)}`,   // a real link, no inline handler
            "aria-label": `View applicants for ${title}`,
          }, "View applicants"),
        );
      }));
    } catch (err) {
      console.error("Jobs load failed:", err);
      box.replaceChildren(sectionError("Couldn't load your jobs.", loadJobs));
    } finally {
      box.setAttribute("aria-busy", "false");
    }
  }

  /* ================= APPLICATIONS ================= */

  const messageRow = (node) => h("tr", {}, h("td", { colspan: 4, class: "empty-state" }, node));

  function statusBadge(raw) {
    const text = str(raw) || "Pending";
    const slug = text.toLowerCase().replace(/[^a-z]/g, "");
    const cls = STATUS_CLASSES.includes(slug) ? ` status--${slug}` : "";
    return h("span", { class: `status${cls}` }, text);
  }

  function resumeCell(resume) {
    const url = assetUrl(resume);                      // applicant-controlled: only http(s) survives
    return url
      ? h("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, "View")
      : "No resume";
  }

  async function loadApplications() {
    const body = $("applicationsTable");
    body.replaceChildren(messageRow("Loading..."));
    try {
      const apps = asList(await apiGet("/applications/recruiter"));

      if (!apps.length) {
        body.replaceChildren(messageRow("No applications found"));
        return;
      }

      body.replaceChildren(...apps.map((app) => h("tr", {},
        h("td", {}, app.applicant?.name || "N/A"),
        h("td", {}, app.job?.title || "N/A"),
        h("td", {}, statusBadge(app.status)),
        h("td", {}, resumeCell(app.applicant?.resume)),
      )));
    } catch (err) {
      console.error("Applications load failed:", err);
      body.replaceChildren(messageRow(sectionError("Couldn't load applications.", loadApplications)));
    }
  }
})();