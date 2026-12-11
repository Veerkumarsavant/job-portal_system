/* builder.js  (resume builder)
   Load order (classic scripts, all `defer`): config.js, utils/api.js, auth.js, pdf.js, builder.js
   Uses: apiGet, apiPost, apiPut, requireAuth, ProConnectAuth (optional), pdfjsLib (for PDF import)

   Main differences from the old file
   - Talks to the API through api.js (the old one hardcoded http://localhost:5000, so every
     save failed in production, and it skipped the login check and token refresh).
   - Autosave is single-flight: edits made while a save is running are queued, so the first
     save can no longer be duplicated into two resumes.
   - Links are validated (javascript: URLs used to reach the page), and the preview is built
     with DOM calls instead of HTML strings.
   - Drafts are stored per user, so the next person on a shared computer does not see them.
   - Server responses are normalised (the API wraps data, and stores skills as an array).
   - Every button in the page now does something (ATS check, cover letter, duplicate, print, clear). */
(() => {
  "use strict";

  /* ================= CONSTANTS ================= */

  const TEMPLATES = ["modern", "classic"];
  const MAX_VERSIONS = 10;
  const INPUT_DEBOUNCE = 300;
  const SERVER_DEBOUNCE = 1000;
  const VERSION_DEBOUNCE = 3000;
  const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
  const MAX_PDF_PAGES = 10;
  const TOAST_MS = 3000;
  const PDF_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

  const ATS_KEYWORDS = [
    "javascript", "react", "node", "mongodb", "express", "api", "frontend",
    "backend", "html", "css", "sql", "aws", "docker", "git",
  ];

  // Top-level text fields: data key -> input id
  const FIELDS = {
    name: "nameInput", title: "titleInput", email: "emailInput", phone: "phoneInput",
    location: "locationInput", linkedin: "linkedinInput", github: "githubInput",
    summary: "summaryInput", skills: "skillsInput",
  };

  // Repeating sections
  const LISTS = {
    experience: {
      container: "experienceContainer", noun: "experience",
      fields: [
        { key: "role", label: "Role" },
        { key: "company", label: "Company" },
        { key: "duration", label: "Duration" },
      ],
    },
    education: {
      container: "educationContainer", noun: "education",
      fields: [
        { key: "degree", label: "Degree" },
        { key: "college", label: "College" },
      ],
    },
    projects: {
      container: "projectsContainer", noun: "project",
      fields: [
        { key: "name", label: "Project name" },
        { key: "description", label: "Description", tag: "textarea" },
      ],
    },
    certifications: {
      container: "certificationContainer", noun: "certification",
      fields: [
        { key: "name", label: "Certificate name" },
        { key: "organization", label: "Organization" },
      ],
    },
  };

  const $ = (id) => document.getElementById(id);
  const str = (v) => (typeof v === "string" ? v : v == null ? "" : String(v));
  const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  /* ================= STATE ================= */

  let resumeData = emptyResume();
  let uid = "";
  let inputTimer;
  let serverTimer;
  let versionTimer;
  let saving = false;
  let dirtyAgain = false;
  let unsaved = false;

  /* ================= DATA HELPERS ================= */

  function emptyResume() {
    return {
      _id: null, template: "modern",
      name: "", title: "", email: "", phone: "", location: "",
      linkedin: "", github: "", summary: "", skills: "",
      isPublic: false,
      experience: [], education: [], projects: [], certifications: [],
    };
  }

  // Accepts our own shape, the API's `{ data: {...} }` envelope, or junk. Always returns a full resume.
  function normalizeResume(raw) {
    const src = raw && typeof raw === "object"
      ? (raw.data && typeof raw.data === "object" ? raw.data : raw)
      : {};

    const list = (value, keys) => Array.isArray(value)
      ? value
          .filter((item) => item && typeof item === "object")
          .map((item) => Object.fromEntries(keys.map((k) => [k, str(item[k])])))
      : [];

    const skills = Array.isArray(src.skills)
      ? src.skills.map((s) => str(s).trim()).filter(Boolean).join(", ")
      : str(src.skills);

    return {
      _id: src._id ? str(src._id) : null,
      template: TEMPLATES.includes(src.template) ? src.template : "modern",
      name: str(src.name), title: str(src.title), email: str(src.email),
      phone: str(src.phone), location: str(src.location),
      linkedin: str(src.linkedin), github: str(src.github),
      summary: str(src.summary), skills,
      isPublic: src.isPublic === true,
      experience: list(src.experience, ["role", "company", "duration"]),
      education: list(src.education, ["degree", "college"]),
      projects: list(src.projects, ["name", "description"]),
      certifications: list(src.certifications, ["name", "organization"]),
    };
  }

  // Only http(s) links survive. `javascript:`, `data:` and friends become "".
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

  const isFilled = (item) => Object.values(item).some((v) => str(v).trim());

  function hasContent(d) {
    return Object.keys(FIELDS).some((k) => str(d[k]).trim()) ||
      Object.keys(LISTS).some((k) => d[k].some(isFilled));
  }

  const skillsArray = (d) => str(d.skills).split(",").map((s) => s.trim()).filter(Boolean);

  /* ================= DOM HELPERS ================= */

  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === "class") el.className = value;
      else if (value !== false && value != null) el.setAttribute(key, value === true ? "" : value);
    }
    el.append(...children.filter((c) => c != null && c !== false));
    return el;
  }

  function showToast(message, type = "info") {
    const container = $("toastContainer");
    if (!container) return;
    const toast = h("div", { class: `toast toast-${type}` }, message);
    container.append(toast);
    setTimeout(() => toast.remove(), TOAST_MS);
  }

  function report(err, fallback) {
    console.error(fallback, err);
    const showable = [400, 409, 413, 422].includes(err?.status) ||
      err?.code === "NETWORK" || err?.code === "TIMEOUT";
    showToast(showable && err.message ? err.message : fallback, "error");
  }

  function showStatus(message, state = "") {
    const el = $("autoSaveStatus");
    if (!el) return;
    el.textContent = message;
    el.dataset.state = state;
  }

  /* ================= PER-USER LOCAL STORAGE ================= */

  const key = (name) => `${name}:${uid || "anon"}`;

  function readJSON(k, fallback) {
    try {
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJSON(k, value) {
    try {
      localStorage.setItem(k, JSON.stringify(value));
      return true;
    } catch {
      return false;                                    // quota exceeded or blocked
    }
  }

  // Old builds used one global key. Adopt it once for this user, then delete it.
  function migrateLegacyStorage() {
    try {
      for (const name of ["resumeData", "resumeVersions"]) {
        const legacy = localStorage.getItem(name);
        if (legacy === null) continue;
        if (localStorage.getItem(key(name)) === null) localStorage.setItem(key(name), legacy);
        localStorage.removeItem(name);
      }
    } catch { /* ignore */ }
  }

  const writeLocal = () => writeJSON(key("resumeData"), resumeData);

  /* ================= PREVIEW ================= */

  function section(title, ...content) {
    return h("div", { class: "resume-section" }, h("h3", {}, title), ...content);
  }

  const emptyNote = (text) => h("p", { class: "empty-state" }, text);

  function previewCard(title, subtitle, extra) {
    return h("div", { class: "preview-card" },
      extra
        ? h("div", { class: "preview-card-header" }, h("h4", {}, title), h("span", {}, extra))
        : h("h4", {}, title),
      subtitle ? h("p", { class: "preview-subtitle" }, subtitle) : null,
    );
  }

  function renderPreview() {
    const preview = $("resumepreview");
    if (!preview) return;
    const d = resumeData;

    preview.className = `resume-preview ${d.template}`;

    const contact = [d.email, d.phone, d.location].filter(Boolean).map((t) => h("span", {}, t));
    const links = [["LinkedIn", safeUrl(d.linkedin)], ["GitHub", safeUrl(d.github)]]
      .filter(([, url]) => url)
      .map(([label, url]) => h("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, label));

    const skills = skillsArray(d).map((s) => h("span", { class: "skill-tag" }, s));

    const experience = d.experience.filter(isFilled).map((i) => previewCard(i.role, i.company, i.duration));
    const education = d.education.filter(isFilled).map((i) => previewCard(i.degree, i.college));
    const certs = d.certifications.filter(isFilled).map((i) => previewCard(i.name, i.organization));
    const projects = d.projects.filter(isFilled).map((i) =>
      h("div", { class: "preview-card" }, h("h4", {}, i.name), h("p", {}, i.description)));

    preview.replaceChildren(
      h("div", { class: "resume-header" },
        h("h2", { class: "resume-name" }, d.name || "Your name"),
        h("p", { class: "resume-title" }, d.title || "Professional title"),
        h("div", { class: "resume-contact" }, ...contact),
        h("div", { class: "resume-links" }, ...links),
      ),
      section("Professional summary", d.summary ? h("p", {}, d.summary) : emptyNote("Add your professional summary")),
      section("Skills", skills.length ? h("div", { class: "skills-list" }, ...skills) : emptyNote("Add your skills")),
      section("Experience", ...(experience.length ? experience : [emptyNote("Add work experience")])),
      section("Education", ...(education.length ? education : [emptyNote("Add education details")])),
      section("Projects", ...(projects.length ? projects : [emptyNote("Add your projects")])),
      section("Certifications", ...(certs.length ? certs : [emptyNote("Add certifications")])),
    );
  }

  /* ================= SCORE ================= */

  // Word-boundary matches: "node" hits "Node.js", "api" hits "APIs", "git" no longer hits "github".
  const keywordPatterns = ATS_KEYWORDS.map(
    (k) => new RegExp(`(^|[^a-z0-9])${escapeRegExp(k)}(?:s|js)?($|[^a-z0-9])`),
  );

  function computeScore(d) {
    const text = `${d.skills} ${d.summary}`.toLowerCase();
    let score = 0;

    if (d.name) score += 10;
    if (d.title) score += 10;
    if (d.email) score += 5;
    if (d.phone) score += 5;
    if (!d.summary) score -= 5;
    if (d.summary.length > 80) score += 15;

    const matched = keywordPatterns.filter((rx) => rx.test(text)).length;
    score += Math.min(matched * 3, 30);

    // Blank "Add experience" rows no longer earn points.
    if (d.experience.some(isFilled)) score += 20;
    if (d.education.some(isFilled)) score += 10;
    if (d.projects.some(isFilled)) score += 10;

    return Math.max(0, Math.min(score, 100));
  }

  function updateScore() {
    const score = computeScore(resumeData);
    const bar = $("scoreBar");
    if (bar) bar.style.width = `${score}%`;
    if ($("scorePercent")) $("scorePercent").textContent = `${score}%`;
    $("scoreTrack")?.setAttribute("aria-valuenow", String(score));
  }

  /* ================= EDITOR ================= */

  function syncInputs() {
    for (const [dataKey, id] of Object.entries(FIELDS)) {
      const el = $(id);
      if (el) el.value = resumeData[dataKey] || "";
    }
    if ($("templateSelect")) $("templateSelect").value = resumeData.template;
    if ($("publicResumeToggle")) {
      $("publicResumeToggle").checked = resumeData.isPublic;
    }
  }

  function collectFields() {
    for (const [dataKey, id] of Object.entries(FIELDS)) {
      const el = $(id);
      if (el) resumeData[dataKey] = el.value.trim();
    }
    if ($("publicResumeToggle")) {
      resumeData.isPublic = $("publicResumeToggle").checked;
    }
  }

  function renderList(name) {
    const cfg = LISTS[name];
    const box = $(cfg.container);
    if (!box) return;

    box.replaceChildren(...resumeData[name].map((item, index) => {
      const inputs = cfg.fields.map((field) => {
        const el = h(field.tag || "input", {
          placeholder: field.label, "aria-label": `${cfg.noun} ${index + 1}: ${field.label}`, maxlength: 500,
        });
        el.value = item[field.key] || "";
        el.addEventListener("input", () => {
          item[field.key] = el.value;
          scheduleCommit();
        });
        return el;
      });

      const remove = h("button", {
        type: "button", class: "btn btn--danger btn--sm",
        "aria-label": `Remove ${cfg.noun} ${index + 1}`,
      }, "Remove");
      remove.addEventListener("click", () => {
        resumeData[name].splice(index, 1);
        renderList(name);
        commit();
      });

      return h("div", { class: "dynamic-group" }, ...inputs, remove);
    }));
  }

  function addListItem(name) {
    const blank = Object.fromEntries(LISTS[name].fields.map((f) => [f.key, ""]));
    resumeData[name].push(blank);
    renderList(name);
    commit();
    focusLastGroup(name);
  }

  function focusLastGroup(name) {
    const groups = $(LISTS[name].container)?.querySelectorAll(".dynamic-group");
    groups?.[groups.length - 1]?.querySelector("input, textarea")?.focus();
  }

  function renderEverything() {
    syncInputs();
    Object.keys(LISTS).forEach(renderList);
    renderPreview();
    updateScore();
    renderVersions();
  }

  /* ================= COMMIT + SAVE ================= */

  function scheduleCommit() {
    clearTimeout(inputTimer);
    inputTimer = setTimeout(commit, INPUT_DEBOUNCE);
  }

  function commit() {
    clearTimeout(inputTimer);
    collectFields();
    renderPreview();
    updateScore();
    queueSave();
  }

  function queueSave() {
    unsaved = true;
    showStatus("Saving...");
    if (!writeLocal()) showToast("Browser storage is full: changes are not kept on this device.", "error");

    clearTimeout(versionTimer);
    versionTimer = setTimeout(saveVersion, VERSION_DEBOUNCE);

    clearTimeout(serverTimer);
    serverTimer = setTimeout(() => saveToServer(), SERVER_DEBOUNCE);
  }

  // One save at a time. Edits made during a save set `dirtyAgain` and trigger exactly one follow-up,
  // which by then has the new _id, so it is a PUT instead of a second POST.
  async function saveToServer(options = {}) {
    if (!navigator.onLine) {
      showStatus("Offline: saved on this device", "warn");
      return;
    }
    if (saving) {
      dirtyAgain = true;
      return;
    }

    saving = true;
    dirtyAgain = false;
    try {
      const payload = { ...resumeData, skills: skillsArray(resumeData) };
      const response = resumeData._id
        ? await apiPut(`/resume/${encodeURIComponent(resumeData._id)}`, payload, options)
        : await apiPost("/resume", payload, options);

      const saved = response?.data ?? response;
      if (!resumeData._id && saved?._id) {
        resumeData._id = str(saved._id);
        writeLocal();
      }
      if (!dirtyAgain) {
        unsaved = false;
        showStatus("Saved", "saved");
      }
    } catch (err) {
      console.error("Server save failed:", err);
      showStatus("Save failed ⚠", "error");
    } finally {
      saving = false;
      if (dirtyAgain) {
        dirtyAgain = false;
        saveToServer();
      }
    }
  }

  // Leaving the page (or backgrounding the tab) must not lose the last few edits.
  function flush() {
    if (!unsaved) return;
    clearTimeout(inputTimer);
    clearTimeout(serverTimer);
    collectFields();
    writeLocal();
    saveToServer({ keepalive: true });
  }

  /* ================= VERSIONS ================= */

  const readVersions = () => {
    const v = readJSON(key("resumeVersions"), []);
    return Array.isArray(v) ? v : [];
  };

  function saveVersion() {
    const versions = readVersions();
    const current = JSON.stringify(resumeData);
    if (versions[0]?.data === current) return;

    versions.unshift({ date: new Date().toLocaleString(), data: current });
    writeJSON(key("resumeVersions"), versions.slice(0, MAX_VERSIONS));
    renderVersions();
  }

  function renderVersions() {
    const box = $("versionTimeline");
    if (!box) return;
    const versions = readVersions();

    if (!versions.length) {
      box.replaceChildren(emptyNote("No versions yet"));
      return;
    }

    box.replaceChildren(...versions.map((version, index) => {
      const btn = h("button", {
        type: "button", class: "timeline-item",
        "aria-label": `Restore version from ${version.date}`,
      }, `🕒 ${version.date}`);
      btn.addEventListener("click", () => restoreVersion(index));
      return btn;
    }));
  }

  function restoreVersion(index) {
    const version = readVersions()[index];
    if (!version) return;

    let restored;
    try {
      restored = normalizeResume(JSON.parse(version.data));
    } catch {
      return showToast("That version could not be read.", "error");
    }

    saveVersion();                                  // keep what you have now, so Restore is reversible
    restored._id = resumeData._id;                  // restore the CONTENT into the resume you are editing
    resumeData = restored;
    renderEverything();
    queueSave();
    showStatus("Version restored", "saved");
  }

  /* ================= LOADING ================= */

  async function loadResumeFromURL() {
    const params = new URLSearchParams(window.location.search);
    let id = params.get("id");
    if (!id) id = window.location.pathname.match(/\/resume\/([^/]+)$/)?.[1] || "";
    if (!id || id === resumeData._id) return;

    try {
      const response = await apiGet(`/resume/${encodeURIComponent(id)}`);
      const loaded = normalizeResume(response);
      if (!loaded._id) loaded._id = id;

      saveVersion();
      resumeData = loaded;
      renderEverything();
      writeLocal();
      showStatus("Loaded", "saved");
    } catch (err) {
      report(err, "Couldn't load that resume.");
    }
  }

  /* ================= TEXT TOOLS ================= */

  function draftSummary() {
    const existing = $("summaryInput").value.trim();
    if (existing && !confirm("Replace your current summary with a generated draft?")) return;

    collectFields();
    $("summaryInput").value =
      `Experienced ${resumeData.title || "professional"} with strong expertise in ` +
      `${resumeData.skills || "modern technologies"}. Passionate about building scalable ` +
      "applications and delivering impactful solutions.";
    commit();
  }

  const STOP = new Set(("a an and are as at be been but by can do for from has have if in into is it its of on or our " +
    "that the their them they this to was we will with you your not all any more most other such than then there these " +
    "those through over under about after before between both each few how what when where which while who why would " +
    "should could may might shall").split(" "));

  const GENERIC = new Set(("experience work working team teams ability skills skill looking responsibilities requirements " +
    "required preferred strong years year knowledge understanding role job candidate position company using build building " +
    "develop developing development including etc plus must good great excellent new well also ensure support across " +
    "within related degree bachelor bachelors science opportunity environment").split(" "));

  const tokenize = (text) =>
    text.toLowerCase().match(/[a-z][a-z0-9.+#]*[a-z0-9+#]|[a-z]/g) || [];

  function extractKeywords(text, limit = 20) {
    const counts = new Map();
    for (const word of tokenize(text)) {
      if (word.length < 3 || STOP.has(word) || GENERIC.has(word)) continue;
      counts.set(word, (counts.get(word) || 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, limit)
      .map(([word]) => word);
  }

  function resumePlainText(d) {
    return [
      d.title, d.summary, d.skills,
      ...d.experience.flatMap((i) => [i.role, i.company]),
      ...d.education.flatMap((i) => [i.degree, i.college]),
      ...d.projects.flatMap((i) => [i.name, i.description]),
      ...d.certifications.flatMap((i) => [i.name, i.organization]),
    ].join(" ");
  }

  // Keyword coverage: how many of the job description's most frequent terms appear in the resume.
  function analyzeJob({ jobDescription, resume }) {
    const keywords = extractKeywords(str(jobDescription));
    const have = new Set(tokenize(resumePlainText(resume)));
    const hit = (kw) => have.has(kw) || have.has(`${kw}s`) || (kw.endsWith("s") && have.has(kw.slice(0, -1)));

    const matched = keywords.filter(hit);
    const missing = keywords.filter((kw) => !hit(kw));
    const score = keywords.length ? Math.round((matched.length / keywords.length) * 100) : 0;
    return { score, matched, missing, total: keywords.length };
  }

  function buildCoverLetter(d, role) {
    const position = role || d.title || "the open position";
    const skills = skillsArray(d).slice(0, 5);
    const project = d.projects.find(isFilled);
    const job = d.experience.find(isFilled);

    const paragraphs = [
      "Dear Hiring Manager,",
      `I am writing to apply for the ${position} role. ${d.summary || ""}`.trim(),
      [
        skills.length ? `My skills include ${skills.join(", ")}.` : "",
        job?.role ? `Most recently I worked as ${job.role}${job.company ? ` at ${job.company}` : ""}.` : "",
        project?.name ? `One project I am proud of is ${project.name}${project.description ? `: ${project.description}` : "."}` : "",
      ].filter(Boolean).join(" "),
      "Thank you for your time and consideration. I would welcome the chance to discuss how I can contribute to your team.",
      ["Sincerely,", d.name, [d.email, d.phone].filter(Boolean).join(" | ")].filter(Boolean).join("\n"),
    ];
    return paragraphs.filter(Boolean).join("\n\n");
  }

  /* ================= IMPORT (PDF / TXT) ================= */

  const CITIES = ["Dharwad", "Bangalore", "Mumbai", "Delhi", "Pune", "Hyderabad", "Chennai"];
  const TITLES = [
    "Data Analyst", "Software Engineer", "Frontend Developer", "Backend Developer",
    "Full Stack Developer", "Web Developer", "Data Scientist", "Intern",
  ];
  const KNOWN_SKILLS = [
    "HTML", "CSS", "JavaScript", "React", "Node.js", "MongoDB", "Express", "Python", "Java", "SQL",
    "Excel", "Power BI", "Tableau", "Machine Learning", "AI", "Pandas", "NumPy", "Matplotlib",
  ];

  // Heuristic parser. The lists above are only a starting point: extend them for your users.
  function parseResumeText(raw) {
    const text = str(raw).replace(/\r/g, "\n").replace(/\t/g, " ").replace(/[ ]{2,}/g, " ");
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    const lower = text.toLowerCase();
    const out = emptyResume();

    out.email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || "";
    out.phone = text.match(/(\+91[\s-]?\d{5}[\s-]?\d{5})|(\d{10})/)?.[0] || "";
    out.linkedin = text.match(/(https?:\/\/)?(www\.)?linkedin\.com\/[^\s]+/i)?.[0] || "";
    out.github = text.match(/(https?:\/\/)?(www\.)?github\.com\/[^\s]+/i)?.[0] || "";

    const notNames = ["summary", "skills", "education", "projects", "experience", "certificate", "resume"];
    out.name = lines.find((line) =>
      line.length > 5 && line.length < 30 && /^[A-Za-z\s]+$/.test(line) &&
      !notNames.some((w) => line.toLowerCase().includes(w))) || "";

    out.title = TITLES.find((t) => lower.includes(t.toLowerCase())) || "";
    out.location = CITIES.find((c) => lower.includes(c.toLowerCase())) || "";

    // Word-boundary matching: "AI" no longer matches "maintain", "Java" no longer matches "JavaScript".
    out.skills = KNOWN_SKILLS
      .filter((s) => new RegExp(`(^|[^a-z0-9])${escapeRegExp(s.toLowerCase())}($|[^a-z0-9])`).test(lower))
      .join(", ");

    const summaryAt = lines.findIndex((l) => l.length < 40 && /summary|profile|objective/i.test(l));
    if (summaryAt !== -1) {
      out.summary = lines.slice(summaryAt + 1, summaryAt + 4).join(" ").replace(/[•]/g, "").substring(0, 300);
    }

    const expWords = ["intern", "developer", "engineer", "analyst", "software"];
    const expBlock = ["skills", "summary", "@", "python", "sql", "excel", "tableau", "power bi"];
    const seen = new Set();
    for (const line of lines) {
      const l = line.toLowerCase();
      if (out.experience.length >= 4) break;
      if (!expWords.some((w) => l.includes(w)) || line.length <= 12 || line.length >= 90) continue;
      if (expBlock.some((w) => l.includes(w)) || seen.has(line)) continue;
      seen.add(line);
      out.experience.push({ role: line, company: "", duration: line.match(/(20\d{2}).?(20\d{2}|present)/i)?.[0] || "" });
    }

    const eduWords = ["bachelor", "b.sc", "bca", "computer science", "engineering"];
    for (const line of lines) {
      if (out.education.length >= 4) break;
      if (!eduWords.some((w) => line.toLowerCase().includes(w)) || line.length <= 10 || line.length >= 120) continue;
      if (out.education.some((e) => e.degree === line)) continue;
      out.education.push({ degree: line, college: "" });
    }

    const projWords = ["dashboard", "analysis", "system", "application", "website"];
    const projBlock = ["@", "linkedin", "skills"];
    for (const line of lines) {
      if (out.projects.length >= 6) break;
      const l = line.toLowerCase();
      if (!projWords.some((w) => l.includes(w)) || line.length <= 15 || line.length >= 100) continue;
      if (projBlock.some((w) => l.includes(w))) continue;
      const name = line.replace(/^[-•]\s*/, "");
      if (out.projects.some((p) => p.name === name)) continue;
      out.projects.push({ name, description: "" });
    }

    const certWords = ["certificate", "certification", "course", "forage", "bootcamp"];
    for (const line of lines) {
      if (out.certifications.length >= 6) break;
      if (!certWords.some((w) => line.toLowerCase().includes(w)) || line.length <= 10 || line.length >= 120) continue;
      if (out.certifications.some((c) => c.name === line)) continue;
      out.certifications.push({ name: line, organization: "" });
    }

    return normalizeResume(out);
  }

  async function extractPdfText(file) {
    if (!window.pdfjsLib) throw new Error("The PDF reader did not load. Check your connection and reload.");
    // pdf.js 3.x refuses to run without a worker URL (the old code never set one).
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER;

    const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    let text = "";
    for (let i = 1; i <= Math.min(pdf.numPages, MAX_PDF_PAGES); i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      let lastY = null;
      for (const item of content.items) {
        if (lastY !== null && Math.abs(item.transform[5] - lastY) > 5) text += "\n";
        text += `${item.str} `;
        lastY = item.transform[5];
      }
      text += "\n\n";
    }
    return text;
  }

  async function importResume() {
    const input = $("resumeFile");
    const button = $("uploadBtn");
    const file = input?.files?.[0];

    if (!file) return showToast("Select a resume file first.", "error");
    if (file.size > MAX_UPLOAD_BYTES) return showToast("File must be under 5 MB.", "error");

    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    const isText = file.type.startsWith("text/") || /\.txt$/i.test(file.name);
    if (!isPdf && !isText) {
      return showToast("Only PDF or TXT files can be read. For a Word file, export it to PDF first.", "error");
    }

    collectFields();
    if (hasContent(resumeData) &&
        !confirm("Replace the resume you are editing with this file? The current version stays in the Version Timeline.")) {
      return;
    }

    button.disabled = true;
    button.textContent = "Reading file...";
    try {
      const text = isPdf ? await extractPdfText(file) : await file.text();
      saveVersion();                                  // snapshot BEFORE replacing anything
      resumeData = { ...parseResumeText(text), _id: resumeData._id, template: resumeData.template };
      renderEverything();
      queueSave();
      showToast("Resume imported. Please review every section.", "success");
    } catch (err) {
      report(err, "Couldn't read that file.");
    } finally {
      button.disabled = false;
      button.textContent = "Import resume";
      input.value = "";
    }
  }

  /* ================= ACTIONS ================= */

  function printResume() {
    const original = document.title;
    document.title = resumeData.name || "Resume";
    window.addEventListener("afterprint", () => { document.title = original; }, { once: true });
    window.print();
  }

  async function copyText(text, okMessage) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(okMessage, "success");
    } catch {
      window.prompt("Copy this manually:", text);
    }
  }

  async function shareResume() {
    collectFields();
    if (!resumeData.isPublic) {
      return showToast("Enable public sharing before copying a link.", "error");
    }
    clearTimeout(serverTimer);
    await saveToServer();
    if (!resumeData._id) return showToast("Save the resume first.", "error");
    if (unsaved) return showToast("Wait for the resume to finish saving, then try again.", "error");
    copyText(
      `${window.API}/resume/${resumeData._id}/public`,
      "Share link copied"
    );
  }

  async function duplicateResume() {
    collectFields();
    if (!hasContent(resumeData)) return showToast("Nothing to duplicate yet.", "error");

    clearTimeout(serverTimer);
    await saveToServer();                             // make sure the original is stored first
    saveVersion();
    resumeData = { ...normalizeResume(JSON.parse(JSON.stringify(resumeData))), _id: null };
    resumeData.isPublic = false;
    renderEverything();
    queueSave();                                      // POSTs the copy and stores its new id
    showToast("Duplicated. You are now editing the copy.", "success");
  }

  function clearResume() {
    if (!hasContent(resumeData)) return;
    if (!confirm("Clear this resume? You can bring it back from the Version Timeline.")) return;
    collectFields();
    saveVersion();
    resumeData = { ...emptyResume(), _id: resumeData._id, template: resumeData.template };
    renderEverything();
    queueSave();
    showToast("Resume cleared. Restore it from the Version Timeline.", "info");
  }

  function runAtsCheck() {
    collectFields();
    const jobDescription = $("jobDescriptionInput").value.trim();
    if (!jobDescription) return showToast("Paste a job description first.", "error");

    const { score, matched, missing, total } = analyzeJob({ jobDescription, resume: resumeData });
    $("atsMatch").textContent = `${score}%`;

    const chips = (words, extra = "") => words.length
      ? h("div", { class: "skills-list" }, ...words.map((w) => h("span", { class: `skill-tag ${extra}` }, w)))
      : h("p", { class: "hint" }, "None");

    $("atsDetails").replaceChildren(
      h("p", { class: "hint" }, `Checked the ${total} most frequent terms in the job description.`),
      h("h3", {}, "In your resume"), chips(matched),
      h("h3", {}, "Missing"), chips(missing, "skill-tag--missing"),
    );
  }

  function generateCover() {
    collectFields();
    $("coverLetterPreview").value = buildCoverLetter(resumeData, $("targetRoleInput").value.trim());
  }

  /* ================= INIT ================= */

  function syncNetwork() {
    const el = $("syncStatus");
    if (!el) return;
    el.hidden = navigator.onLine;
    el.textContent = navigator.onLine ? "" : "Offline: edits stay on this device";
  }

  function bindEvents() {
    Object.values(FIELDS).forEach((id) => $(id)?.addEventListener("input", scheduleCommit));

    $("templateSelect")?.addEventListener("change", (e) => {
      resumeData.template = TEMPLATES.includes(e.target.value) ? e.target.value : "modern";
      commit();
    });
    $("publicResumeToggle")?.addEventListener("change", commit);

    const on = (id, fn) => $(id)?.addEventListener("click", fn);
    on("rewriteBtn", draftSummary);
    on("downloadBtn", printResume);
    on("printResumeBtn", printResume);
    on("shareBtn", shareResume);
    on("duplicateResumeBtn", duplicateResume);
    on("clearResumeBtn", clearResume);
    on("uploadBtn", importResume);
    on("analyzeJobBtn", runAtsCheck);
    on("generateCoverBtn", generateCover);
    on("copyCoverBtn", () => {
      const text = $("coverLetterPreview").value.trim();
      if (text) copyText(text, "Cover letter copied");
    });
    on("addExperienceBtn", () => addListItem("experience"));
    on("addEducationBtn", () => addListItem("education"));
    on("addProjectBtn", () => addListItem("projects"));
    on("addCertificationBtn", () => addListItem("certifications"));

    window.addEventListener("online", () => { syncNetwork(); if (unsaved) saveToServer(); });
    window.addEventListener("offline", syncNetwork);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
    window.addEventListener("pagehide", flush);
  }

  async function init() {
    // requireAuth() returns the user, or null after redirecting a logged-out visitor.
    const user = await requireAuth();
    if (!user) return;

    uid = str(user._id || user.id);
    migrateLegacyStorage();
    resumeData = normalizeResume(readJSON(key("resumeData"), null));

    renderEverything();
    bindEvents();
    syncNetwork();
    await loadResumeFromURL();
  }

  window.ResumeBuilder = { parseResumeText, computeScore, analyzeJob, buildCoverLetter, safeUrl, normalizeResume };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();