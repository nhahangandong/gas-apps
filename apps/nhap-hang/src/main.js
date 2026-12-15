import "./style.css";
import {
  escapeHtml,
  foldVietnamese,
  formatQty,
  isZaloWebView,
  calcKeyboardOffset,
  scrollElementIntoViewSafe,
} from "@gas-apps/shared-core";
import { buildDraftPreviewModalData } from "@gas-apps/shared-core/drafts";
import { createModalController } from "@gas-apps/ui-kit";
import {
  state,
  getDefaultUnitIndex,
  buildVendorShortTitle,
  getFilteredVendors,
  getCardSelectedVendor,
  getDraftKey,
  getAvailableItemGroups,
  hasExceptionRule,
  getCostGroupOptionsForItem,
  resolveItemCostGroup,
  getPendingEntries,
} from "./state.js";
import {
  fetchDailyOrderReceiveData,
  buildOrderReceiveBatchPayload,
  submitOrderReceiveBatch,
} from "./gasService.js";
import {
  setStaffNameValue,
  updateStatusCountersAndFooter,
  renderHeaderControls,
} from "./renderHeader.js";
import { renderEntriesView, syncCardLiveState } from "./renderEntries.js";
import { renderSummaryView } from "./renderSummary.js";
import { bindAppEvents } from "./events.js";

const STAFF_STORAGE_KEY = "nh_staff_name";

const el = {
  dateSelect: document.getElementById("dateSelect"),
  todayBtn: document.getElementById("todayBtn"),
  tomorrowBtn: document.getElementById("tomorrowBtn"),
  refreshBtn: document.getElementById("refreshBtn"),
  receiveSetupBar: document.getElementById("receiveSetupBar"),
  orderStaffBar: document.getElementById("orderStaffBar"),
  orderStaffInput: document.getElementById("orderStaffInput"),
  clearOrderStaffBtn: document.getElementById("clearOrderStaffBtn"),
  clearReceiveStaffBtn: document.getElementById("clearReceiveStaffBtn"),
  statusPills: document.getElementById("statusPills"),
  quickFilterRow: document.getElementById("quickFilterRow"),
  tabOrder: document.getElementById("tabOrder"),
  tabReceive: document.getElementById("tabReceive"),
  tabSummary: document.getElementById("tabSummary"),
  viewEntries: document.getElementById("viewEntries"),
  viewSummary: document.getElementById("viewSummary"),
  staffNameInput: document.getElementById("staffNameInput"),
  vendorBackdrop: document.getElementById("vendorBackdrop"),
  vendorPickerPanel: document.getElementById("vendorPickerPanel"),
  vendorPickerTitle: document.getElementById("vendorPickerTitle"),
  vendorCloseBtn: document.getElementById("vendorCloseBtn"),
  vendorSheetSearchInput: document.getElementById("vendorSheetSearchInput"),
  vendorPickerList: document.getElementById("vendorPickerList"),
  bottomSearchBar: document.getElementById("bottomSearchBar"),
  searchInput: document.getElementById("searchInput"),
  clearSearchBtn: document.getElementById("clearSearchBtn"),
  itemGroupPickerBtn: document.getElementById("itemGroupPickerBtn"),
  itemGroupPickerLabel: document.getElementById("itemGroupPickerLabel"),
  listContainer: document.getElementById("listContainer"),
  summaryContainer: document.getElementById("summaryContainer"),
  statDate: document.getElementById("statDate"),
  statOrderCount: document.getElementById("statOrderCount"),
  statReceiveCount: document.getElementById("statReceiveCount"),
  statReceiveValue: document.getElementById("statReceiveValue"),
  appFooter: document.getElementById("appFooter"),
  previewDraftsBtn: document.getElementById("previewDraftsBtn"),
  draftCountText: document.getElementById("draftCountText"),
  clearDraftsBtn: document.getElementById("clearDraftsBtn"),
  submitBtn: document.getElementById("submitBtn"),
  modalBackdrop: document.getElementById("modalBackdrop"),
  modalTitle: document.getElementById("modalTitle"),
  modalBody: document.getElementById("modalBody"),
  modalDetail: document.getElementById("modalDetail"),
  modalOkBtn: document.getElementById("modalOkBtn"),
};

