export function isZaloWebView(userAgent = "") {
  const ua =
    userAgent || (typeof navigator !== "undefined" ? navigator.userAgent : "");
  return /Zalo|ZaloWebView/i.test(ua || "");
}

export function calcKeyboardOffset({
  visualViewport,
  activeElement,
  windowInnerHeight = 0,
  clientHeight = 0,
  isZalo = false,
  minGap = 60,
}) {
  const isEditing = Boolean(
    activeElement &&
    activeElement.matches &&
    activeElement.matches("input, select, textarea"),
  );
  if (isZalo || !visualViewport || !isEditing) return 0;

  const layoutHeight =
    windowInnerHeight || clientHeight || visualViewport.height;
  const visualBottomGap = Math.round(
    layoutHeight - (visualViewport.height + visualViewport.offsetTop),
  );
  return visualBottomGap > minGap ? visualBottomGap : 0;
}

export function scrollElementIntoViewSafe(
  el,
  { minDesktopWidth = 900, block = "center", behavior = "smooth" } = {},
) {
  if (!el || typeof el.scrollIntoView !== "function") return;
  if (typeof window !== "undefined" && window.innerWidth >= minDesktopWidth) {
    return;
  }
  setTimeout(() => {
    try {
      el.scrollIntoView({ block, behavior });
    } catch (_e) {}
  }, 180);
}
