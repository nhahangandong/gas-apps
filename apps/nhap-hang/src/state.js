import {
  foldVietnamese,
  roundQty,
  formatQty,
  formatMoney,
} from "@gas-apps/shared-core/format";
import {
  getTodayISO,
  addDaysISO,
  parseValidQty,
  parseValidPrice,
} from "@gas-apps/shared-core/dateAndNumber";
import {
  getItemUnits,
  getDefaultUnitIndex,
  getUnitFactor,
  calcConvertedQty,
  calcReverseUnitQty,
  calcLineTotal,
} from "@gas-apps/shared-core/units";
import { buildDraftKey } from "@gas-apps/shared-core/drafts";

export {
  getTodayISO,
  addDaysISO,
  foldVietnamese,
  roundQty,
  formatQty,
  formatMoney,
  parseValidQty,
  parseValidPrice,
  getItemUnits,
  getDefaultUnitIndex,
};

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
  return buildDraftKey([state.date, mode, code]);
}

export function getDefaultPriceText(item) {
  const p = roundQty(item.lastUnitPrice || 0);
  return p > 0 ? formatQty(p) : "";
}

export function hasDraftActivity(draft) {
  if (!draft || typeof draft !== "object") return false;
  if (parseValidQty(draft.qty) !== null) return true;
  if (Boolean(String(draft.note || "").trim())) return true;
  if (Boolean(draft.autoAdjust)) return true;
  return false;
}

export function getRemainingToReceiveBaseQty(item) {
  if (!item) return 0;
  const ordered = roundQty(item.orderedBaseQty);
  const received = roundQty(
    item.receivedBaseQty !== undefined
      ? item.receivedBaseQty
      : item.receivedOnDateQty,
  );
  const cumPending = roundQty(
    item.cumPendingReceiveQty !== undefined
      ? item.cumPendingReceiveQty
      : item.pendingOrderQty,
  );

  if (ordered > 0) {
    return roundQty(Math.max(0, ordered - received));
  }

  if (item.remainingOnDateQty !== undefined) {
    const remDate = roundQty(item.remainingOnDateQty);
    if (remDate > 0) return remDate;
  }

  return roundQty(Math.max(0, cumPending));
}

export function calcAutoAdjustBaseQty(item, draft) {
  if (!item || !draft || !draft.autoAdjust) return 0;
  const ordered = roundQty(item.orderedBaseQty);
  if (ordered <= 0) return 0;

  const received = roundQty(
    item.receivedBaseQty !== undefined
      ? item.receivedBaseQty
      : item.receivedOnDateQty,
  );
  const units = getItemUnits(item);
  const activeUnit = units[draft.unitIndex || 0] || units[0];
  const factor = getUnitFactor(activeUnit);
  const validQty = parseValidQty(draft.qty);
  const addedReceived =
    validQty !== null ? calcConvertedQty(validQty, factor) : 0;
  const totalReceived = roundQty(received + addedReceived);

  return roundQty(totalReceived - ordered);
}

export function shouldHideFillRemaining(item, draft = null) {
  if (!item) return true;
  if (draft && draft.autoAdjust) return true;
  if (item.hideFillRemaining === true) return true;
  return getRemainingToReceiveBaseQty(item) <= 0;
}

export function getSuggestedReceiveBaseQty(item, draft = null) {
  if (!item || shouldHideFillRemaining(item, draft)) return 0;
  return getRemainingToReceiveBaseQty(item);
}

export function getSuggestedReceiveUnitQty(item, activeUnit, draft = null) {
  const baseSuggested = getSuggestedReceiveBaseQty(item, draft);
  if (baseSuggested <= 0) return 0;
  return calcReverseUnitQty(baseSuggested, getUnitFactor(activeUnit));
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
      const rem = shouldHideFillRemaining(item, draft)
        ? 0
        : getRemainingToReceiveBaseQty(item);
      const ordered = roundQty(item.orderedBaseQty);
      if (state.quickFilter === "HAS_ORDER") {
        return rem > 0 || ordered > 0;
      }
      if (state.quickFilter === "PENDING_ONLY") {
        return rem > 0;
      }
    }

    return true;
  });

  if (!isReceive) return filtered;

  return filtered
    .map((item, idx) => {
      const draft = state.drafts[getDraftKey(item.code, state.activeMode)];
      const rem = shouldHideFillRemaining(item, draft)
        ? 0
        : getRemainingToReceiveBaseQty(item);
      const ordered = roundQty(item.orderedBaseQty);
      const priority = rem > 0 ? 0 : ordered > 0 ? 1 : 2;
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
  const modeLower = state.activeMode.toLowerCase();

  for (const item of state.items) {
    const draft = state.drafts[getDraftKey(item.code, state.activeMode)];
    if (!draft) continue;

    const qty = parseValidQty(draft.qty);
    const hasValidQty = qty !== null && qty > 0;
    const units = getItemUnits(item);
    const activeUnit = units[draft.unitIndex || 0] || units[0];
    const factor = getUnitFactor(activeUnit);
    const deptName = String(item.department || "").trim();
    const deptCode = normalizeDeptKey(item.deptCode || deptName);
    const costResolved = resolveItemCostGroup(item, draft);
    const itemGroup = getItemCategoryName(item);
    const selectedVendor =
      state.activeMode === "RECEIVE"
        ? getCardSelectedVendor(item, draft)
        : null;
    const note = String(draft.note || "").trim();

    if (hasValidQty) {
      const unitPrice =
        state.activeMode === "RECEIVE"
          ? parseValidPrice(getEffectivePriceText(item, draft))
          : 0;
      const lineTotal =
        state.activeMode === "RECEIVE" ? calcLineTotal(qty, unitPrice) : 0;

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
        convertedQty: calcConvertedQty(qty, factor),
        unitPrice,
        lineTotal,
        note,
        mode: modeLower,
        orderDate: state.date,
      });
    }

    // Nếu tích "Tự cân báo" ở tab Nhận Hàng và có số báo trong ngày:
    // Sinh bút toán "Điều chỉnh" (âm khi giảm báo, dương khi tăng báo) để cân bằng báo & nhận
    if (state.activeMode === "RECEIVE" && draft.autoAdjust) {
      const adjustBaseQty = calcAutoAdjustBaseQty(item, draft);
      if (adjustBaseQty !== 0) {
        const adjustNote = note
          ? `${note} (Điều chỉnh cân báo/nhận)`
          : adjustBaseQty < 0
            ? "Điều chỉnh giảm báo chốt nhận"
            : "Điều chỉnh tăng báo theo thực nhận";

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
          unitLabel: item.baseUnit || activeUnit.label || "",
          qty: adjustBaseQty,
          factor: 1,
          convertedQty: adjustBaseQty,
          unitPrice: 0,
          lineTotal: 0,
          note: adjustNote,
          mode: "adjust",
          orderDate: state.date,
        });
      }
    }
  }

  return entries;
}