let isSubmittingLock = false;
let pickerOpen = false;
let lastPickerTriggerEl = null;
let rafViewportId = null;

function scrollToTopSmooth() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

const modal = createModalController({
  backdropEl: el.modalBackdrop,
  titleEl: el.modalTitle,
  bodyEl: el.modalBody,
  detailEl: el.modalDetail,
  okBtnEl: el.modalOkBtn,
  onBeforeOpen: () => closePickerSheet(false),
});

function isModalOpen() {
  return modal.isOpen();
}

function showModal(title, body, detail = "") {
  modal.show(title, body, detail);
}

function hideModal() {
  modal.hide();
}

function updatePickerKeyboardHighlight(nextIdx) {
  if (!el.vendorPickerList) return;
  const buttons = Array.from(
    el.vendorPickerList.querySelectorAll("button[data-pick-value]"),
  );
  if (buttons.length === 0) {
    state.pickerHighlightIndex = -1;
    return;
  }
  const normalized =
    ((nextIdx % buttons.length) + buttons.length) % buttons.length;
  state.pickerHighlightIndex = normalized;

  buttons.forEach((btn, idx) => {
    const active = idx === normalized;
    btn.classList.toggle("is-keyboard-active", active);
    if (active) {
      btn.scrollIntoView({ block: "nearest" });
    }
  });
}

