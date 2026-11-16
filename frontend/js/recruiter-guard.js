/* recruiter-guard.js
   Load after auth.js. Replaces the inline script that was in job-management.html.

   Fixes:
   - `requireAuth("recruiter")` passed a string where auth.js expects an options object, so the role
     was never checked. requireRole("recruiter") does what that line was meant to do.
   - The inline logout() deleted localStorage.token (the real key is accessToken), never told the
     server, and replaced the correct window.logout from auth.js.

   The role check only decides what the UI shows. The API must enforce the role on every
   recruiter route, because anyone can edit localStorage. */
(() => {
  "use strict";

  async function init() {
    const auth = window.ProConnectAuth;
    if (!auth?.requireRole) {
      console.error("recruiter-guard: auth.js did not load");
      return;
    }
    await auth.requireRole("recruiter");               // redirects non-recruiters, returns the user otherwise
  }

  document.getElementById("logoutBtn")?.addEventListener("click", () => window.ProConnectAuth?.logout?.());

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();