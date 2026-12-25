import {
  foldVietnamese,
  roundQty,
  formatQty,
  formatMoney,
  getTodayISO,
  addDaysISO,
  parseValidQty,
  parseValidPrice,
  getItemUnits,
  getDefaultUnitIndex,
  getUnitFactor,
  calcConvertedQty,
  calcReverseUnitQty,
  calcLineTotal,
  formatConversionHint,
  buildDraftKey,
} from "./sharedCore.js";

import {
  fetchDailyOrderReceiveData,
  buildOrderReceiveBatchPayload,
  submitOrderReceiveBatch,
} from "./gasService.js";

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
  getUnitFactor,
  calcConvertedQty,
  formatConversionHint,
  buildDraftKey,
};

export const STAFF_STORAGE_KEY = "nh_staff_name";

export function normalizeDeptKey(rawDept) {
  const s = String(rawDept ?? "")
    .trim()
    .toUpperCase();
  if (!s) return "";
  if (["BE", "BẾP", "BEP", "BỘ PHẬN BẾP"].includes(s)) return "BE";
  if (["BA", "BÀN", "BAN", "BỘ PHẬN BÀN"].includes(s)) return "BA";
  if (["QL", "QUẢN LÝ", "QUAN LY", "BỘ PHẬN QUẢN LÝ"].includes(s)) return "QL";
  if (["ALL", "TẤT CẢ", "TAT CA"].includes(s)) return "ALL";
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

export function buildVendorShortTitle(vendor) {
  const code = String(vendor?.code || "").trim();
  const name = String(vendor?.name || "").trim();
  return code ? `${code} - ${name}` : name;
}

export function hasDraftActivity(draft) {
  if (!draft || typeof draft !== "object") return false;
  if (parseValidQty(draft.qty) !== null) return true;
  if (
    Boolean(draft.isTotalManual) &&
    String(draft.manualTotal ?? "").trim() !== ""
  )
    return true;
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
    return {
      name: String(match[1] || "").trim() || String(fallbackName || "").trim(),
      unitLabel:
        String(match[2] || "").trim() || String(fallbackUnit || "").trim(),
      hasOverride: Boolean(String(match[1] || "").trim()),
    };
  }
  return {
    name: clean,
    unitLabel: String(fallbackUnit || "").trim(),
    hasOverride: true,
  };
}

export function getItemCategoryName(item) {
  return String(item?.itemGroup || item?.category || "").trim();
}

export function getItemWarehouseName(item) {
  return String(item?.warehouse || item?.department || "").trim();
}

export function getItemOrderedNoteText(item) {
  if (!item) return "";
  if (String(item.orderedNoteText || "").trim())
    return String(item.orderedNoteText).trim();
  if (Array.isArray(item.orderedNotes) && item.orderedNotes.length > 0) {
    return item.orderedNotes
      .map((n) => String(n || "").trim())
      .filter(Boolean)
      .join(" • ");
  }
  return "";
}

