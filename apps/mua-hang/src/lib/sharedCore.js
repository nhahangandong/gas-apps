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
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export function roundQty(num) {
  const n = Number(num);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10000) / 10000;
}

export function formatQty(num) {
  const n = roundQty(num);
  return new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: 4,
  }).format(n);
}

export function formatMoney(num) {
  const n = Number(num);
  if (!Number.isFinite(n)) return "0 đ";
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(Math.round(n))} đ`;
}

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoStr, days) {
  const m = String(isoStr || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return getTodayISO();
  const dt = new Date(
    Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(days || 0)),
  );
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${mo}-${d}`;
}

export function parseValidQty(val) {
  if (val === null || val === undefined || String(val).trim() === "")
    return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return null;
  return roundQty(n);
}

export function parseValidPrice(val) {
  if (val === null || val === undefined || String(val).trim() === "") return 0;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return roundQty(n);
}

export function getItemUnits(item) {
  if (Array.isArray(item?.units) && item.units.length > 0) {
    return item.units;
  }
  const base = item?.baseUnit || "ĐVT";
  return [{ label: base, factor: 1, isBase: true, isDefault: true }];
}

export function getDefaultUnitIndex(item, mode = "ORDER") {
  const units = getItemUnits(item);
  const defIdx = units.findIndex((u) => u.isDefault);
  if (defIdx >= 0 && mode === "ORDER") return defIdx;
  const baseIdx = units.findIndex((u) => u.isBase);
  return baseIdx >= 0 ? baseIdx : 0;
}

export function getUnitFactor(unit) {
  const f = Number(unit?.factor);
  return Number.isFinite(f) && f > 0 ? f : 1;
}

export function calcConvertedQty(qty, factor) {
  return roundQty((Number(qty) || 0) * getUnitFactor({ factor }));
}

export function calcReverseUnitQty(baseQty, factor) {
  const f = getUnitFactor({ factor });
  return roundQty((Number(baseQty) || 0) / f);
}

export function calcLineTotal(qty, price) {
  return roundQty((Number(qty) || 0) * (Number(price) || 0));
}

export function formatConversionHint(convertedQty, baseUnit) {
  return `Quy đổi: ${formatQty(convertedQty)} ${baseUnit || ""}`.trim();
}

export function buildDraftKey(parts) {
  return parts.map((p) => String(p ?? "")).join("::");
}

export function buildDraftPreviewModalData({
  entries = [],
  date = "",
  modeLabel = "",
}) {
  if (!entries.length) {
    return {
      title: "Chưa có dữ liệu nháp",
      body: `Chưa có dòng ${modeLabel} nào cho ngày ${date}.`,
      detail: "",
    };
  }
  const lines = entries.slice(0, 15).map((e) => {
    const qtyStr = formatQty(e.qty);
    const unitStr = e.unitLabel || e.baseUnit || "";
    const totalStr = e.lineTotal > 0 ? ` — ${formatMoney(e.lineTotal)}` : "";
    const nccStr = e.supplierName ? ` [${e.supplierName}]` : "";
    return `• ${e.code} ${e.name}: ${qtyStr} ${unitStr}${totalStr}${nccStr}`;
  });
  const extra =
    entries.length > 15 ? `\n...và ${entries.length - 15} dòng khác` : "";
  return {
    title: `Xem trước phiếu ${modeLabel} (${entries.length} dòng)`,
    body: `Ngày: ${date}`,
    detail: lines.join("\n") + extra,
  };
}

export function isZaloWebView() {
  if (typeof navigator === "undefined") return false;
  return /Zalo/i.test(navigator.userAgent || "");
}

export function calcKeyboardOffset({
  visualViewport,
  activeElement,
  windowInnerHeight,
  clientHeight,
  isZalo,
}) {
  if (!visualViewport) return 0;
  const isEditable =
    activeElement &&
    (activeElement.tagName === "INPUT" ||
      activeElement.tagName === "TEXTAREA" ||
      activeElement.tagName === "SELECT" ||
      activeElement.isContentEditable);
  if (!isEditable) return 0;
  const refH = isZalo
    ? Math.max(windowInnerHeight || 0, clientHeight || 0)
    : windowInnerHeight || 0;
  const diff = Math.round(
    refH - visualViewport.height - visualViewport.offsetTop,
  );
  return diff > 80 ? diff : 0;
}

export function scrollElementIntoViewSafe(el) {
  if (!el || typeof el.scrollIntoView !== "function") return;
  try {
    el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  } catch (_) {}
}
