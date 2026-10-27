let currentPage = 1;
const limit = 10;
let selectedUsers = new Set();
let searchTimeout;
let isLoading = false;

document.addEventListener("DOMContentLoaded", () => {
  loadUsers();

  document.getElementById("searchInput")
    .addEventListener("input", () => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        currentPage = 1;
        loadUsers();
      }, 400);
    });

  document.getElementById("roleFilter")
    .addEventListener("change", () => {
      currentPage = 1;
      loadUsers();
    });

<<<<<<< HEAD
  document.getElementById("selectAll").addEventListener("change", toggleSelectAll);

  document.getElementById("bulkDeleteBtn").addEventListener("click", bulkDelete);
=======
  document.getElementById("selectAll")
    .addEventListener("change", toggleSelectAll);

  document.getElementById("bulkDeleteBtn")
    .addEventListener("click", bulkDelete);
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2

  document.getElementById("prevPage")
    .addEventListener("click", () => changePage(-1));

  document.getElementById("nextPage")
    .addEventListener("click", () => changePage(1));
});

<<<<<<< HEAD
=======
/* ================= LOAD USERS ================= */
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2

async function loadUsers() {
  try {
    const search = document.getElementById("searchInput").value;
    const role = document.getElementById("roleFilter").value;
<<<<<<< HEAD
=======

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
    const query = new URLSearchParams({
      page: currentPage,
      limit,
      search,
      role
    });

<<<<<<< HEAD
    const res = await api(`/admin/users?${query}`, {method: "GET"});

    renderUsers(res.users || []);
    updatePagination(res.total || 0);
    document.getElementById("selectAll").checked = false;
  
}
catch{}
=======
    const res = await api(`/admin/users?${query}`);

    renderUsers(res.users || []);
    updatePagination(res.total || 0);

    // reset select all checkbox
    document.getElementById("selectAll").checked = false;

  } catch (err) {
    console.error(err);
    alert("Failed to load users");
  }
}

/* ================= RENDER USERS ================= */
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2

function renderUsers(users) {
  const tbody = document.getElementById("userList");
  tbody.innerHTML = "";

  if (!users.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align:center;padding:20px;">
          🔍 No users found
        </td>
      </tr>
    `;
    return;
  }

  users.forEach(user => {
    const tr = document.createElement("tr");

    tr.innerHTML = `
      <td>
        <input type="checkbox" data-id="${user._id}">
      </td>
      <td>${user.name}</td>
      <td>${user.email}</td>
      <td>${user.role}</td>
      <td>
        <span class="status-badge ${user.status}">
          ${user.status}
        </span>
      </td>
      <td>${new Date(user.createdAt).toLocaleDateString()}</td>
      <td>
        <button class="btn-secondary toggleStatus">
          ${user.status === "active" ? "Suspend" : "Activate"}
        </button>
      </td>
    `;

    tr.querySelector("input")
      .addEventListener("change", e =>
        toggleSelection(user._id, e.target.checked)
      );

    tr.querySelector(".toggleStatus")
      .addEventListener("click", () =>
        toggleUserStatus(user)
      );

    tbody.appendChild(tr);
  });
}

<<<<<<< HEAD
=======
/* ================= SELECTION ================= */
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2

function toggleSelection(id, checked) {
  if (checked) selectedUsers.add(id);
  else selectedUsers.delete(id);

<<<<<<< HEAD
  document.getElementById("bulkDeleteBtn").classList.toggle("hidden", selectedUsers.size === 0);
=======
  document.getElementById("bulkDeleteBtn")
    .classList.toggle("hidden", selectedUsers.size === 0);
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
}

function toggleSelectAll(e) {
  document.querySelectorAll("#userList input")
    .forEach(cb => {
      cb.checked = e.target.checked;
      toggleSelection(cb.dataset.id, cb.checked);
    });
}

<<<<<<< HEAD
=======
/* ================= BULK DELETE ================= */
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2

async function bulkDelete() {
  if (!confirm("Delete selected users?")) return;
  if (isLoading) return;

  try {
    isLoading = true;

<<<<<<< HEAD
    await api("/admin/users/bulk-delete", {
  method: "POST",
  body: JSON.stringify({
    ids: [...selectedUsers]
  })
});
=======
    await api("/admin/users/bulk-delete", "POST", {
      ids: [...selectedUsers]
    });
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2

    selectedUsers.clear();
    loadUsers();

  } catch (err) {
    console.error(err);
    alert("Delete failed");
  } finally {
    isLoading = false;
  }
}

<<<<<<< HEAD
=======
/* ================= TOGGLE STATUS ================= */
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2

async function toggleUserStatus(user) {
  if (isLoading) return;

  try {
    isLoading = true;
<<<<<<< HEAD
    const newStatus = user.status === "active" ? "suspended" : "active";

    await api(`/admin/users/${user._id}`, {
  method: "PUT",
  body: JSON.stringify({
    status: newStatus
  })
});
=======

    const newStatus =
      user.status === "active" ? "suspended" : "active";

    await api(`/admin/users/${user._id}`, "PUT", {
      status: newStatus
    });
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2

    loadUsers();

  } catch (err) {
    console.error(err);
    alert("Update failed");
  } finally {
    isLoading = false;
  }
}

<<<<<<< HEAD

function changePage(step) {
  selectedUsers.clear();
=======
/* ================= PAGINATION ================= */

function changePage(step) {
  selectedUsers.clear(); // FIX

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
  currentPage += step;
  if (currentPage < 1) currentPage = 1;

  loadUsers();
}

function updatePagination(total) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
<<<<<<< HEAD
  document.getElementById("pageInfo").innerText = `Page ${currentPage} of ${totalPages}`;
}
=======

  document.getElementById("pageInfo")
    .innerText = `Page ${currentPage} of ${totalPages}`;
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
}