const API = "http://localhost:5000/api";

function getToken() {
  return localStorage.getItem("accessToken");
}

function redirectToLogin() {
  window.location.href = "/auth/login.html";
}

const token = getToken();
if (!token) redirectToLogin();

/* ================= STATE ================= */

let socket = null;
let growthChart = null;
let statusChart = null;
let aiChart = null;
let funnelChart = null;
let refreshInterval = null;

let dateRange, jobFilter, loadingOverlay, applicationsEl;
let selectedRange = null;
let lastToastTime = 0;

/* ================= INIT ================= */

document.addEventListener("DOMContentLoaded", () => {
  dateRange = document.getElementById("dateRange");
  jobFilter = document.getElementById("jobFilter");
  loadingOverlay = document.getElementById("loadingOverlay");
  applicationsEl = document.getElementById("totalApplicants");

  initSocket();
  initEvents();
  loadJobs();
  loadAnalytics();
  startAutoRefresh();
});

/* ================= SOCKET ================= */

function initSocket() {
  socket = io("http://localhost:5000", {
    auth: { token }
  });

  socket.on("connect", () => {
    console.log("✅ Socket connected:", socket.id);
  });

  socket.on("newApplicant", (data) => {
    handleRealtimeUpdate({
      type: "newApplicant",
      jobTitle: data?.job?.title || "Job"
    });
  });

  socket.on("applicationStatusUpdated", () => {
    handleRealtimeUpdate({ type: "statusUpdate" });
  });
}

/* ================= EVENTS ================= */

function initEvents() {
  dateRange?.addEventListener("change", loadAnalytics);
  jobFilter?.addEventListener("change", loadAnalytics);

  window.addEventListener("beforeunload", () => {
    if (refreshInterval) clearInterval(refreshInterval);
  });
}

/* ================= AUTO REFRESH ================= */

function startAutoRefresh() {
  if (refreshInterval) clearInterval(refreshInterval);
  refreshInterval = setInterval(loadAnalytics, 30000);
}

/* ================= API ================= */

async function apiFetch(url) {
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (res.status === 401) {
      redirectToLogin();
      return null;
    }

    if (!res.ok) return null;

    return await res.json();
  } catch {
    return null;
  }
}

/* ================= LOADING ================= */

function showLoading(state) {
  if (!loadingOverlay) return;
  loadingOverlay.style.display = state ? "flex" : "none";
}

/* ================= LOAD JOBS ================= */

async function loadJobs() {
  const jobs = await apiFetch(`${API}/jobs/my`);
  if (!jobs || !jobFilter) return;

  jobFilter.innerHTML = `<option value="all">All Jobs</option>`;

  jobs.forEach(job => {
    const opt = document.createElement("option");
    opt.value = job._id;
    opt.textContent = job.title;
    jobFilter.appendChild(opt);
  });
}

/* ================= ANALYTICS ================= */

async function loadAnalytics() {
  try {
    showLoading(true);

    const appsRes = await apiFetch(`${API}/applications/recruiter`);
    const stats = await apiFetch(`${API}/recruiter/stats`);

    if (!appsRes || !stats) return;

    const apps = appsRes.data || [];
    let filteredApps = [...apps];

    /* ===== DATE FILTER ===== */
    if (dateRange?.value) {
      const days = parseInt(dateRange.value);
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - days);

      filteredApps = filteredApps.filter(a =>
        new Date(a.createdAt) >= cutoff
      );
    }

    /* ===== JOB FILTER ===== */
    if (jobFilter?.value !== "all") {
      filteredApps = filteredApps.filter(
        a => a.job?._id === jobFilter.value
      );
    }

    if (!filteredApps.length) {
      updateMetrics({
        totalApplicants: 0,
        applied: 0,
        accepted: 0,
        rejected: 0,
        conversion: 0
      });
      return;
    }

    /* ===== STATUS FIX ===== */
    const totalApplicants = filteredApps.length;
    const applied = filteredApps.filter(a => a.status === "applied").length;
    const accepted = filteredApps.filter(a => a.status === "accepted").length;
    const rejected = filteredApps.filter(a => a.status === "rejected").length;

    const conversion = Math.round((accepted / totalApplicants) * 100);

    const data = {
      totalApplicants,
      applied,
      accepted,
      rejected,
      conversion,
      growth: buildGrowth(filteredApps),
      status: {
        Applied: applied,
        Accepted: accepted,
        Rejected: rejected
      },
      aiUsage: {
        labels: ["Used AI", "Not Used"],
        values: [stats.aiUsed || 0, stats.aiNotUsed || 0]
      },
      funnel: [totalApplicants, applied, accepted, stats.hired || 0]
    };

    updateMetrics(data);
    updateCharts(data);

  } finally {
    showLoading(false);
  }
}