function renderPickerList() {
  if (!el.vendorPickerList) return;
  const kw = foldVietnamese(state.sheetSearchKeyword);

  if (state.pickerKind === "item_group") {
    const allGroups = getAvailableItemGroups();
    const filteredGroups = kw
      ? allGroups.filter((g) => foldVietnamese(g).includes(kw))
      : allGroups;
    const activeVal = String(state.itemGroupFilter || "ALL");

    if (el.vendorPickerTitle) {
      el.vendorPickerTitle.textContent = "Lọc theo nhóm hàng hóa";
    }
    if (el.vendorSheetSearchInput) {
      el.vendorSheetSearchInput.placeholder = "Lọc nhanh nhóm hàng...";
    }

    const allRowHtml = !kw
      ? `<button
          type="button"
          class="vendor-option-card${activeVal === "ALL" ? " is-selected" : ""}"
          data-pick-value="ALL"
        >
          <div class="vendor-option-main">
            <div class="vendor-option-title">Tất cả nhóm hàng</div>
            <div class="vendor-option-sub">Hiển thị toàn bộ nhóm hàng hóa</div>
          </div>
          <div class="vendor-option-check">${activeVal === "ALL" ? "✓" : ""}</div>
        </button>`
      : "";

    if (filteredGroups.length === 0) {
      el.vendorPickerList.innerHTML =
        allRowHtml +
        `<div class="vendor-empty-box">Không tìm thấy nhóm hàng phù hợp.</div>`;
      state.pickerHighlightIndex = -1;
      return;
    }

    const rowsHtml = filteredGroups
      .map((grp) => {
        const isSelected = activeVal.toLowerCase() === grp.toLowerCase();
        return `
          <button
            type="button"
            class="vendor-option-card${isSelected ? " is-selected" : ""}"
            data-pick-value="${escapeHtml(grp)}"
          >
            <div class="vendor-option-main">
              <div class="vendor-option-title">${escapeHtml(grp)}</div>
              <div class="vendor-option-sub">Nhóm hàng hóa</div>
            </div>
            <div class="vendor-option-check">${isSelected ? "✓" : ""}</div>
          </button>
        `;
      })
      .join("");

    el.vendorPickerList.innerHTML = allRowHtml + rowsHtml;
    const selIdx = Array.from(
      el.vendorPickerList.querySelectorAll("button[data-pick-value]"),
    ).findIndex((b) => b.classList.contains("is-selected"));
    updatePickerKeyboardHighlight(selIdx >= 0 ? selIdx : 0);
    return;
  }

  if (state.pickerKind === "cost") {
    const code = state.pickerTargetItemCode;
    const item = code ? state.items.find((i) => i.code === code) : null;
    const draft = code ? state.drafts[getDraftKey(code, "RECEIVE")] : null;
    const resolved = item ? resolveItemCostGroup(item, draft) : { code: "" };
    const currentCode = String(
      (draft && draft.costGroupCode) || resolved.code || "",
    )
      .trim()
      .toUpperCase();
    const hasException = Boolean(item && hasExceptionRule(item));

    if (el.vendorPickerTitle) {
      el.vendorPickerTitle.textContent = item
        ? hasException
          ? `Nhóm chi phí (Mặc định + Ngoại lệ): ${item.name}`
          : `Nhóm chi phí: ${item.name}`
        : "Chọn nhóm chi phí";
    }
    if (el.vendorSheetSearchInput) {
      el.vendorSheetSearchInput.placeholder =
        "Lọc nhanh mã hoặc tên nhóm chi phí...";
    }

    const options = getCostGroupOptionsForItem(item);
    const filteredOptions = kw
      ? options.filter((o) =>
          foldVietnamese(
            `${o.code} ${o.name} ${o.deptLabel} ${o.sourceTag || ""}`,
          ).includes(kw),
        )
      : options;

    const clearRowHtml = !kw
      ? `<button
          type="button"
          class="vendor-option-card${!currentCode ? " is-selected" : ""}"
          data-pick-value=""
        >
          <div class="vendor-option-main">
            <div class="vendor-option-title">-- Nhóm chi phí --</div>
            <div class="vendor-option-sub">${
              hasException
                ? "Ưu tiên nhóm mặc định • Có mở thêm nhóm ngoại lệ"
                : "Bỏ chọn nhóm chi phí cho dòng này"
            }</div>
          </div>
          <div class="vendor-option-check">${!currentCode ? "✓" : ""}</div>
        </button>`
      : "";

    if (filteredOptions.length === 0) {
      el.vendorPickerList.innerHTML =
        clearRowHtml +
        `<div class="vendor-empty-box">Không tìm thấy nhóm chi phí phù hợp.</div>`;
      state.pickerHighlightIndex = -1;
      return;
    }

    const rowsHtml = filteredOptions
      .map((opt) => {
        const isSelected = opt.code === currentCode;
        const metaParts = [opt.code];
        if (opt.deptLabel) metaParts.push(opt.deptLabel);
        if (opt.sourceTag) metaParts.push(opt.sourceTag);
        const subText = metaParts.join(" • ");
        return `
          <button
            type="button"
            class="vendor-option-card${isSelected ? " is-selected" : ""}"
            data-pick-value="${escapeHtml(opt.code)}"
          >
            <div class="vendor-option-main">
              <div class="vendor-option-title">${escapeHtml(opt.name)}</div>
              <div class="vendor-option-sub">${escapeHtml(subText)}</div>
            </div>
            <div class="vendor-option-check">${isSelected ? "✓" : ""}</div>
          </button>
        `;
      })
      .join("");

    el.vendorPickerList.innerHTML = clearRowHtml + rowsHtml;
    const selIdx = Array.from(
      el.vendorPickerList.querySelectorAll("button[data-pick-value]"),
    ).findIndex((b) => b.classList.contains("is-selected"));
    updatePickerKeyboardHighlight(selIdx >= 0 ? selIdx : 0);
    return;
  }

  const list = getFilteredVendors();
  const code = state.pickerTargetItemCode;
  const draft = code ? state.drafts[getDraftKey(code, "RECEIVE")] : null;
  const item = code ? state.items.find((i) => i.code === code) : null;
  const currentVendor = code ? getCardSelectedVendor(item, draft) : null;

  if (el.vendorPickerTitle) {
    el.vendorPickerTitle.textContent = item
      ? `NCC: ${item.name}`
      : "Chọn nhà cung cấp cho món";
  }
  if (el.vendorSheetSearchInput) {
    el.vendorSheetSearchInput.placeholder =
      "Lọc nhanh tên, mã hoặc nhóm NCC...";
  }

  const clearRowHtml = !kw
    ? `<button
        type="button"
        class="vendor-option-card${!currentVendor ? " is-selected" : ""}"
        data-pick-value=""
      >
        <div class="vendor-option-main">
          <div class="vendor-option-title">Chưa chọn nhà cung cấp</div>
          <div class="vendor-option-sub">Bỏ chọn NCC cho dòng này</div>
        </div>
        <div class="vendor-option-check">${!currentVendor ? "✓" : ""}</div>
      </button>`
    : "";

  if (list.length === 0) {
    el.vendorPickerList.innerHTML =
      clearRowHtml +
      `<div class="vendor-empty-box">Không tìm thấy nhà cung cấp phù hợp.</div>`;
    state.pickerHighlightIndex = -1;
    return;
  }

  const rowsHtml = list
    .map((v) => {
      const isSelected = currentVendor && currentVendor._key === v._key;
      const title = buildVendorShortTitle(v);
      const subParts = [];
      if (v.group) subParts.push(v.group);
      const whName = v.warehouse || v.department;
      if (whName) subParts.push(whName);
      const subText = subParts.join(" • ") || "Nhà cung cấp";

      return `
        <button
          type="button"
          class="vendor-option-card${isSelected ? " is-selected" : ""}"
          data-pick-value="${escapeHtml(v._key)}"
        >
          <div class="vendor-option-main">
            <div class="vendor-option-title">${escapeHtml(title)}</div>
            <div class="vendor-option-sub">${escapeHtml(subText)}</div>
          </div>
          <div class="vendor-option-check">${isSelected ? "✓" : ""}</div>
        </button>
      `;
    })
    .join("");

  el.vendorPickerList.innerHTML = clearRowHtml + rowsHtml;
  const selIdx = Array.from(
    el.vendorPickerList.querySelectorAll("button[data-pick-value]"),
  ).findIndex((b) => b.classList.contains("is-selected"));
  updatePickerKeyboardHighlight(selIdx >= 0 ? selIdx : 0);
}

