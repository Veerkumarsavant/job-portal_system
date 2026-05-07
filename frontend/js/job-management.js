let allJobs = [];
let editingJobId = null;
let editFields = {};

/* ================= SOCKET ================= */

function setupJobSocket() {
  if (!window.socket || socket._jobsBound) return;
  socket._jobsBound = true;

  socket.on("jobCreated", (job) => {
    if (document.querySelector(`[data-id="${job._id}"]`)) return;

    const container = document.getElementById("jobList");
    if (!container) return;

    // match temp job safely
    const tempEl = [...document.querySelectorAll('[data-id^="temp-"]')]
      .find(el =>
        el.querySelector("h4")?.textContent === job.title &&
        el.innerText.includes(job.company || "") &&
        el.innerText.includes(job.location || "")
      );

    if (tempEl) {
      tempEl.replaceWith(createJobCard(job));

      allJobs = allJobs.map(j =>
        String(j._id).startsWith("temp-") ? job : j
      );
    } else {
      if (!allJobs.some(j => j._id === job._id)) {
        allJobs.unshift(job);
        container.prepend(createJobCard(job));
      }
    }

    updateCount();
  });

  socket.on("jobUpdated", (job) => {
    const el = document.querySelector(`[data-id="${job._id}"]`);
    if (el) el.replaceWith(createJobCard(job));

    allJobs = allJobs.map(j =>
      j._id === job._id ? job : j
    );
  });

  socket.on("jobDeleted", (id) => {
    document.querySelector(`[data-id="${id}"]`)?.remove();

    allJobs = allJobs.filter(j => j._id !== id);
    updateCount();
  });

  socket.on("connect", () => {
    if (!allJobs.length) {
      console.log("🔄 Sync after reconnect");
      loadJobs();
    }
  });
}

/* ================= INIT ================= */

document.addEventListener("DOMContentLoaded", () => {
  setupJobSocket();

  editFields = {
    title: document.getElementById("editTitle"),
    company: document.getElementById("editCompany"),
    location: document.getElementById("editLocation"),
    role: document.getElementById("editRole"),
    description: document.getElementById("editDescription"),
    skills: document.getElementById("editSkills"),
    salaryMin: document.getElementById("editSalaryMin"),
    salaryMax: document.getElementById("editSalaryMax"),
    experience: document.getElementById("editExperience")
  };

  loadJobs();

  document.getElementById("createJobForm")
    ?.addEventListener("submit", createJob);

  document.getElementById("saveEditBtn")
    ?.addEventListener("click", saveEdit);

  document.getElementById("closeModalBtn")
    ?.addEventListener("click", closeModal);

  document.getElementById("searchInput")
    ?.addEventListener("input", applyFilters);

  document.getElementById("skillFilter")
    ?.addEventListener("input", applyFilters);

  document.getElementById("clearFiltersBtn")
    ?.addEventListener("click", () => {
      searchInput.value = "";
      skillFilter.value = "";
      applyFilters();
    });
});

/* ================= LOAD ================= */

async function loadJobs() {
  const container = document.getElementById("jobList");
  if (!container) return;

  container.innerHTML = "<p>Loading...</p>";

  try {
    const data = await api("/jobs/my");
    const jobs = data.jobs || data;

    allJobs = jobs;

    updateCount();
    renderJobs(jobs);

  } catch (err) {
    console.error(err);
    container.innerHTML = "<p>Error loading jobs</p>";
  }
}

/* ================= RENDER ================= */

function renderJobs(jobs) {
  const container = document.getElementById("jobList");
  if (!container) return;

  container.innerHTML = "";

  if (!jobs.length) {
    document.getElementById("emptyState")?.classList.remove("hidden");
    return;
  }

  document.getElementById("emptyState")?.classList.add("hidden");

  jobs.forEach(job => {
    container.appendChild(createJobCard(job));
  });
}

