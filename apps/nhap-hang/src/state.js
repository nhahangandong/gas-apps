export function getTodayISO() {
  const now = new Date();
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

export function foldVietnamese(str) {
  return String(str ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function normalizeDeptKey(rawDept) {
  const s = String(rawDept ?? "")
    .trim()
    .toUpperCase();
  if (!s) return "";
  if (s === "BE" || s === "BẾP" || s === "BEP" || s === "BỘ PHẬN BẾP")
    return "BE";
  if (s === "BA" || s === "BÀN" || s === "BAN" || s === "BỘ PHẬN BÀN")
    return "BA";
  if (
    s === "QL" ||
    s === "QUẢN LÝ" ||
    s === "QUAN LY" ||
    s === "BỘ PHẬN QUẢN LÝ"
  )
    return "QL";
  if (s === "ALL" || s === "TẤT CẢ" || s === "TAT CA") return "ALL";
  return s;
}

export function roundQty(num) {
  const n = Number(num);
  return isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

export function formatQty(val) {
  const n = roundQty(val);
  return Number.isInteger(n)
    ? String(n)
    : String(n)
        .replace(/(\.\d*?[1-9])0+$/, "$1")
        .replace(/\.0+$/, "");
}

export function formatMoney(val) {
  const n = Math.round(Number(val) || 0);
  return n.toLocaleString("vi-VN");
}

export function parseValidQty(rawVal) {
  const s = String(rawVal ?? "")
    .trim()
    .replace(",", ".");
  if (s === "") return null;
  const n = parseFloat(s);
  if (!isFinite(n) || n <= 0) return null;
  return roundQty(n);
}

export function parseValidPrice(rawVal) {
  const s = String(rawVal ?? "")
    .trim()
    .replace(",", ".");
  if (s === "") return 0;
  const n = parseFloat(s);
  if (!isFinite(n) || n < 0) return 0;
  return roundQty(n);
}

export const state = {
  activeMode: "ORDER",
  date: getTodayISO(),
  items: [],
  vendors: [],
  costGroups: [],
  loading: true,
  statusText: "Đang tải dữ liệu ngày...",
  errorMsg: "",
  staffName: "",
  lastVendorKey: "",
  lastCostGroupCode: "",
  pickerKind: "",
  pickerTargetItemCode: "",
  pickerHighlightIndex: -1,
  sheetSearchKeyword: "",
  quickFilter: "ALL",
  itemGroupFilter: "ALL",
  searchQuery: "",
  statusFilter: "ALL",
  drafts: {},
  submitting: false,
};

export function findVendorByKey(key) {
  if (!key) return null;
  return state.vendors.find((v) => v._key === key) || null;
}

export function findVendorByCodeOrName(code, name) {
  const cleanCode = String(code || "")
    .trim()
    .toLowerCase();
  const cleanName = String(name || "")
    .trim()
    .toLowerCase();
  if (!cleanCode && !cleanName) return null;
  return (
    state.vendors.find((v) => {
      const vCode = String(v.code || "")
        .trim()
        .toLowerCase();
      const vName = String(v.name || "")
        .trim()
        .toLowerCase();
      if (cleanCode && vCode === cleanCode) return true;
      if (cleanName && vName === cleanName) return true;
      return false;
    }) || null
  );
}

export function buildVendorShortTitle(vendor) {
  const code = String(vendor.code || "").trim();
  const name = String(vendor.name || "").trim();
  return code ? `${code} - ${name}` : name;
}

export function getFilteredVendors() {
  const kw = foldVietnamese(state.sheetSearchKeyword);
  if (!kw) return state.vendors;
  return state.vendors.filter((v) => {
    const hay = foldVietnamese(
      `${v.code || ""} ${v.name || ""} ${v.group || ""} ${v.department || ""}`,
    );
    return hay.includes(kw);
  });
}

export function getCardSelectedVendor(item, draft) {
  if (draft && draft.supplierKey) {
    const byKey = findVendorByKey(draft.supplierKey);
    if (byKey) return byKey;
  }
  if (draft && (draft.supplierCode || draft.supplierName)) {
    const byCode = findVendorByCodeOrName(
      draft.supplierCode,
      draft.supplierName,
    );
    if (byCode) return byCode;
  }
  if (
    item &&
    (item.defaultSupplierCode ||
      item.supplierCode ||
      item.defaultSupplierName ||
      item.supplierName)
  ) {
    const byItem = findVendorByCodeOrName(
      item.defaultSupplierCode || item.supplierCode,
      item.defaultSupplierName || item.supplierName,
    );
    if (byItem) return byItem;
  }
  if (state.lastVendorKey) {
    const byLast = findVendorByKey(state.lastVendorKey);
    if (byLast) return byLast;
  }
  return null;
}

export function getDraftKey(code, mode) {
  return `${state.date}::${mode}::${code}`;
}

export function getItemUnits(item) {
  if (Array.isArray(item.units) && item.units.length > 0) {
    return item.units;
  }
  return [{ label: item.baseUnit || "", factor: 1, isBase: true }];
}

export function getDefaultUnitIndex(item, mode) {
  const units = getItemUnits(item);
  if (mode === "RECEIVE") {
    const idx = units.findIndex((u) => u.isDefault);
    return idx >= 0 ? idx : 0;
  }
  const baseIdx = units.findIndex((u) => u.isBase);
  return baseIdx >= 0 ? baseIdx : 0;
}

export function getDefaultPriceText(item) {
  const p = roundQty(item.lastUnitPrice || 0);
  return p > 0 ? formatQty(p) : "";
}

export function getSuggestedReceiveBaseQty(item) {
  const pending = roundQty(item && item.pendingOrderQty);
  if (pending > 0) return pending;
  const ordered = roundQty(item && item.orderedBaseQty);
  return ordered > 0 ? ordered : 0;
}

export function getSuggestedReceiveUnitQty(item, activeUnit) {
  const baseSuggested = getSuggestedReceiveBaseQty(item);
  if (baseSuggested <= 0) return 0;
  const factor = Math.max(
    roundQty((activeUnit && activeUnit.factor) || 1),
    0.0001,
  );
  return roundQty(baseSuggested / factor);
}

export function isItemDone(item, mode) {
  if (mode === "RECEIVE") {
    return (
      roundQty(item.receivedBaseQty) > 0 || roundQty(item.pendingOrderQty) > 0
    );
  }
  if (mode === "ORDER") return roundQty(item.orderedBaseQty) > 0;
  return (
    roundQty(item.orderedBaseQty) > 0 || roundQty(item.receivedBaseQty) > 0
  );
}

export function getItemDeptKey(item) {
  return normalizeDeptKey(item.deptCode || item.department || "");
}

export function getItemCategoryName(item) {
  return String(item.itemGroup || item.category || "").trim();
}

export function getAvailableItemGroups() {
  const map = new Map();
  const sourceItems =
    state.activeMode === "RECEIVE"
      ? state.items.filter(
          (item) =>
            roundQty(item.orderedBaseQty) > 0 ||
            roundQty(item.pendingOrderQty) > 0 ||
            roundQty(item.receivedBaseQty) > 0,
        )
      : state.items;

  for (const item of sourceItems) {
    const grp = getItemCategoryName(item);
    if (!grp) continue;
    const key = grp.toLowerCase();
    if (!map.has(key)) {
      map.set(key, grp);
    }
  }

  return Array.from(map.values()).sort((a, b) => a.localeCompare(b, "vi"));
}

export function getCostGroupOptionsForItem(item) {
  const itemDeptKey = item ? getItemDeptKey(item) : "";
  const list = Array.isArray(state.costGroups) ? state.costGroups : [];
  const filtered = itemDeptKey
    ? list.filter((cg) => {
        const cgDeptKey = normalizeDeptKey(cg.deptCode || cg.department || "");
        return !cgDeptKey || cgDeptKey === itemDeptKey;
      })
    : list;

  const source = filtered.length > 0 ? filtered : list;
  const seen = new Set();
  const options = [];

  for (const cg of source) {
    if (!cg || typeof cg !== "object") continue;
    const code = String(cg.code || "")
      .trim()
      .toUpperCase();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const name = String(cg.name || "").trim() || code;
    const deptLabel = String(cg.department || cg.deptCode || "").trim();
    options.push({ code, name, deptLabel });
  }

  return options.sort((a, b) =>
    String(a.name).localeCompare(String(b.name), "vi"),
  );
}

export function findCostGroupByCode(code) {
  const cleanCode = String(code || "")
    .trim()
    .toUpperCase();
  if (!cleanCode) return null;
  const list = Array.isArray(state.costGroups) ? state.costGroups : [];
  const found = list.find(
    (cg) =>
      cg &&
      String(cg.code || "")
        .trim()
        .toUpperCase() === cleanCode,
  );
  if (found) {
    return {
      code: cleanCode,
      name: String(found.name || "").trim() || cleanCode,
    };
  }
  return { code: cleanCode, name: cleanCode };
}

export function resolveItemCostGroup(item, draft) {
  const cardCode = String((draft && draft.costGroupCode) || "")
    .trim()
    .toUpperCase();
  if (cardCode) {
    return findCostGroupByCode(cardCode);
  }

  const itemCode = String(item.costGroupCode || "")
    .trim()
    .toUpperCase();
  if (itemCode) {
    return findCostGroupByCode(itemCode);
  }

  if (state.lastCostGroupCode) {
    return findCostGroupByCode(state.lastCostGroupCode);
  }

  return { code: "", name: "" };
}

export function getScopeItems() {
  const kw = state.searchQuery.trim().toLowerCase();
  const groupFilter = String(state.itemGroupFilter || "ALL");

  return state.items.filter((item) => {
    if (groupFilter !== "ALL") {
      if (
        getItemCategoryName(item).toLowerCase() !== groupFilter.toLowerCase()
      ) {
        return false;
      }
    }

    if (!kw) return true;
    return (
      String(item.name || "")
        .toLowerCase()
        .includes(kw) ||
      String(item.code || "")
        .toLowerCase()
        .includes(kw) ||
      getItemCategoryName(item).toLowerCase().includes(kw)
    );
  });
}

export function getFilteredItems() {
  const isReceive = state.activeMode === "RECEIVE";
  const isOrder = state.activeMode === "ORDER";

  const filtered = getScopeItems().filter((item) => {
    const done = isItemDone(item, state.activeMode);
    const draft = state.drafts[getDraftKey(item.code, state.activeMode)];
    const hasDraft = Boolean(draft && parseValidQty(draft.qty) !== null);

    const matchStatus =
      isReceive ||
      state.statusFilter === "ALL" ||
      (state.statusFilter === "DONE" && done) ||
      (state.statusFilter === "PENDING" && (isOrder ? hasDraft : !done));

    if (!matchStatus) return false;

    if (isReceive) {
      const pending = roundQty(item.pendingOrderQty);
      const ordered = roundQty(item.orderedBaseQty);
      if (state.quickFilter === "HAS_ORDER") {
        return pending > 0 || ordered > 0;
      }
      if (state.quickFilter === "PENDING_ONLY") {
        return pending > 0;
      }
    }

    return true;
  });

  if (!isReceive) return filtered;

  return filtered
    .map((item, idx) => {
      const pending = roundQty(item.pendingOrderQty);
      const ordered = roundQty(item.orderedBaseQty);
      const priority = pending > 0 ? 0 : ordered > 0 ? 1 : 2;
      return { item, idx, priority };
    })
    .sort((a, b) => a.priority - b.priority || a.idx - b.idx)
    .map((entry) => entry.item);
}

export function getBaseSummaryItems() {
  const kw = state.searchQuery.trim().toLowerCase();
  const groupFilter = String(state.itemGroupFilter || "ALL");

  return state.items
    .filter((item) => {
      const ordered = roundQty(item.orderedBaseQty);
      const received = roundQty(item.receivedBaseQty);
      const pending = roundQty(item.pendingOrderQty);
      const hasActivity = ordered > 0 || received > 0 || pending > 0;
      if (!hasActivity) return false;

      if (groupFilter !== "ALL") {
        if (
          getItemCategoryName(item).toLowerCase() !== groupFilter.toLowerCase()
        ) {
          return false;
        }
      }

      if (!kw) return true;
      return (
        String(item.name || "")
          .toLowerCase()
          .includes(kw) ||
        String(item.code || "")
          .toLowerCase()
          .includes(kw) ||
        getItemCategoryName(item).toLowerCase().includes(kw)
      );
    })
    .map((item, idx) => {
      const ordered = roundQty(item.orderedBaseQty);
      const received = roundQty(item.receivedBaseQty);
      const diff = roundQty(received - ordered);
      const priority = diff < 0 ? 0 : ordered > 0 || received > 0 ? 1 : 2;
      return { item, idx, priority };
    })
    .sort((a, b) => a.priority - b.priority || a.idx - b.idx)
    .map((entry) => entry.item);
}

export function isSummaryItemShort(item) {
  const ordered = roundQty(item.orderedBaseQty);
  const received = roundQty(item.receivedBaseQty);
  const pending = roundQty(item.pendingOrderQty);
  return roundQty(received - ordered) < 0 || pending > 0;
}

export function isSummaryItemFulfilled(item) {
  const ordered = roundQty(item.orderedBaseQty);
  const received = roundQty(item.receivedBaseQty);
  return received > 0 && roundQty(received - ordered) >= 0;
}

export function getSummaryItems() {
  const base = getBaseSummaryItems();
  if (state.statusFilter === "PENDING") {
    return base.filter(isSummaryItemShort);
  }
  if (state.statusFilter === "DONE") {
    return base.filter(isSummaryItemFulfilled);
  }
  return base;
}

export function getEffectivePriceText(item, draft) {
  if (draft && draft.unitPrice !== undefined) {
    return String(draft.unitPrice ?? "");
  }
  return getDefaultPriceText(item);
}

export function getPendingEntries() {
  if (state.activeMode === "SUMMARY") return [];
  const entries = [];

  for (const item of state.items) {
    const draft = state.drafts[getDraftKey(item.code, state.activeMode)];
    if (!draft) continue;
    const qty = parseValidQty(draft.qty);
    if (qty === null) continue;

    const units = getItemUnits(item);
    const activeUnit = units[draft.unitIndex || 0] || units[0];
    const factor = Math.max(roundQty(activeUnit.factor || 1), 0.0001);
    const unitPrice =
      state.activeMode === "RECEIVE"
        ? parseValidPrice(getEffectivePriceText(item, draft))
        : 0;
    const lineTotal =
      state.activeMode === "RECEIVE" ? roundQty(qty * unitPrice) : 0;

    const deptName = String(item.department || "").trim();
    const deptCode = normalizeDeptKey(item.deptCode || deptName);
    const costResolved = resolveItemCostGroup(item, draft);
    const itemGroup = getItemCategoryName(item);
    const selectedVendor =
      state.activeMode === "RECEIVE"
        ? getCardSelectedVendor(item, draft)
        : null;
    const note = String(draft.note || "").trim();

    entries.push({
      code: item.code,
      name: item.name,
      department: deptName,
      deptCode,
      costGroupCode: costResolved.code,
      costGroupName: costResolved.name,
      supplierCode: selectedVendor ? selectedVendor.code : "",
      supplierName: selectedVendor ? selectedVendor.name : "",
      itemGroup,
      category: itemGroup,
      baseUnit: item.baseUnit || "",
      unitLabel: activeUnit.label || item.baseUnit || "",
      qty,
      factor,
      convertedQty: roundQty(qty * factor),
      unitPrice,
      lineTotal,
      note,
      mode: state.activeMode.toLowerCase(),
      orderDate: state.date,
    });
  }

  return entries;
}