function openPickerSheet(kind, targetItemCode = "", triggerEl = null) {
  if (kind === "vendor" || kind === "cost") {
    if (state.activeMode !== "RECEIVE" || !targetItemCode) return;
  }

  lastPickerTriggerEl =
    triggerEl ||
    (document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null);
  state.pickerKind = kind;
  state.pickerTargetItemCode = targetItemCode;
  state.pickerHighlightIndex = -1;
  pickerOpen = true;
  state.sheetSearchKeyword = "";
  if (el.vendorSheetSearchInput) {
    el.vendorSheetSearchInput.value = "";
  }
  renderPickerList();
  el.vendorBackdrop?.classList.remove("hidden");
  el.vendorPickerPanel?.classList.remove("hidden");
  setTimeout(() => {
    el.vendorSheetSearchInput?.focus();
  }, 20);
}

function closePickerSheet(restoreFocus = true) {
  pickerOpen = false;
  state.pickerKind = "";
  state.pickerTargetItemCode = "";
  state.pickerHighlightIndex = -1;
  state.sheetSearchKeyword = "";
  el.vendorBackdrop?.classList.add("hidden");
  el.vendorPickerPanel?.classList.add("hidden");
  if (
    restoreFocus &&
    lastPickerTriggerEl &&
    document.contains(lastPickerTriggerEl)
  ) {
    const target = lastPickerTriggerEl;
    lastPickerTriggerEl = null;
    setTimeout(() => target.focus(), 10);
  } else {
    lastPickerTriggerEl = null;
  }
}

function focusCardField(code, action) {
  if (!code || !el.listContainer) return;
  const selector = `[data-action="${CSS.escape(action)}"][data-code="${CSS.escape(code)}"]`;
  const target = el.listContainer.querySelector(selector);
  if (target && typeof target.focus === "function") {
    target.focus();
  }
}

