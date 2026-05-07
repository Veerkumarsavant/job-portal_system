let resumeId = localStorage.getItem("resumeId");
let resumeData = {};

document.addEventListener("DOMContentLoaded", () => {
  loadResume();
  attachListeners();
});

/* ---------- LOAD RESUME ---------- */
async function loadResume() {
  if (!resumeId) return;

  const data = await api(`/resume/${resumeId}`);
  resumeData = data.data || {};

  document.getElementById("nameInput").value = resumeData.name || "";
  document.getElementById("titleInput").value = resumeData.title || "";
  document.getElementById("summaryInput").value = resumeData.summary || "";
  document.getElementById("skillsInput").value =
    (resumeData.skills || []).join(", ");

  render();
}

/* ---------- LISTENERS ---------- */
function attachListeners() {

  ["nameInput","titleInput","summaryInput","skillsInput"]
    .forEach(id => {
      document.getElementById(id)
        .addEventListener("input", updateData);
    });

}

/* ---------- UPDATE DATA ---------- */
function updateData() {

  resumeData.name = document.getElementById("nameInput").value;
  resumeData.title = document.getElementById("titleInput").value;
  resumeData.summary = document.getElementById("summaryInput").value;
  resumeData.skills =
    document.getElementById("skillsInput").value
      .split(",")
      .map(s => s.trim());

  render();
}

/* ---------- LIVE PREVIEW ---------- */
function render() {

  const preview = document.getElementById("preview");

  preview.innerHTML = `
    <h1>${resumeData.name || ""}</h1>
    <h4>${resumeData.title || ""}</h4>
    <p>${resumeData.summary || ""}</p>

    <h3>Skills</h3>
    <ul>
      ${(resumeData.skills || [])
        .map(skill => `<li>${skill}</li>`)
        .join("")}
    </ul>
  `;
}

/* ---------- AUTO SAVE ---------- */
setInterval(async () => {

  if (!resumeId) return;

  document.getElementById("autoSaveStatus").innerText = "Saving...";

  await api("/resume/save", "POST", {
    resumeId,
    data: resumeData
  });

  document.getElementById("autoSaveStatus").innerText = "Saved";

}, 5000);

/* ---------- AI REWRITE ---------- */
async function rewriteWithAI() {

  const result = await api("/ai/rewrite", "POST", {
    provider: "openai",
    resumeText: resumeData.summary
  });

  resumeData.summary = result.rewrittenResume;
  document.getElementById("summaryInput").value =
    result.rewrittenResume;

  render();
}

/* ---------- DOWNLOAD ---------- */
function downloadResume() {
  window.open(`http://localhost:5000/api/resume/${resumeId}/download`);
}

/* ---------- SHARE ---------- */
async function shareResume() {
  const result = await api(`/public/generate-share/${resumeId}`, "POST");
  alert("Public Link:\n" + result.link);
}



const container = document.getElementById("sectionsContainer");

container.addEventListener("dragstart", e => {
  e.dataTransfer.setData("text/plain", e.target.dataset.section);
});

container.addEventListener("dragover", e => e.preventDefault());

container.addEventListener("drop", e => {
  e.preventDefault();
  const draggedSection = e.dataTransfer.getData("text/plain");
  const draggedEl = document.querySelector(`[data-section="${draggedSection}"]`);
  container.appendChild(draggedEl);
});



document.getElementById("summaryInput")
  .addEventListener("keyup", (e) => {
    socket.emit("cursorMove", {
      resumeId,
      position: e.target.selectionStart
    });
});



document
  .getElementById("profileUpload")
  .addEventListener("change", async e => {

    const file = e.target.files[0];

    const formData = new FormData();
    formData.append("image", file);

    const res = await fetch("/api/upload", {
      method: "POST",
      body: formData
    });

    const data = await res.json();

    await api("/resume/update", "PUT", {
      profileImage: data.url
    });

});