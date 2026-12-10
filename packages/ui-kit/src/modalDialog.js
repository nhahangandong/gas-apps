export function createModalController({
  backdropEl,
  titleEl,
  bodyEl,
  detailEl,
  okBtnEl,
  onBeforeOpen = null,
}) {
  function isOpen() {
    return Boolean(backdropEl && !backdropEl.classList.contains("hidden"));
  }

  function hide() {
    backdropEl?.classList.add("hidden");
  }

  function show(title, body, detail = "") {
    onBeforeOpen?.();
    if (titleEl) titleEl.textContent = title;
    if (bodyEl) bodyEl.textContent = body;
    if (detailEl) {
      if (detail) {
        detailEl.textContent = detail;
        detailEl.classList.remove("hidden");
      } else {
        detailEl.textContent = "";
        detailEl.classList.add("hidden");
      }
    }
    backdropEl?.classList.remove("hidden");
    setTimeout(() => {
      okBtnEl?.focus();
    }, 20);
  }

  okBtnEl?.addEventListener("click", hide);
  backdropEl?.addEventListener("click", (e) => {
    if (e.target === backdropEl) hide();
  });

  return { isOpen, show, hide };
}
