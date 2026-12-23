import type { AdjustmentLine } from "./gasClient";

const STORAGE_USER_KEY = "gas_dieu_chinh_nguoi_lap";
const STORAGE_DRAFT_KEY = "gas_dieu_chinh_draft_lines_v1";

export function loadSavedUser(): string {
  try {
    return localStorage.getItem(STORAGE_USER_KEY) || "";
  } catch {
    return "";
  }
}

export function saveUser(name: string): void {
  try {
    if (name) localStorage.setItem(STORAGE_USER_KEY, name);
  } catch {}
}

export function loadDraftLines(): AdjustmentLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_DRAFT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDraftLines(lines: AdjustmentLine[]): void {
  try {
    localStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify(lines));
  } catch {}
}