function applyPickedValue(rawValue) {
  const kind = state.pickerKind;
  const code = state.pickerTargetItemCode;

  if (kind === "item_group") {
    const picked = String(rawValue ?? "").trim();
    state.itemGroupFilter =
      !picked || picked.toUpperCase() === "ALL" ? "ALL" : picked;
    closePickerSheet(true);
    render();
    scrollToTopSmooth();
    return;
  }

  if (kind === "cost" && code) {
    const item = state.items.find((i) => i.code === code);
    const draftKey = getDraftKey(code, "RECEIVE");
    const cur = state.drafts[draftKey] || {
      qty: "",
      unitIndex: item ? getDefaultUnitIndex(item, "RECEIVE") : 0,
      unitPrice: undefined,
      note: "",
      costGroupCode: "",
      supplierKey: "",
      supplierCode: "",
      supplierName: "",
      isExpense: false,
    };
    const chosenCost = String(rawValue || "")
      .trim()
      .toUpperCase();
    if (chosenCost) {
      state.lastCostGroupCode = chosenCost;
    }
    state.drafts[draftKey] = {
      ...cur,
      costGroupCode: chosenCost,
    };
    closePickerSheet(false);
    renderEntriesView(el, {
      onRetry: loadData,
      onScheduleViewport: scheduleViewportSync,
    });
    updateStatusCountersAndFooter(el, {
      isSubmittingLock,
      onSyncViewport: syncBottomSearchOffset,
    });
    focusCardField(code, "qty");
    return;
  }

  if (kind === "vendor" && code) {
    const item = state.items.find((i) => i.code === code);
    const draftKey = getDraftKey(code, "RECEIVE");
    const cur = state.drafts[draftKey] || {
      qty: "",
      unitIndex: item ? getDefaultUnitIndex(item, "RECEIVE") : 0,
      unitPrice: undefined,
      note: "",
      costGroupCode: "",
      supplierKey: "",
      supplierCode: "",
      supplierName: "",
      isExpense: false,
    };
    const found = rawValue
      ? state.vendors.find((v) => v._key === rawValue) || null
      : null;
    state.lastVendorKey = found ? found._key : "";

    state.drafts[draftKey] = {
      ...cur,
      supplierKey: found ? found._key : "",
      supplierCode: found ? found.code : "",
      supplierName: found ? found.name : "",
    };
    closePickerSheet(false);
    renderEntriesView(el, {
      onRetry: loadData,
      onScheduleViewport: scheduleViewportSync,
    });
    updateStatusCountersAndFooter(el, {
      isSubmittingLock,
      onSyncViewport: syncBottomSearchOffset,
    });
    focusCardField(code, "qty");
    return;
  }

  closePickerSheet(true);
}

function openDraftsPreviewModal() {
  const pending = getPendingEntries();
  const modeLabel = state.activeMode === "RECEIVE" ? "Nhận Hàng" : "Báo Hàng";
  const preview = buildDraftPreviewModalData({
    entries: pending,
    date: state.date,
    modeLabel,
  });
  showModal(preview.title, preview.body, preview.detail);
}

function syncBottomSearchOffset() {
  if (!el.bottomSearchBar) return;
  const isSummary = state.activeMode === "SUMMARY";
  el.bottomSearchBar.classList.remove("hidden");

  const keyboardShift = calcKeyboardOffset({
    visualViewport: window.visualViewport,
    activeElement: document.activeElement,
    windowInnerHeight: window.innerHeight,
    clientHeight: document.documentElement.clientHeight,
    isZalo: isZaloWebView(),
  });

  const footerHeight =
    !isSummary && el.appFooter && !el.appFooter.classList.contains("hidden")
      ? Math.round(el.appFooter.getBoundingClientRect().height)
      : 0;
  const searchBarHeight = Math.round(
    el.bottomSearchBar.getBoundingClientRect().height,
  );

  document.documentElement.style.setProperty("--footer-h", `${footerHeight}px`);
  document.documentElement.style.setProperty(
    "--bottom-search-h",
    `${searchBarHeight}px`,
  );
  document.documentElement.style.setProperty(
    "--bottom-offset",
    `${keyboardShift}px`,
  );

  if (
    el.appFooter &&
    !isSummary &&
    !el.appFooter.classList.contains("hidden")
  ) {
    el.appFooter.style.transform = `translate3d(0, ${-keyboardShift}px, 0)`;
  } else if (el.appFooter) {
    el.appFooter.style.transform = "translate3d(0, 0, 0)";
  }
  el.bottomSearchBar.style.transform = `translate3d(0, ${-keyboardShift}px, 0)`;
}

