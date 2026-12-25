import type {
  InventoryItem,
  InventorySubmitEntry,
  UnitOption,
} from "./gasClient";

export type StatusFilter = "ALL" | "UNCOUNTED" | "COUNTED";
export type ActiveView = "count" | "history";

export interface DraftLineState {
  qty: string;
  mode: "add" | "overwrite";
  unitIndex: number;
  locationNote?: string;
}

export type DraftMap = Record<string, DraftLineState>;

export function roundQty(num: unknown): number {
  const n = Number(num);
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

export function formatQty(val: unknown): string {
  const n = roundQty(val);
  return Number.isInteger(n)
    ? String(n)
    : String(n)
        .replace(/(\.\d*?[1-9])0+$/, "$1")
        .replace(/\.0+$/, "");
}

export function parseValidQty(rawVal: unknown): number | null {
  const s = String(rawVal ?? "").trim().replace(",", ".");
  if (s === "") return null;
  const n = Number.parseFloat(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return roundQty(n);
}

export function normalizePeriodInput(raw: unknown): string {
  const s = String(raw ?? "").trim();
  if (/^\d{4}-\d{2}$/.test(s)) {
    const m = Number.parseInt(s.slice(5, 7), 10);
    return m >= 1 && m <= 12 ? s : "";
  }
  const my = s.match(/^(\d{1,2})[/-](\d{4})$/);
  if (my) {
    const m = Number.parseInt(my[1], 10);
    return m >= 1 && m <= 12 ? `${my[2]}-${my[1].padStart(2, "0")}` : "";
  }
  return "";
}

export function getItemBaseUnit(item: InventoryItem | undefined): string {
  if (!item) return "";
  const explicit = String(item.baseUnit || item.unit || "").trim();
  if (explicit) return explicit;
  const baseObj = Array.isArray(item.units)
    ? item.units.find((u) => u && (u.isBase || Number(u.factor) === 1))
    : undefined;
  return baseObj ? String(baseObj.label || "").trim() : "";
}

export function getItemUnits(item: InventoryItem | undefined): UnitOption[] {
  const baseUnit = getItemBaseUnit(item);
  if (item && Array.isArray(item.units) && item.units.length > 0) {
    return item.units;
  }
  return [{ label: baseUnit, factor: 1, isBase: true }];
}

export function computeDraftCalc(
  item: InventoryItem,
  draft: DraftLineState | undefined,
) {
  const units = getItemUnits(item);
  const safeDraft: DraftLineState = draft || { qty: "", mode: "add", unitIndex: 0 };
  const activeUnit = units[safeDraft.unitIndex] || units[0];
  const validQty = parseValidQty(safeDraft.qty);
  const hasDraft = validQty !== null;
  const factor = roundQty(activeUnit?.factor) > 0 ? roundQty(activeUnit.factor) : 1;
  const convertedQty = hasDraft ? roundQty(validQty * factor) : 0;
  const showConvert = hasDraft && (Number(factor) !== 1 || units.length > 1);
  const baseUnit = getItemBaseUnit(item) || activeUnit?.label || "";

  return {
    units,
    activeUnit,
    validQty,
    hasDraft,
    factor,
    convertedQty,
    showConvert,
    baseUnit,
  };
}

export function getDeptItems(items: InventoryItem[], deptFilter: string): InventoryItem[] {
  if (deptFilter === "ALL") return items;
  const target = deptFilter.trim().toLowerCase();
  return items.filter(
    (i) => String(i.department || "").trim().toLowerCase() === target,
  );
}

export function getAvailableCategories(items: InventoryItem[], deptFilter: string): string[] {
  return Array.from(
    new Set(
      getDeptItems(items, deptFilter)
        .map((i) => String(i.category || "").trim())
        .filter(Boolean),
    ),
  ).sort((a, b) => a.localeCompare(b, "vi"));
}

export function resolveCategoryFilter(
  items: InventoryItem[],
  deptFilter: string,
  categoryFilter: string,
): string {
  if (categoryFilter === "ALL") return "ALL";
  const target = categoryFilter.trim().toLowerCase();
  const matched = getAvailableCategories(items, deptFilter).find(
    (c) => c.toLowerCase() === target,
  );
  return matched || "ALL";
}

export function getScopeItems(
  items: InventoryItem[],
  deptFilter: string,
  categoryFilter: string,
  searchQuery: string,
): InventoryItem[] {
  const kw = searchQuery.trim().toLowerCase();
  const activeCat = categoryFilter.trim().toLowerCase();

  return getDeptItems(items, deptFilter).filter((item) => {
    const itemCat = String(item.category || "").trim().toLowerCase();
    const matchCat = categoryFilter === "ALL" || itemCat === activeCat;
    const matchKw =
      !kw ||
      String(item.name || "").toLowerCase().includes(kw) ||
      String(item.code || "").toLowerCase().includes(kw);
    return matchCat && matchKw;
  });
}

export function getFilteredItems(
  items: InventoryItem[],
  deptFilter: string,
  categoryFilter: string,
  searchQuery: string,
  statusFilter: StatusFilter,
): InventoryItem[] {
  return getScopeItems(items, deptFilter, categoryFilter, searchQuery).filter((item) => {
    if (statusFilter === "COUNTED") return Boolean(item.isCounted);
    if (statusFilter === "UNCOUNTED") return !item.isCounted;
    return true;
  });
}

export function buildPendingEntries(
  drafts: DraftMap,
  items: InventoryItem[],
  deptFilter: string,
): InventorySubmitEntry[] {
  const itemsByCode = new Map(items.map((i) => [i.code, i]));
  const entries: InventorySubmitEntry[] = [];

  for (const [code, d] of Object.entries(drafts)) {
    const qty = parseValidQty(d.qty);
    if (qty === null) continue;
    const item = itemsByCode.get(code);
    const units = getItemUnits(item);
    const activeUnit = units[d.unitIndex || 0] || units[0];
    const factor = roundQty(activeUnit?.factor) > 0 ? roundQty(activeUnit.factor) : 1;
    const baseUnit = getItemBaseUnit(item) || activeUnit?.label || "";
    const unitLabel = activeUnit?.label || baseUnit || "";

    entries.push({
      code,
      name: item?.name || code,
      qty,
      factor,
      unitLabel,
      baseUnit,
      department: item?.department || (deptFilter !== "ALL" ? deptFilter : ""),
      locationNote: String(d.locationNote || "").trim(),
      convertedQty: roundQty(qty * factor),
      mode: d.mode === "overwrite" ? "overwrite" : "add",
    });
  }

  return entries;
}
