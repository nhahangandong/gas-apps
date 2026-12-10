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
