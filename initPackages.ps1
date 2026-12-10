$root = "C:\repos\gas-apps\packages\shared-core"

@'
import { roundQty, formatQty } from "./format.js";

export function getItemUnits(item, fallbackUnit = "") {
  if (Array.isArray(item?.units) && item.units.length > 0) {
    return item.units;
  }
  const baseLabel = String(item?.baseUnit || fallbackUnit || "").trim();
  return [{ label: baseLabel, factor: 1, isBase: true }];
}

export function getDefaultUnitIndex(item, mode = "ORDER", fallbackUnit = "") {
  const units = getItemUnits(item, fallbackUnit);
  if (String(mode || "").toUpperCase() === "RECEIVE") {
    const idx = units.findIndex((u) => Boolean(u?.isDefault));
    return idx >= 0 ? idx : 0;
  }
  const baseIdx = units.findIndex((u) => Boolean(u?.isBase));
  return baseIdx >= 0 ? baseIdx : 0;
}

export function getUnitFactor(unit, decimals = 4, minFactor = 0.0001) {
  const rawFactor = Number(unit?.factor ?? 1);
  const rounded = roundQty(rawFactor, decimals);
  return Math.max(rounded || 1, minFactor);
}

export function calcConvertedQty(qty, factor = 1, decimals = 4) {
  const nQty = Number(qty);
  if (!isFinite(nQty) || nQty <= 0) return 0;
  const safeFactor = Math.max(roundQty(factor, decimals) || 1, 0.0001);
  return roundQty(nQty * safeFactor, decimals);
}

export function calcReverseUnitQty(baseQty, factor = 1, decimals = 4) {
  const nBase = Number(baseQty);
  if (!isFinite(nBase) || nBase <= 0) return 0;
  const safeFactor = Math.max(roundQty(factor, decimals) || 1, 0.0001);
  return roundQty(nBase / safeFactor, decimals);
}

export function calcLineTotal(qty, unitPrice, decimals = 4) {
  const nQty = Number(qty);
  const nPrice = Number(unitPrice);
  if (!isFinite(nQty) || nQty <= 0 || !isFinite(nPrice) || nPrice <= 0) {
    return 0;
  }
  return roundQty(nQty * nPrice, decimals);
}

export function formatConversionHint(convertedQty, baseUnit = "", decimals = 4) {
  const cleanUnit = String(baseUnit || "").trim();
  const qtyText = formatQty(convertedQty, decimals);
  return cleanUnit ? `Quy đổi: ${qtyText} ${cleanUnit}` : `Quy đổi: ${qtyText}`;
}
'@ | Set-Content -Path "$root\src\units.js" -Encoding UTF8

@'
import { formatQty } from "./format.js";
import { parseValidQty, parseValidPrice } from "./dateAndNumber.js";

export function buildDraftKey(parts = []) {
  return (Array.isArray(parts) ? parts : [parts])
    .map((p) => String(p ?? "").trim())
    .join("::");
}

export function normalizeDraftValue(rawVal) {
  return String(rawVal ?? "");
}

export function hasValidDraftQty(draft, decimals = 4) {
  if (!draft || typeof draft !== "object") return false;
  return parseValidQty(draft.qty, decimals) !== null;
}

export function formatDraftPreviewLines(
  entries = [],
  { decimals = 4, moneyDecimals = 4 } = {},
) {
  if (!Array.isArray(entries) || entries.length === 0) return [];

  return entries.map((e, idx) => {
    const qtyNum = parseValidQty(e?.qty, decimals) ?? Number(e?.qty) ?? 0;
    const unitPart = `${formatQty(qtyNum, decimals)} ${String(e?.unitLabel || "").trim()}`.trim();

    const factor = Number(e?.factor ?? 1);
    const convertedQty = Number(e?.convertedQty ?? 0);
    const baseUnit = String(e?.baseUnit || "").trim();
    const convPart =
      factor !== 1 && baseUnit
        ? ` → ${formatQty(convertedQty, decimals)} ${baseUnit}`
        : "";

    const lineTotal =
      parseValidPrice(e?.lineTotal, moneyDecimals) || Number(e?.lineTotal) || 0;
    const totalPart =
      lineTotal > 0 ? ` | TT: ${formatQty(lineTotal, moneyDecimals)}` : "";

    const nccPart = e?.supplierName ? ` | NCC: ${String(e.supplierName).trim()}` : "";

    const cpCode = String(e?.costGroupCode || "").trim();
    const cpName = String(e?.costGroupName || "").trim();
    const cpLabel = cpCode
      ? cpName && cpName !== cpCode
        ? `${cpName} (${cpCode})`
        : cpCode
      : "";

    const noteText = String(e?.note || "").trim();
    const notePart = noteText ? ` | Ghi chú: ${noteText}` : "";

    const nameText = String(e?.name || "").trim();
    const codeText = String(e?.code || "").trim();
    const itemTitle = codeText ? `${nameText} (${codeText})` : nameText;

    return `${idx + 1}. ${itemTitle}: ${unitPart}${convPart}${totalPart}${nccPart}${cpLabel ? ` [${cpLabel}]` : ""}${notePart}`;
  });
}

export function buildDraftPreviewModalData({
  entries = [],
  date = "",
  modeLabel = "",
  emptyMessage = "",
  decimals = 4,
  moneyDecimals = 4,
} = {}) {
  const titleLabel = modeLabel ? `Danh sách nháp (${modeLabel})` : "Danh sách nháp";
  if (!Array.isArray(entries) || entries.length === 0) {
    return {
      title: titleLabel,
      body:
        emptyMessage ||
        (date
          ? `Chưa có mặt hàng nào được nhập số lượng cho ngày ${date}.`
          : "Chưa có mặt hàng nào được nhập số lượng."),
      detail: "",
    };
  }

  const lines = formatDraftPreviewLines(entries, { decimals, moneyDecimals });
  const heading = modeLabel
    ? `Món nháp ${modeLabel} (${entries.length} món)`
    : `Món nháp (${entries.length} món)`;

  return {
    title: heading,
    body: date ? `Ngày: ${date}` : `Tổng cộng: ${entries.length} món`,
    detail: lines.join("\n"),
  };
}
'@ | Set-Content -Path "$root\src\drafts.js" -Encoding UTF8

@'
{
  "name": "@gas-apps/shared-core",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.js",
    "./format": "./src/format.js",
    "./dateAndNumber": "./src/dateAndNumber.js",
    "./units": "./src/units.js",
    "./drafts": "./src/drafts.js",
    "./viewport": "./src/viewport.js"
  }
}
'@ | Set-Content -Path "$root\package.json" -Encoding UTF8

@'
export * from "./format.js";
export * from "./dateAndNumber.js";
export * from "./units.js";
export * from "./drafts.js";
export * from "./viewport.js";
'@ | Set-Content -Path "$root\src\index.js" -Encoding UTF8
