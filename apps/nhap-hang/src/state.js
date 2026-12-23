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

export function buildDefaultVoucherCode(dateStr, seq = 1) {
  const compact = String(dateStr || getTodayISO()).replace(/\D/g, "");
  const ymd = compact.length >= 8 ? compact.slice(0, 8) : "20260101";
  const num = Math.max(1, parseInt(seq, 10) || 1);
  return `MH${ymd}${String(num).padStart(2, "0")}`;
}

export function buildDefaultOrderVoucherCode(dateStr, seq = 1) {
  const compact = String(dateStr || getTodayISO()).replace(/\D/g, "");
  const ymd = compact.length >= 8 ? compact.slice(0, 8) : "20260101";
  const num = Math.max(1, parseInt(seq, 10) || 1);
  return `BH${ymd}${String(num).padStart(2, "0")}`;
}

export const state = {
  activeMode: "ORDER",
  date: getTodayISO(),
  voucherDate: "",
  voucherCode: "",
  suggestedVoucherCode: "",
  orderVoucherCode: "",
  suggestedOrderVoucherCode: "",
  nextSequence: 1,
  items: [],
  vendors: [],
  costGroups: [],
  loading: true,
  statusText: "Đang tải dữ liệu ngày...",
  errorMsg: "",
  staffName: "",
  defaultVendorKey: "",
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
  showReceiveCardsOnDesktop: false,
  showOrderCardsOnDesktop: false,
  orderRenderLimit: 40,
  composer: {
    itemCode: "",
    qty: "",
    unitIndex: 0,
    unitPrice: "",
    manualTotal: "",
    isTotalManual: false,
    costGroupCode: "",
    note: "",
    isExpense: false,
  },
  orderComposer: {
    itemCode: "",
    qty: "",
    unitIndex: 0,
    note: "",
  },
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

export function getHeaderDefaultVendor() {
  if (state.defaultVendorKey) {
    return findVendorByKey(state.defaultVendorKey);
  }
  return null;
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
  if (state.activeMode === "RECEIVE" && state.defaultVendorKey) {
    const byHeaderDefault = findVendorByKey(state.defaultVendorKey);
    if (byHeaderDefault) return byHeaderDefault;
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

export function getItemOrderedNoteText(item) {
  if (!item) return "";
  if (String(item.orderedNoteText || "").trim()) {
    return String(item.orderedNoteText || "").trim();
  }
  if (Array.isArray(item.orderedNotes) && item.orderedNotes.length > 0) {
    return item.orderedNotes
      .map((n) => String(n || "").trim())
      .filter(Boolean)
      .join(" • ");
  }
  return "";
}

export function hasDraftActivity(draft) {
  if (!draft || typeof draft !== "object") return false;
  if (parseValidQty(draft.qty) !== null) return true;
  if (
    Boolean(draft.isTotalManual) &&
    String(draft.manualTotal ?? "").trim() !== ""
  ) {
    return true;
  }
  if (Boolean(String(draft.note || "").trim())) return true;
  if (Boolean(draft.autoAdjust)) return true;
  if (Boolean(draft.isExpense)) return true;
  return false;
}

export function parseExpenseNoteOverride(rawNote, fallbackName, fallbackUnit) {
  const clean = String(rawNote || "").trim();
  if (!clean) {
    return {
      name: String(fallbackName || "").trim(),
      unitLabel: String(fallbackUnit || "").trim(),
      hasOverride: false,
    };
  }
  const match = clean.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (match) {
    const parsedName = String(match[1] || "").trim();
    const parsedUnit = String(match[2] || "").trim();
    return {
      name: parsedName || String(fallbackName || "").trim(),
      unitLabel: parsedUnit || String(fallbackUnit || "").trim(),
      hasOverride: Boolean(parsedName),
    };
  }
  return {
    name: clean,
    unitLabel: String(fallbackUnit || "").trim(),
    hasOverride: true,
  };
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

export function getItemWarehouseName(item) {
  if (!item) return "";
  return String(item.warehouse || item.department || "").trim();
}

export function getItemDeptKey(item) {
  return normalizeDeptKey(
    (item && (item.deptCode || item.warehouse || item.department)) || "",
  );
}

export function getItemCategoryName(item) {
  return String(item.itemGroup || item.category || "").trim();
}

export function getAvailableItemGroups() {
  const map = new Map();
  for (const item of state.items) {
    const grp = getItemCategoryName(item);
    if (!grp) continue;
    const key = grp.toLowerCase();
    if (!map.has(key)) {
      map.set(key, grp);
    }
  }
  return Array.from(map.values()).sort((a, b) => a.localeCompare(b, "vi"));
}

export function getExceptionCostCodes(item) {
  if (!item) return [];
  const rawList = Array.isArray(item.exceptionCostGroupCodes)
    ? item.exceptionCostGroupCodes
    : Array.isArray(item.allowedCostGroupCodes)
      ? item.allowedCostGroupCodes
      : [];
  const normalized = rawList
    .map((c) =>
      String(c || "")
        .trim()
        .toUpperCase(),
    )
    .filter(Boolean);
  if (normalized.length > 0) {
    return Array.from(new Set(normalized));
  }
  const fallbackEx = String(item.exceptionCostGroupCode || "")
    .trim()
    .toUpperCase();
  return fallbackEx ? [fallbackEx] : [];
}

export function getItemDefaultCostCode(item) {
  if (!item) return "";
  const explicitDefault = String(
    item.defaultCostGroupCode || item.baseCostGroupCode || "",
  )
    .trim()
    .toUpperCase();
  if (explicitDefault) return explicitDefault;

  const exSet = new Set(getExceptionCostCodes(item));
  const itemCode = String(item.costGroupCode || "")
    .trim()
    .toUpperCase();
  if (itemCode && !exSet.has(itemCode)) {
    return itemCode;
  }
  return itemCode;
}

export function hasExceptionRule(item) {
  return getExceptionCostCodes(item).length > 0;
}

export function getCostGroupOptionsForItem(item = null) {
  const list = Array.isArray(state.costGroups) ? state.costGroups : [];
  const byCode = new Map();

  for (const cg of list) {
    if (!cg || typeof cg !== "object") continue;
    const code = String(cg.code || "")
      .trim()
      .toUpperCase();
    if (!code || byCode.has(code)) continue;
    byCode.set(code, {
      code,
      name: String(cg.name || "").trim() || code,
      deptLabel: String(cg.department || cg.deptCode || "").trim(),
      sourceTag: "",
    });
  }

  let options = Array.from(byCode.values());

  if (item) {
    const exCodes = getExceptionCostCodes(item);
    const exSet = new Set(exCodes);
    const defaultItemCode = getItemDefaultCostCode(item);
    const scopedCodes = new Set([
      ...(defaultItemCode ? [defaultItemCode] : []),
      ...exCodes,
    ]);

    if (scopedCodes.size > 0) {
      options = options
        .filter((opt) => scopedCodes.has(opt.code))
        .map((opt) => {
          const isDefault = Boolean(
            defaultItemCode && opt.code === defaultItemCode,
          );
          const isException = exSet.has(opt.code);
          const tags = [];
          if (isDefault) tags.push("Mặc định");
          if (isException) tags.push("Ngoại lệ");
          return {
            ...opt,
            sourceTag: tags.join(" • "),
          };
        });
    }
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

  const defaultCode = getItemDefaultCostCode(item);
  if (defaultCode) {
    return findCostGroupByCode(defaultCode);
  }

  const exCodes = getExceptionCostCodes(item);
  if (exCodes.length > 0) {
    return findCostGroupByCode(exCodes[0]);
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

export function getEffectiveLineTotal(item, draft) {
  if (!draft) return 0;
  if (draft.isTotalManual && String(draft.manualTotal ?? "").trim() !== "") {
    const mt = parseFloat(draft.manualTotal);
    return Number.isFinite(mt) && mt >= 0 ? roundQty(mt) : 0;
  }
  const qty = parseValidQty(draft.qty);
  const priceVal = parseValidPrice(getEffectivePriceText(item, draft));
  if (qty !== null && qty > 0 && priceVal > 0) {
    return roundQty(calcLineTotal(qty, priceVal));
  }
  return 0;
}

export function getActiveVoucherCode() {
  const current = String(state.voucherCode || "")
    .trim()
    .toUpperCase();
  if (current) return current;
  const suggested = String(state.suggestedVoucherCode || "")
    .trim()
    .toUpperCase();
  if (suggested) return suggested;
  return buildDefaultVoucherCode(state.date, state.nextSequence || 1);
}

export function getActiveOrderVoucherCode() {
  const current = String(state.orderVoucherCode || "")
    .trim()
    .toUpperCase();
  if (current) return current;
  const suggested = String(state.suggestedOrderVoucherCode || "")
    .trim()
    .toUpperCase();
  if (suggested) return suggested;
  return buildDefaultOrderVoucherCode(state.date, state.nextSequence || 1);
}

export function getPendingEntries() {
  if (state.activeMode === "SUMMARY") return [];
  const entries = [];
  const modeLower = state.activeMode.toLowerCase();
  const activeVoucher =
    state.activeMode === "RECEIVE"
      ? getActiveVoucherCode()
      : state.activeMode === "ORDER"
        ? getActiveOrderVoucherCode()
        : "";

  for (const item of state.items) {
    const draft = state.drafts[getDraftKey(item.code, state.activeMode)];
    if (!draft) continue;

    const qty = parseValidQty(draft.qty);
    const hasValidQty = qty !== null && qty > 0;
    const note = String(draft.note || "").trim();
    const hasOrderNoteOnly =
      state.activeMode === "ORDER" && !hasValidQty && Boolean(note);

    if (!hasValidQty && !hasOrderNoteOnly && !draft.autoAdjust) continue;

    const effectiveQty = hasValidQty ? qty : 0;
    const units = getItemUnits(item);
    const activeUnit = units[draft.unitIndex || 0] || units[0];
    const factor = getUnitFactor(activeUnit);
    const warehouseName = getItemWarehouseName(item);
    const deptCode = normalizeDeptKey(item.deptCode || warehouseName);
    const costResolved = resolveItemCostGroup(item, draft);
    const itemGroup = getItemCategoryName(item);
    const selectedVendor =
      state.activeMode === "RECEIVE"
        ? getCardSelectedVendor(item, draft)
        : null;
    const isExpense =
      state.activeMode === "RECEIVE" ? Boolean(draft.isExpense) : false;
    const loaiGiaoDich =
      state.activeMode === "RECEIVE"
        ? isExpense
          ? "Chi Phí"
          : "Nhận Hàng"
        : "Báo Hàng";

    const rawUnitLabel = activeUnit.label || item.baseUnit || "";
    const resolvedDisplay = isExpense
      ? parseExpenseNoteOverride(note, item.name, rawUnitLabel)
      : { name: item.name, unitLabel: rawUnitLabel, hasOverride: false };

    if (hasValidQty || hasOrderNoteOnly) {
      const isTotalManual =
        state.activeMode === "RECEIVE" &&
        Boolean(draft.isTotalManual) &&
        String(draft.manualTotal ?? "").trim() !== "" &&
        Number.isFinite(parseFloat(draft.manualTotal)) &&
        parseFloat(draft.manualTotal) >= 0;
      const lineTotal =
        state.activeMode === "RECEIVE" && hasValidQty
          ? isTotalManual
            ? roundQty(parseFloat(draft.manualTotal))
            : calcLineTotal(
                effectiveQty,
                parseValidPrice(getEffectivePriceText(item, draft)),
              )
          : 0;
      const unitPrice =
        state.activeMode === "RECEIVE" && hasValidQty
          ? isTotalManual
            ? roundQty(lineTotal / effectiveQty)
            : parseValidPrice(getEffectivePriceText(item, draft))
          : 0;

      entries.push({
        code: item.code,
        name: resolvedDisplay.name,
        originalName: item.name,
        warehouse: warehouseName,
        department: warehouseName,
        deptCode,
        costGroupCode: costResolved.code,
        costGroupName: costResolved.name,
        supplierCode: selectedVendor ? selectedVendor.code : "",
        supplierName: selectedVendor ? selectedVendor.name : "",
        itemGroup,
        category: itemGroup,
        baseUnit: item.baseUnit || "",
        unitLabel: resolvedDisplay.unitLabel,
        qty: effectiveQty,
        factor,
        convertedQty: calcConvertedQty(effectiveQty, factor),
        unitPrice,
        lineTotal,
        isTotalManual,
        note,
        isExpense,
        loaiGiaoDich,
        mode: modeLower,
        orderDate: state.date,
        maPhieu: activeVoucher,
        voucherCode: activeVoucher,
      });
    }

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
          name: resolvedDisplay.name,
          originalName: item.name,
          warehouse: warehouseName,
          department: warehouseName,
          deptCode,
          costGroupCode: costResolved.code,
          costGroupName: costResolved.name,
          supplierCode: selectedVendor ? selectedVendor.code : "",
          supplierName: selectedVendor ? selectedVendor.name : "",
          itemGroup,
          category: itemGroup,
          baseUnit: item.baseUnit || "",
          unitLabel: item.baseUnit || resolvedDisplay.unitLabel || "",
          qty: adjustBaseQty,
          factor: 1,
          convertedQty: adjustBaseQty,
          unitPrice: 0,
          lineTotal: 0,
          isTotalManual: false,
          note: adjustNote,
          isExpense,
          loaiGiaoDich,
          mode: "adjust",
          orderDate: state.date,
          maPhieu: activeVoucher,
          voucherCode: activeVoucher,
        });
      }
    }
  }

  return entries;
}
