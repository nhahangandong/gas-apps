import { roundQty } from "./format.js";

export function getTodayISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate, deltaDays) {
  const parts = String(isoDate || getTodayISO())
    .split("-")
    .map(Number);
  const dt = new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1);
  dt.setDate(dt.getDate() + deltaDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseValidQty(rawVal, decimals = 4) {
  const s = String(rawVal ?? "")
    .trim()
    .replace(",", ".");
  if (s === "") return null;
  const n = parseFloat(s);
  if (!isFinite(n) || n <= 0) return null;
  return roundQty(n, decimals);
}

export function parseValidPrice(rawVal, decimals = 4) {
  const s = String(rawVal ?? "")
    .trim()
    .replace(",", ".");
  if (s === "") return 0;
  const n = parseFloat(s);
  if (!isFinite(n) || n < 0) return 0;
  return roundQty(n, decimals);
}