function scheduleViewportSync() {
  if (rafViewportId !== null) return;
  rafViewportId = window.requestAnimationFrame(() => {
    rafViewportId = null;
    syncBottomSearchOffset();
  });
}

function ensureFocusedCardVisible(target) {
  if (!target || !target.closest) return;
  const card = target.closest(".item-card");
  scrollElementIntoViewSafe(card);
}

function render() {
  renderHeaderControls(el, {
    isPickerOpen: pickerOpen,
    onRenderPicker: renderPickerList,
    onClosePicker: closePickerSheet,
    isSubmittingLock,
    onSyncViewport: syncBottomSearchOffset,
  });
  renderEntriesView(el, {
    onRetry: loadData,
    onScheduleViewport: scheduleViewportSync,
  });
  renderSummaryView(el, {
    onScheduleViewport: scheduleViewportSync,
  });
}

function clearSuggestedPriceIfNeeded(target) {
  if (
    !target ||
    !target.matches ||
    !target.matches("input.price-input[data-suggested-price='1']")
  ) {
    return;
  }
  const code = target.getAttribute("data-code");
  if (!code) return;

  target.removeAttribute("data-suggested-price");
  target.value = "";

  const item = state.items.find((i) => i.code === code);
  const key = getDraftKey(code, state.activeMode);
  const cur = state.drafts[key] || {
    qty: "",
    unitIndex: item ? getDefaultUnitIndex(item, state.activeMode) : 0,
    unitPrice: "",
    note: "",
    costGroupCode: "",
    supplierKey: "",
    supplierCode: "",
    supplierName: "",
    isExpense: false,
  };

  state.drafts[key] = { ...cur, unitPrice: "" };
  syncCardLiveState(el, code);
  updateStatusCountersAndFooter(el, {
    isSubmittingLock,
    onSyncViewport: syncBottomSearchOffset,
  });
}

async function loadData(forceRefresh = false) {
  state.loading = true;
  state.errorMsg = "";
  state.statusText = forceRefresh
    ? "Đang làm mới dữ liệu..."
    : "Đang tải dữ liệu ngày...";
  render();

  try {
    const res = await fetchDailyOrderReceiveData(state.date, forceRefresh);
    if (!res.ok) {
      state.errorMsg = res.error;
      state.items = [];
      state.vendors = [];
      state.costGroups = [];
    } else {
      state.date = res.date;
      state.items = res.items;
      state.vendors = res.vendors;
      state.costGroups = res.costGroups;
      if (
        state.lastVendorKey &&
        !state.vendors.some((v) => v._key === state.lastVendorKey)
      ) {
        state.lastVendorKey = "";
      }
    }
  } catch (err) {
    state.errorMsg = err && err.message ? err.message : String(err);
  } finally {
    state.loading = false;
    render();
  }
}

