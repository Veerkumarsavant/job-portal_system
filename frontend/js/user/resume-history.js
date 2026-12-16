 (async () => {
  "use strict";

  const list = document.getElementById("historyList");
  const diff = document.getElementById("diff");
  const authenticatedUser = await window.ProConnectAuth?.requireAuth?.();
  if (!authenticatedUser) return;
  const user = authenticatedUser || (() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "null");
    } catch {
      return null;
    }
  })();
  const uid = String(user?._id || user?.id || "anon");
  const versionsKey = `resumeVersions:${uid}`;
  const resumeKey = `resumeData:${uid}`;

  let versions = [];
  try {
    const stored = JSON.parse(localStorage.getItem(versionsKey) || "[]");
    versions = Array.isArray(stored) ? stored : [];
  } catch {
    versions = [];
  }

  if (!versions.length) {
    list.textContent = "No saved versions yet. Edit your resume to create a version.";
    diff.textContent = "Select a saved version to preview it.";
    return;
  }

  const current = (() => {
    try {
      return JSON.parse(localStorage.getItem(resumeKey) || "{}");
    } catch {
      return {};
    }
  })();

  versions.forEach((version, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn--ghost";
    button.textContent = version.date || `Version ${index + 1}`;
    button.addEventListener("click", () => {
      let snapshot;
      try {
        snapshot = JSON.parse(version.data);
      } catch {
        diff.textContent = "This saved version could not be read.";
        return;
      }

      const fields = ["name", "title", "summary", "skills", "experience", "education", "projects", "certifications"];
      diff.textContent = fields
        .filter((field) => JSON.stringify(snapshot[field] ?? "") !== JSON.stringify(current[field] ?? ""))
        .map((field) => `${field}:\n  Saved: ${JSON.stringify(snapshot[field] ?? "")}\n  Current: ${JSON.stringify(current[field] ?? "")}`)
        .join("\n\n") || "No differences from the current draft.";

      const restore = document.createElement("button");
      list.querySelector("[data-restore]")?.remove();
      restore.type = "button";
      restore.dataset.restore = "true";
      restore.className = "btn btn--primary";
      restore.textContent = "Restore this version";
      restore.addEventListener("click", () => {
        localStorage.setItem(resumeKey, JSON.stringify(snapshot));
        window.location.href = "resume-builder.html";
      });
      list.appendChild(restore);
    });
    list.appendChild(button);
  });
})();
