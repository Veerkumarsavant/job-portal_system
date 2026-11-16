/* modal-a11y.js
   Adds dialog behaviour to every `.modal` WITHOUT touching the script that opens it.
   It watches the modal's class / style / hidden attribute, so it works whether your code shows
   a modal by removing `.hidden`, by setting style.display, or by toggling `hidden`.

   While a modal is open:
   - focus moves into it (first field, or [autofocus]) and returns to the opener when it closes
   - Tab is kept inside the dialog
   - Escape clicks the button marked data-modal-cancel, so YOUR close code runs
   - the page behind it is `inert` (not clickable, focusable, or read by screen readers)

   Mark the dialog box itself with role="dialog" aria-modal="true" aria-labelledby="...". */
(() => {
  "use strict";

  const FOCUSABLE = [
    "a[href]", "button:not([disabled])", "select:not([disabled])", "textarea:not([disabled])",
    'input:not([disabled]):not([type="hidden"])', '[tabindex]:not([tabindex="-1"])',
  ].join(",");

  const app = document.querySelector(".recruiter-app") || document.querySelector("main")?.parentElement;
  const modals = [...document.querySelectorAll(".modal")];
  const open = new Map();                               // modal -> element that had focus before

  const isVisible = (modal) => !modal.hidden && getComputedStyle(modal).display !== "none";
  const focusables = (modal) => [...modal.querySelectorAll(FOCUSABLE)].filter((el) => !el.hidden && el.offsetParent !== null || el.getClientRects?.().length === 0 && false || true);

  function sync(modal) {
    const visible = isVisible(modal);

    if (visible && !open.has(modal)) {
      open.set(modal, document.activeElement);
      const box = modal.querySelector(".modal-content") || modal;
      (box.querySelector("[autofocus]") || box.querySelector(FOCUSABLE) || box).focus?.();
    } else if (!visible && open.has(modal)) {
      const opener = open.get(modal);
      open.delete(modal);
      if (opener && document.contains(opener)) opener.focus?.();
    }

    app?.toggleAttribute("inert", open.size > 0);
  }

  const observer = new MutationObserver((records) => records.forEach((r) => sync(r.target)));
  modals.forEach((modal) => {
    observer.observe(modal, { attributes: true, attributeFilter: ["class", "style", "hidden"] });
    sync(modal);
  });

  document.addEventListener("keydown", (event) => {
    const modal = [...open.keys()].pop();               // the most recently opened one
    if (!modal) return;

    if (event.key === "Escape") {
      const cancel = modal.querySelector("[data-modal-cancel]");
      if (cancel) {
        event.preventDefault();
        cancel.click();
      }
      return;
    }

    if (event.key === "Tab") {
      const items = [...modal.querySelectorAll(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      if (event.shiftKey && (current === first || !modal.contains(current))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (current === last || !modal.contains(current))) {
        event.preventDefault();
        first.focus();
      }
    }
  });
})();