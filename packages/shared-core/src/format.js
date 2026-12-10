export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function foldVietnamese(str) {
  return String(str ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function roundQty(num, decimals = 4) {
  const n = Number(num);
  if (!isFinite(n)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(n * factor) / factor;
}

export function formatQty(val, decimals = 4) {
  const n = roundQty(val, decimals);
  return Number.isInteger(n)
    ? String(n)
    : String(n)
        .replace(/(\.\d*?[1-9])0+$/, "$1")
        .replace(/\.0+$/, "");
}

export function formatMoney(val, locale = "vi-VN") {
  const n = Math.round(Number(val) || 0);
  return n.toLocaleString(locale);
}