async function handleSubmit() {
  if (state.activeMode === "SUMMARY" || state.submitting || isSubmittingLock)
    return;

  const activeStaffInput =
    state.activeMode === "RECEIVE" ? el.staffNameInput : el.orderStaffInput;
  const cleanStaff = String(
    (activeStaffInput && activeStaffInput.value) || state.staffName || "",
  ).trim();
  if (!cleanStaff) {
    if (activeStaffInput) {
      activeStaffInput.classList.add("input-error");
      activeStaffInput.focus();
    }
    showModal(
      "Thiếu thông tin",
      "Vui lòng nhập Tên người thực hiện trước khi gửi phiếu.",
    );
    return;
  }

  const pending = getPendingEntries();
  if (pending.length === 0) return;

  if (state.activeMode === "RECEIVE") {
    const missingExpenseNoteEntry = pending.find(
      (e) => e.isExpense && !String(e.note || "").trim(),
    );
    if (missingExpenseNoteEntry) {
      focusCardField(missingExpenseNoteEntry.code, "note");
      showModal(
        "Thiếu diễn giải chi phí",
        `Mục "${missingExpenseNoteEntry.originalName || missingExpenseNoteEntry.name}" (${missingExpenseNoteEntry.code}) đang chọn Chi phí. Vui lòng nhập theo mẫu: Tên dịch vụ (ĐVT).`,
      );
      return;
    }
  }

  if (state.activeMode === "RECEIVE" && state.vendors.length > 0) {
    const missingVendorEntry = pending.find(
      (e) => !e.supplierName && !e.supplierCode,
    );
    if (missingVendorEntry) {
      openPickerSheet("vendor", missingVendorEntry.code);
      showModal(
        "Thiếu nhà cung cấp",
        `Vui lòng chọn Nhà cung cấp cho món "${missingVendorEntry.name}" (${missingVendorEntry.code}).`,
      );
      return;
    }
  }

  isSubmittingLock = true;
  el.staffNameInput?.classList.remove("input-error");
  el.orderStaffInput?.classList.remove("input-error");
  setStaffNameValue(el, cleanStaff);
  try {
    localStorage.setItem(STAFF_STORAGE_KEY, cleanStaff);
  } catch (_e) {}

  state.submitting = true;
  updateStatusCountersAndFooter(el, {
    isSubmittingLock,
    onSyncViewport: syncBottomSearchOffset,
  });

  const { payload, distinctSuppliers } = buildOrderReceiveBatchPayload({
    date: state.date,
    mode: state.activeMode,
    staffName: cleanStaff,
    pendingEntries: pending,
  });

  try {
    const res = await submitOrderReceiveBatch(payload);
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
        pending.length > 8 ? `\n...và ${pending.length - 8} mặt hàng khác` : "";
      const vendorSummary =
        state.activeMode === "RECEIVE" && distinctSuppliers.length > 0
          ? `\nNhà cung cấp: ${distinctSuppliers.join(", ")}`
          : "";

      showModal(
        "Lưu phiếu thành công",
        `Đã ghi ${res.savedCount || pending.length} dòng ngày ${state.date}.${vendorSummary}`,
        `Người thực hiện: ${cleanStaff}\n${preview}${extra}`,
      );

      state.items.forEach((i) => {
        delete state.drafts[getDraftKey(i.code, state.activeMode)];
      });
      await loadData(true);
    } else {
      showModal(
        "Gửi phiếu thất bại",
        (res && res.message) || "Không thể lưu dữ liệu.",
      );
    }
  } catch (err) {
    showModal(
      "Lỗi kết nối máy chủ",
      err && err.message ? err.message : String(err),
    );
  } finally {
    isSubmittingLock = false;
    state.submitting = false;
    updateStatusCountersAndFooter(el, {
      isSubmittingLock,
      onSyncViewport: syncBottomSearchOffset,
    });
  }
}

try {
  const savedStaff = localStorage.getItem(STAFF_STORAGE_KEY);
  if (savedStaff) {
    setStaffNameValue(el, savedStaff);
  }
} catch (_e) {}

bindAppEvents(el, {
  render,
  loadData,
  handleSubmit,
  openPickerSheet,
  closePickerSheet,
  renderPickerList,
  updatePickerKeyboardHighlight,
  applyPickedValue,
  openDraftsPreviewModal,
  hideModal,
  isModalOpen,
  getPickerOpen: () => pickerOpen,
  getIsSubmittingLock: () => isSubmittingLock,
  scrollToTopSmooth,
  syncBottomSearchOffset,
  scheduleViewportSync,
  ensureFocusedCardVisible,
  focusCardField,
  clearSuggestedPriceIfNeeded,
});

render();
loadData(false);

export { state };
