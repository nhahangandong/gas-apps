export function attachClearButton(inputEl, onClear) {
  if (!inputEl) return;
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      inputEl.value = "";
      inputEl.dispatchEvent(new Event("input", { bubbles: true }));
      if (typeof onClear === "function") onClear();
    }
  });
}

export function setBusyState(el, isBusy) {
  if (!el) return;
  el.toggleAttribute("aria-busy", Boolean(isBusy));
  el.toggleAttribute("disabled", Boolean(isBusy));
}

export * from "./modalDialog.js";