export function createAppStore() {
  const state = $state({
    activeMode: "ORDER", // "ORDER" | "RECEIVE" | "SUMMARY"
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
    modal: {
      open: false,
      title: "",
      body: "",
      detail: "",
    },
  });

  function findVendorByKey(key) {
    if (!key) return null;
    return state.vendors.find((v) => v._key === key) || null;
  }

  function findVendorByCodeOrName(code, name) {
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
        return (
          (cleanCode && vCode === cleanCode) ||
          (cleanName && vName === cleanName)
        );
      }) || null
    );
  }

  function getHeaderDefaultVendor() {
    return state.defaultVendorKey
      ? findVendorByKey(state.defaultVendorKey)
      : null;
  }

  function getCardSelectedVendor(item, draft) {
    if (draft?.supplierKey) {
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
    return state.lastVendorKey ? findVendorByKey(state.lastVendorKey) : null;
  }

  function getDraftKeyForActive(code) {
    return buildDraftKey([state.date, state.activeMode, code]);
  }

  function getRemainingToReceiveBaseQty(item) {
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
    if (ordered > 0) return roundQty(Math.max(0, ordered - received));
    if (item.remainingOnDateQty !== undefined) {
      const remDate = roundQty(item.remainingOnDateQty);
      if (remDate > 0) return remDate;
    }
    return roundQty(Math.max(0, cumPending));
  }

  function shouldHideFillRemaining(item, draft = null) {
    if (!item) return true;
    if (draft?.autoAdjust) return true;
    if (item.hideFillRemaining === true) return true;
    return getRemainingToReceiveBaseQty(item) <= 0;
  }

  function getSuggestedReceiveUnitQty(item, activeUnit, draft = null) {
    const baseSuggested = shouldHideFillRemaining(item, draft)
      ? 0
      : getRemainingToReceiveBaseQty(item);
    if (baseSuggested <= 0) return 0;
    return calcReverseUnitQty(baseSuggested, getUnitFactor(activeUnit));
  }

  function calcAutoAdjustBaseQty(item, draft) {
    if (!item || !draft?.autoAdjust) return 0;
    const ordered = roundQty(item.orderedBaseQty);
    if (ordered <= 0) return 0;
    const received = roundQty(
      item.receivedBaseQty !== undefined
        ? item.receivedBaseQty
        : item.receivedOnDateQty,
    );
    const units = getItemUnits(item);
    const activeUnit = units[draft.unitIndex || 0] || units[0];
    const validQty = parseValidQty(draft.qty);
    const addedReceived =
      validQty !== null
        ? calcConvertedQty(validQty, getUnitFactor(activeUnit))
        : 0;
    return roundQty(received + addedReceived - ordered);
  }

  function getExceptionCostCodes(item) {
    if (!item) return [];
    const rawList = Array.isArray(item.exceptionCostGroupCodes)
      ? item.exceptionCostGroupCodes
      : Array.isArray(item.allowedCostGroupCodes)
        ? item.allowedCostGroupCodes
        : [];
    const norm = rawList
      .map((c) =>
        String(c || "")
          .trim()
          .toUpperCase(),
      )
      .filter(Boolean);
    if (norm.length > 0) return Array.from(new Set(norm));
    const fallbackEx = String(item.exceptionCostGroupCode || "")
      .trim()
      .toUpperCase();
    return fallbackEx ? [fallbackEx] : [];
  }

  function getItemDefaultCostCode(item) {
    if (!item) return "";
    const explicit = String(
      item.defaultCostGroupCode || item.baseCostGroupCode || "",
    )
      .trim()
      .toUpperCase();
    if (explicit) return explicit;
    const exSet = new Set(getExceptionCostCodes(item));
    const itemCode = String(item.costGroupCode || "")
      .trim()
      .toUpperCase();
    return itemCode && !exSet.has(itemCode) ? itemCode : itemCode;
  }

  function hasExceptionRule(item) {
    return getExceptionCostCodes(item).length > 0;
  }

  function getCostGroupOptionsForItem(item = null) {
    const byCode = new Map();
    for (const cg of state.costGroups || []) {
      const code = String(cg?.code || "")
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
      const defaultCode = getItemDefaultCostCode(item);
      const scoped = new Set([
        ...(defaultCode ? [defaultCode] : []),
        ...exCodes,
      ]);
      if (scoped.size > 0) {
        options = options
          .filter((o) => scoped.has(o.code))
          .map((o) => {
            const tags = [];
            if (defaultCode && o.code === defaultCode) tags.push("Mặc định");
            if (exSet.has(o.code)) tags.push("Ngoại lệ");
            return { ...o, sourceTag: tags.join(" • ") };
          });
      }
    }
    return options.sort((a, b) =>
      String(a.name).localeCompare(String(b.name), "vi"),
    );
  }

  function findCostGroupByCode(code) {
    const clean = String(code || "")
      .trim()
      .toUpperCase();
    if (!clean) return null;
    const found = (state.costGroups || []).find(
      (c) =>
        String(c?.code || "")
          .trim()
          .toUpperCase() === clean,
    );
    return {
      code: clean,
      name: found ? String(found.name || clean).trim() : clean,
    };
  }

  function resolveItemCostGroup(item, draft) {
    const cardCode = String(draft?.costGroupCode || "")
      .trim()
      .toUpperCase();
    if (cardCode) return findCostGroupByCode(cardCode);
    const defaultCode = getItemDefaultCostCode(item);
    if (defaultCode) return findCostGroupByCode(defaultCode);
    const exCodes = getExceptionCostCodes(item);
    if (exCodes.length > 0) return findCostGroupByCode(exCodes[0]);
    return { code: "", name: "" };
  }

  function getEffectivePriceText(item, draft) {
    if (draft && draft.unitPrice !== undefined)
      return String(draft.unitPrice ?? "");
    const p = roundQty(item?.lastUnitPrice || 0);
    return p > 0 ? formatQty(p) : "";
  }

  function getEffectiveLineTotal(item, draft) {
    if (!draft) return 0;
    if (draft.isTotalManual && String(draft.manualTotal ?? "").trim() !== "") {
      const mt = parseFloat(draft.manualTotal);
      return Number.isFinite(mt) && mt >= 0 ? roundQty(mt) : 0;
    }
    const qty = parseValidQty(draft.qty);
    const priceVal = parseValidPrice(getEffectivePriceText(item, draft));
    if (qty !== null && qty > 0 && priceVal > 0)
      return roundQty(calcLineTotal(qty, priceVal));
    return 0;
  }

  const activeVoucherCode = $derived.by(() => {
    const cur = String(state.voucherCode || "")
      .trim()
      .toUpperCase();
    if (cur) return cur;
    const sug = String(state.suggestedVoucherCode || "")
      .trim()
      .toUpperCase();
    return sug || buildDefaultVoucherCode(state.date, state.nextSequence || 1);
  });

  const activeOrderVoucherCode = $derived.by(() => {
    const cur = String(state.orderVoucherCode || "")
      .trim()
      .toUpperCase();
    if (cur) return cur;
    const sug = String(state.suggestedOrderVoucherCode || "")
      .trim()
      .toUpperCase();
    return (
      sug || buildDefaultOrderVoucherCode(state.date, state.nextSequence || 1)
    );
  });

  const availableItemGroups = $derived.by(() => {
    const map = new Map();
    for (const item of state.items) {
      const grp = getItemCategoryName(item);
      if (!grp) continue;
      const k = grp.toLowerCase();
      if (!map.has(k)) map.set(k, grp);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, "vi"));
  });

  const statusCounts = $derived.by(() => {
    const isReceive = state.activeMode === "RECEIVE";
    let allCount = 0;
    let pendingCount = 0;
    let doneCount = 0;
    for (const item of state.items) {
      if (
        state.itemGroupFilter &&
        state.itemGroupFilter !== "ALL" &&
        getItemCategoryName(item).toLowerCase() !==
          String(state.itemGroupFilter).toLowerCase()
      ) {
        continue;
      }
      const draft = state.drafts[getDraftKeyForActive(item.code)];
      const hasDraft = hasDraftActivity(draft);
      const isDone = isReceive
        ? Number(item.receivedBaseQty || item.receivedOnDateQty || 0) > 0
        : Number(item.orderedBaseQty || 0) > 0;
      allCount += 1;
      if (hasDraft) pendingCount += 1;
      else if (isDone) doneCount += 1;
    }
    return { allCount, pendingCount, doneCount };
  });

  const filteredItems = $derived.by(() => {
    const isReceive = state.activeMode === "RECEIVE";
    const isOrder = state.activeMode === "ORDER";
    const kw = state.searchQuery.trim().toLowerCase();
    const groupFilter = String(state.itemGroupFilter || "ALL");

    const scoped = state.items.filter((item) => {
      if (
        groupFilter !== "ALL" &&
        getItemCategoryName(item).toLowerCase() !== groupFilter.toLowerCase()
      ) {
        return false;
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

    const filtered = scoped.filter((item) => {
      const draft = state.drafts[getDraftKeyForActive(item.code)];
      const hasDraft = Boolean(draft && parseValidQty(draft.qty) !== null);
      const isDone = isReceive
        ? roundQty(item.receivedBaseQty) > 0 ||
          roundQty(item.pendingOrderQty) > 0
        : roundQty(item.orderedBaseQty) > 0;

      const matchStatus =
        isReceive ||
        state.statusFilter === "ALL" ||
        (state.statusFilter === "DONE" && isDone) ||
        (state.statusFilter === "PENDING" && (isOrder ? hasDraft : !isDone));
      if (!matchStatus) return false;

      if (isReceive) {
        const rem = shouldHideFillRemaining(item, draft)
          ? 0
          : getRemainingToReceiveBaseQty(item);
        const ordered = roundQty(item.orderedBaseQty);
        if (state.quickFilter === "HAS_ORDER") return rem > 0 || ordered > 0;
        if (state.quickFilter === "PENDING_ONLY") return rem > 0;
      }
      return true;
    });

    if (!isReceive) return filtered;

    return filtered
      .map((item, idx) => {
        const draft = state.drafts[getDraftKeyForActive(item.code)];
        const rem = shouldHideFillRemaining(item, draft)
          ? 0
          : getRemainingToReceiveBaseQty(item);
        const ordered = roundQty(item.orderedBaseQty);
        const priority = rem > 0 ? 0 : ordered > 0 ? 1 : 2;
        return { item, idx, priority };
      })
      .sort((a, b) => a.priority - b.priority || a.idx - b.idx)
      .map((e) => e.item);
  });

  const pendingEntries = $derived.by(() => {
    if (state.activeMode === "SUMMARY") return [];
    const entries = [];
    const modeLower = state.activeMode.toLowerCase();
    const voucher =
      state.activeMode === "RECEIVE"
        ? activeVoucherCode
        : activeOrderVoucherCode;

    for (const item of state.items) {
      const draft = state.drafts[getDraftKeyForActive(item.code)];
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
          maPhieu: voucher,
          voucherCode: voucher,
        });
      }

      if (state.activeMode === "RECEIVE" && draft.autoAdjust) {
        const adjustBaseQty = calcAutoAdjustBaseQty(item, draft);
        if (adjustBaseQty !== 0) {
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
            note: note
              ? `${note} (Điều chỉnh cân báo/nhận)`
              : adjustBaseQty < 0
                ? "Điều chỉnh giảm báo chốt nhận"
                : "Điều chỉnh tăng báo theo thực nhận",
            isExpense,
            loaiGiaoDich,
            mode: "adjust",
            orderDate: state.date,
            maPhieu: voucher,
            voucherCode: voucher,
          });
        }
      }
    }
    return entries;
  });

  const voucherGrandTotal = $derived.by(() =>
    pendingEntries.reduce((sum, e) => sum + (Number(e.lineTotal) || 0), 0),
  );

  const summaryItems = $derived.by(() => {
    const kw = state.searchQuery.trim().toLowerCase();
    const groupFilter = String(state.itemGroupFilter || "ALL");
    const base = state.items
      .filter((item) => {
        const ordered = roundQty(item.orderedBaseQty);
        const received = roundQty(item.receivedBaseQty);
        const pending = roundQty(item.pendingOrderQty);
        if (!(ordered > 0 || received > 0 || pending > 0)) return false;
        if (
          groupFilter !== "ALL" &&
          getItemCategoryName(item).toLowerCase() !== groupFilter.toLowerCase()
        ) {
          return false;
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
        const diff = roundQty(
          roundQty(item.receivedBaseQty) - roundQty(item.orderedBaseQty),
        );
        const priority = diff < 0 ? 0 : 1;
        return { item, idx, priority };
      })
      .sort((a, b) => a.priority - b.priority || a.idx - b.idx)
      .map((e) => e.item);

    if (state.statusFilter === "PENDING") {
      return base.filter(
        (item) =>
          roundQty(item.receivedBaseQty) - roundQty(item.orderedBaseQty) < 0 ||
          roundQty(item.pendingOrderQty) > 0,
      );
    }
    if (state.statusFilter === "DONE") {
      return base.filter(
        (item) =>
          roundQty(item.receivedBaseQty) > 0 &&
          roundQty(item.receivedBaseQty) - roundQty(item.orderedBaseQty) >= 0,
      );
    }
    return base;
  });

  const filteredVendors = $derived.by(() => {
    const kw = foldVietnamese(state.sheetSearchKeyword);
    if (!kw) return state.vendors;
    return state.vendors.filter((v) =>
      foldVietnamese(
        `${v.code || ""} ${v.name || ""} ${v.group || ""} ${v.department || ""}`,
      ).includes(kw),
    );
  });

  function showModal(title, body, detail = "") {
    state.pickerKind = "";
    state.pickerTargetItemCode = "";
    state.modal = { open: true, title, body, detail };
  }

  function hideModal() {
    state.modal = { open: false, title: "", body: "", detail: "" };
  }

  function setStaffName(val) {
    const clean = String(val ?? "");
    state.staffName = clean;
    try {
      if (clean.trim()) localStorage.setItem(STAFF_STORAGE_KEY, clean);
      else localStorage.removeItem(STAFF_STORAGE_KEY);
    } catch (_) {}
  }

  function initStaffName() {
    try {
      const saved = localStorage.getItem(STAFF_STORAGE_KEY);
      if (saved) state.staffName = saved;
    } catch (_) {}
  }

  async function loadData(forceRefresh = false) {
    state.loading = true;
    state.errorMsg = "";
    state.statusText = forceRefresh
      ? "Đang làm mới dữ liệu..."
      : "Đang tải dữ liệu ngày...";
    try {
      const res = await fetchDailyOrderReceiveData(state.date, forceRefresh);
      if (!res.ok) {
        state.errorMsg = res.error;
        state.items = [];
        state.vendors = [];
        state.costGroups = [];
      } else {
        const prevDate = state.voucherDate;
        state.date = res.date;
        state.nextSequence = res.nextSequence || 1;
        state.suggestedVoucherCode =
          res.suggestedVoucherCode ||
          buildDefaultVoucherCode(state.date, state.nextSequence);
        if (!state.voucherCode || prevDate !== state.date)
          state.voucherCode = state.suggestedVoucherCode;
        state.suggestedOrderVoucherCode =
          res.suggestedOrderVoucherCode ||
          buildDefaultOrderVoucherCode(state.date, state.nextSequence);
        if (!state.orderVoucherCode || prevDate !== state.date)
          state.orderVoucherCode = state.suggestedOrderVoucherCode;
        state.voucherDate = state.date;
        state.items = res.items;
        state.vendors = res.vendors;
        state.costGroups = res.costGroups;
        if (
          state.lastVendorKey &&
          !state.vendors.some((v) => v._key === state.lastVendorKey)
        )
          state.lastVendorKey = "";
        if (
          state.defaultVendorKey &&
          !state.vendors.some((v) => v._key === state.defaultVendorKey)
        )
          state.defaultVendorKey = "";
      }
    } catch (err) {
      state.errorMsg = err?.message ? err.message : String(err);
    } finally {
      state.loading = false;
    }
  }

  function clearActiveDrafts() {
    for (const item of state.items) {
      delete state.drafts[getDraftKeyForActive(item.code)];
    }
  }

  function removeDraftLine(code, lineMode) {
    const key = getDraftKeyForActive(code);
    const cur = state.drafts[key];
    if (!cur) return;
    if (lineMode === "adjust") {
      const next = { ...cur, autoAdjust: false };
      if (!hasDraftActivity(next)) delete state.drafts[key];
      else state.drafts[key] = next;
    } else {
      const next = {
        ...cur,
        qty: "",
        note: lineMode === "order" ? "" : cur.note,
        manualTotal: "",
        isTotalManual: false,
      };
      if (!hasDraftActivity(next)) delete state.drafts[key];
      else state.drafts[key] = next;
    }
  }

  async function submitBatch() {
    if (state.activeMode === "SUMMARY" || state.submitting) return;
    const cleanStaff = String(state.staffName || "").trim();
    if (!cleanStaff) {
      showModal(
        "Thiếu thông tin",
        "Vui lòng nhập Tên người thực hiện trước khi gửi phiếu.",
      );
      return;
    }
    const pending = pendingEntries;
    if (!pending.length) return;

    if (state.activeMode === "RECEIVE") {
      state.voucherCode = activeVoucherCode;
      state.voucherDate = state.date;
      const missingNote = pending.find(
        (e) => e.isExpense && !String(e.note || "").trim(),
      );
      if (missingNote) {
        showModal(
          "Thiếu diễn giải chi phí",
          `Mục "${missingNote.originalName || missingNote.name}" (${missingNote.code}) đang chọn Chi phí. Vui lòng nhập theo mẫu: Tên dịch vụ (ĐVT).`,
        );
        return;
      }
      if (state.vendors.length > 0) {
        const missingVendor = pending.find(
          (e) => !e.supplierName && !e.supplierCode,
        );
        if (missingVendor) {
          state.pickerKind = "vendor";
          state.pickerTargetItemCode = missingVendor.code;
          showModal(
            "Thiếu nhà cung cấp",
            `Vui lòng chọn Nhà cung cấp cho món "${missingVendor.name}" (${missingVendor.code}).`,
          );
          return;
        }
      }
    }

    state.submitting = true;
    const voucher =
      state.activeMode === "RECEIVE"
        ? activeVoucherCode
        : activeOrderVoucherCode;
    const built = buildOrderReceiveBatchPayload({
      date: state.date,
      voucherCode: voucher,
      mode: state.activeMode,
      staffName: cleanStaff,
      pendingEntries: pending,
    });

    try {
      const res = await submitOrderReceiveBatch(built.payload);
      if (res && res.success !== false) {
        const preview = pending
          .slice(0, 8)
          .map((e) => {
            const totalPart =
              e.lineTotal > 0 ? ` (${formatQty(e.lineTotal)})` : "";
            const nccPart = e.supplierName ? ` [${e.supplierName}]` : "";
            const unitPart = e.unitLabel ? ` ${e.unitLabel}` : ` ${e.baseUnit}`;
            const typePart =
              state.activeMode === "RECEIVE" && e.loaiGiaoDich
                ? ` <${e.loaiGiaoDich}>`
                : "";
            const notePart = e.note ? ` — ${e.note}` : "";
            return `• ${e.name}: ${formatQty(e.qty)}${unitPart}${totalPart}${nccPart}${typePart}${notePart}`;
          })
          .join("\n");
        const extra =
          pending.length > 8
            ? `\n...và ${pending.length - 8} mặt hàng khác`
            : "";
        const vendorSummary =
          state.activeMode === "RECEIVE" && built.distinctSuppliers.length > 0
            ? `\nNhà cung cấp: ${built.distinctSuppliers.join(", ")}`
            : "";
        const savedVoucher = res.maPhieu || res.voucherCode || voucher;

        showModal(
          "Lưu phiếu thành công",
          `Đã ghi ${res.savedCount || pending.length} dòng ngày ${state.date}.${savedVoucher ? `\nMã phiếu: ${savedVoucher}` : ""}${vendorSummary}`,
          `Người thực hiện: ${cleanStaff}\n${preview}${extra}`,
        );

        clearActiveDrafts();
        if (state.activeMode === "RECEIVE") {
          state.voucherCode = "";
          state.voucherDate = "";
        } else if (state.activeMode === "ORDER") {
          state.orderVoucherCode = "";
          state.voucherDate = "";
        }
        await loadData(true);
      } else {
        showModal(
          "Gửi phiếu thất bại",
          res?.message || "Không thể lưu dữ liệu.",
        );
      }
    } catch (err) {
      showModal(
        "Lỗi kết nối máy chủ",
        err?.message ? err.message : String(err),
      );
    } finally {
      state.submitting = false;
    }
  }

  return {
    state,
    get activeVoucherCode() {
      return activeVoucherCode;
    },
    get activeOrderVoucherCode() {
      return activeOrderVoucherCode;
    },
    get availableItemGroups() {
      return availableItemGroups;
    },
    get statusCounts() {
      return statusCounts;
    },
    get filteredItems() {
      return filteredItems;
    },
    get pendingEntries() {
      return pendingEntries;
    },
    get voucherGrandTotal() {
      return voucherGrandTotal;
    },
    get summaryItems() {
      return summaryItems;
    },
    get filteredVendors() {
      return filteredVendors;
    },
    findVendorByKey,
    getHeaderDefaultVendor,
    getCardSelectedVendor,
    getDraftKeyForActive,
    getRemainingToReceiveBaseQty,
    shouldHideFillRemaining,
    getSuggestedReceiveUnitQty,
    calcAutoAdjustBaseQty,
    hasExceptionRule,
    getCostGroupOptionsForItem,
    resolveItemCostGroup,
    getEffectivePriceText,
    getEffectiveLineTotal,
    showModal,
    hideModal,
    setStaffName,
    initStaffName,
    loadData,
    clearActiveDrafts,
    removeDraftLine,
    submitBatch,
  };
}