function createJobCard(job) {
  const div = document.createElement("div");
  div.className = "job-card";

  div.dataset.id = job._id;

  if (String(job._id).startsWith("temp-")) {
    div.dataset.temp = "true";
  }

  div.innerHTML = `
    <h4>${job.title}</h4>
    <p>${job.company || ""}</p>
    <p>${job.location}</p>
    <p>${job.description}</p>
    <div class="job-actions">
      <button class="editBtn">Edit</button>
      <button class="deleteBtn">Delete</button>
    </div>
  `;

  div.querySelector(".editBtn").onclick = () => openEdit(job);
  div.querySelector(".deleteBtn").onclick = () => deleteJob(job._id);

  return div;
}

function updateCount() {
  const el = document.getElementById("jobCount");
  if (el) el.innerText = `${allJobs.length} jobs`;
}

/* ================= CREATE ================= */

async function createJob(e) {
  e.preventDefault();

  const tempId = "temp-" + Date.now();

  const job = {
    _id: tempId,
    title: title.value,
    company: company.value,
    location: location.value,
    description: description.value
  };

  const container = document.getElementById("jobList");
  if (!container) return;

  // optimistic UI
  allJobs.unshift(job);
  container.prepend(createJobCard(job));
  updateCount();

  try {
    await api("/jobs", {
      method: "POST",
      body: JSON.stringify({
        title: job.title,
        company: job.company,
        location: job.location,
        description: job.description
      })
    });
  } catch (err) {
    console.error(err);

    // rollback
    document.querySelector(`[data-id="${tempId}"]`)?.remove();
    allJobs = allJobs.filter(j => j._id !== tempId);
    updateCount();
  }

  e.target.reset();
}

/* ================= EDIT ================= */

function openEdit(job) {
  editingJobId = job._id;

  editFields.title.value = job.title || "";
  editFields.company.value = job.company || "";
  editFields.location.value = job.location || "";
  editFields.role.value = job.role || "";
  editFields.description.value = job.description || "";
  editFields.skills.value = job.skills || "";
  editFields.salaryMin.value = job.salaryMin || "";
  editFields.salaryMax.value = job.salaryMax || "";
  editFields.experience.value = job.experience || "";

  document.getElementById("editModal")?.classList.remove("hidden");
}

function closeModal() {
  document.getElementById("editModal")?.classList.add("hidden");
}

async function saveEdit() {
  const updated = {
    ...allJobs.find(j => j._id === editingJobId),
    title: editFields.title.value,
    company: editFields.company.value,
    location: editFields.location.value,
    description: editFields.description.value
  };

  const el = document.querySelector(`[data-id="${editingJobId}"]`);
  const backup = [...allJobs];

  if (el) el.replaceWith(createJobCard(updated));

  allJobs = allJobs.map(j =>
    j._id === editingJobId ? updated : j
  );

  try {
    await api(`/jobs/${editingJobId}`, {
      method: "PUT",
      body: JSON.stringify(updated)
    });
  } catch (err) {
    console.error(err);

    // rollback
    allJobs = backup;
    const original = backup.find(j => j._id === editingJobId);
    if (el && original) el.replaceWith(createJobCard(original));
  }

  closeModal();
}

/* ================= DELETE ================= */

async function deleteJob(id) {
  if (!confirm("Delete job?")) return;

  const el = document.querySelector(`[data-id="${id}"]`);
  const backup = [...allJobs];

  el?.remove();
  allJobs = allJobs.filter(j => j._id !== id);
  updateCount();

  try {
    await api(`/jobs/${id}`, { method: "DELETE" });
  } catch (err) {
    console.error(err);

    // rollback
    allJobs = backup;
    const job = backup.find(j => j._id === id);
    document.getElementById("jobList")
      ?.prepend(createJobCard(job));
    updateCount();
  }
}

/* ================= FILTER ================= */

function applyFilters() {
  const search =
    document.getElementById("searchInput")?.value.toLowerCase() || "";

  const skill =
    document.getElementById("skillFilter")?.value.toLowerCase() || "";

  let filtered = allJobs.filter(job =>
    (job.title || "").toLowerCase().includes(search) ||
    (job.location || "").toLowerCase().includes(search)
  );

  if (skill) {
    filtered = filtered.filter(job =>
      (job.skills || "").toLowerCase().includes(skill)
    );
  }

  renderJobs(filtered);
}