/* ================= METRICS ================= */

function animateNumber(el, target) {
  if (!el) return;

  let start = parseInt(el.innerText) || 0;
  const duration = 400;
  const startTime = performance.now();

  function update(time) {
    const progress = Math.min((time - startTime) / duration, 1);
    el.innerText = Math.floor(start + (target - start) * progress);
    if (progress < 1) requestAnimationFrame(update);
  }

  requestAnimationFrame(update);
}

function updateMetrics(data) {
  animateNumber(applicationsEl, data.totalApplicants);
  animateNumber(document.getElementById("scheduledCount"), data.applied);
  animateNumber(document.getElementById("completedCount"), data.accepted);

  document.getElementById("conversionRate").innerText =
    data.conversion + "%";
}

/* ================= CHARTS ================= */

const chartOptions = { responsive: true, maintainAspectRatio: false };

function renderGrowthChart(growth) {
  const ctx = document.getElementById("growthChart");
  if (!ctx || !growth) return;

  if (!growthChart) {
    growthChart = new Chart(ctx, {
      type: "line",
      data: {
        labels: growth.labels,
        datasets: [{ data: growth.values }]
      },
      options: chartOptions
    });
  } else {
    growthChart.data.labels = growth.labels;
    growthChart.data.datasets[0].data = growth.values;
    growthChart.update();
  }
}

function renderStatusChart(status) {
  const ctx = document.getElementById("statusChart");
  if (!ctx) return;

  const values = [status.Applied, status.Accepted, status.Rejected];

  if (!statusChart) {
    statusChart = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: ["Applied", "Accepted", "Rejected"],
        datasets: [{ data: values }]
      },
      options: chartOptions
    });
  } else {
    statusChart.data.datasets[0].data = values;
    statusChart.update();
  }
}

function renderAIChart(ai) {
  const ctx = document.getElementById("aiChart");
  if (!ctx) return;

  if (!aiChart) {
    aiChart = new Chart(ctx, {
      type: "bar",
      data: { labels: ai.labels, datasets: [{ data: ai.values }] },
      options: chartOptions
    });
  } else {
    aiChart.data.datasets[0].data = ai.values;
    aiChart.update();
  }
}

function renderFunnelChart(funnel) {
  const ctx = document.getElementById("funnelChart");
  if (!ctx) return;

  if (!funnelChart) {
    funnelChart = new Chart(ctx, {
      type: "bar",
      data: {
        labels: ["Applicants", "Applied", "Accepted", "Hired"],
        datasets: [{ data: funnel }]
      },
      options: { ...chartOptions, indexAxis: "y" }
    });
  } else {
    funnelChart.data.datasets[0].data = funnel;
    funnelChart.update();
  }
}

function updateCharts(data) {
  renderGrowthChart(data.growth);
  renderStatusChart(data.status);
  renderAIChart(data.aiUsage);
  renderFunnelChart(data.funnel);
}

/* ================= REALTIME ================= */

function handleRealtimeUpdate(data) {
  if (data.type === "newApplicant") {
    animateNumber(applicationsEl, Number(applicationsEl.innerText) + 1);
    showToast(`New applicant for ${data.jobTitle}`);
  }

  setTimeout(loadAnalytics, 500);
}

/* ================= HELPERS ================= */

function showToast(msg) {
  const now = Date.now();
  if (now - lastToastTime < 2000) return;
  lastToastTime = now;

  const toast = document.createElement("div");
  toast.className = "analytics-toast";
  toast.innerText = msg;

  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

function buildGrowth(apps) {
  const map = {};

  apps.forEach(a => {
    if (!a.createdAt) return;
    const d = new Date(a.createdAt).toISOString().split("T")[0];
    map[d] = (map[d] || 0) + 1;
  });

  const sorted = Object.keys(map).sort();

  return {
    labels: sorted,
    values: sorted.map(d => map[d])
  };
}