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
  roundQty,
  getItemUnits,
  getDefaultUnitIndex,
  buildVendorShortTitle,
  buildDefaultVoucherCode,
  buildDefaultOrderVoucherCode,
  getActiveVoucherCode,
  getActiveOrderVoucherCode,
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
  voucherCodeInput: document.getElementById("voucherCodeInput"),
  regenVoucherBtn: document.getElementById("regenVoucherBtn"),
  headerVendorPickerBtn: document.getElementById("headerVendorPickerBtn"),
  headerVendorPickerLabel: document.getElementById("headerVendorPickerLabel"),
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
  receiveComposerCard: document.getElementById("receiveComposerCard"),
  composerVoucherPreview: document.getElementById("composerVoucherPreview"),
  toggleReceiveCardsBtn: document.getElementById("toggleReceiveCardsBtn"),
  addQuickItemRowBtn: document.getElementById("addQuickItemRowBtn"),
  composerItemPickerBtn: document.getElementById("composerItemPickerBtn"),
  composerItemPickerLabel: document.getElementById("composerItemPickerLabel"),
  composerQtyInput: document.getElementById("composerQtyInput"),
  composerUnitSelect: document.getElementById("composerUnitSelect"),
  composerPriceInput: document.getElementById("composerPriceInput"),
  composerTotalInput: document.getElementById("composerTotalInput"),
  composerCostPickerBtn: document.getElementById("composerCostPickerBtn"),
  composerCostPickerLabel: document.getElementById("composerCostPickerLabel"),
  composerNoteInput: document.getElementById("composerNoteInput"),
  composerExpenseCheck: document.getElementById("composerExpenseCheck"),
  commitComposerItemBtn: document.getElementById("commitComposerItemBtn"),
  voucherLinesSection: document.getElementById("voucherLinesSection"),
  voucherLineCount: document.getElementById("voucherLineCount"),
  voucherGrandTotal: document.getElementById("voucherGrandTotal"),
  voucherLinesContainer: document.getElementById("voucherLinesContainer"),
  orderComposerCard: document.getElementById("orderComposerCard"),
  orderVoucherPreview: document.getElementById("orderVoucherPreview"),
  toggleOrderCardsBtn: document.getElementById("toggleOrderCardsBtn"),
  orderComposerItemPickerBtn: document.getElementById(
    "orderComposerItemPickerBtn",
  ),
  orderComposerItemPickerLabel: document.getElementById(
    "orderComposerItemPickerLabel",
  ),
  orderComposerQtyInput: document.getElementById("orderComposerQtyInput"),
  orderComposerUnitSelect: document.getElementById("orderComposerUnitSelect"),
  orderComposerNoteInput: document.getElementById("orderComposerNoteInput"),
  commitOrderItemBtn: document.getElementById("commitOrderItemBtn"),
  orderLineCount: document.getElementById("orderLineCount"),
  orderLinesContainer: document.getElementById("orderLinesContainer"),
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

if (el.headerVendorPickerBtn && !el.headerVendorPickerBtn.title) {
  el.headerVendorPickerBtn.title = "Chọn NCC mặc định (Alt+V)";
}

if (typeof state.showReceiveCardsOnDesktop !== "boolean") {
  state.showReceiveCardsOnDesktop = false;
}
if (typeof state.showOrderCardsOnDesktop !== "boolean") {
  state.showOrderCardsOnDesktop = false;
}
if (!Number.isInteger(state.orderRenderLimit) || state.orderRenderLimit <= 0) {
  state.orderRenderLimit = 40;
}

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

  if (
    state.pickerKind === "composer_item" ||
    state.pickerKind === "order_item"
  ) {
    const isOrderPicker = state.pickerKind === "order_item";
    const filteredItems = kw
      ? state.items.filter((i) =>
          foldVietnamese(
            `${i.code} ${i.name} ${i.itemGroup || i.category || ""}`,
          ).includes(kw),
        )
      : state.items;
    const activeCode = String(
      (isOrderPicker
        ? state.orderComposer?.itemCode
        : state.composer?.itemCode) || "",
    ).trim();

    if (el.vendorPickerTitle) {
      el.vendorPickerTitle.textContent = isOrderPicker
        ? "Chọn mặt hàng thêm vào báo hàng"
        : "Chọn mặt hàng thêm vào phiếu";
    }
    if (el.vendorSheetSearchInput) {
      el.vendorSheetSearchInput.placeholder =
        "Tìm mã hoặc tên mặt hàng... (Enter để chọn)";
    }

    if (filteredItems.length === 0) {
      el.vendorPickerList.innerHTML = `<div class="vendor-empty-box">Không tìm thấy mặt hàng phù hợp.</div>`;
      state.pickerHighlightIndex = -1;
      return;
    }

    const rowsHtml = filteredItems
      .map((it) => {
        const isSelected = activeCode && activeCode === it.code;
        const subParts = [it.code];
        if (it.itemGroup || it.category)
          subParts.push(it.itemGroup || it.category);
        if (it.baseUnit) subParts.push(`ĐVT: ${it.baseUnit}`);
        return `
          <button
            type="button"
            class="vendor-option-card${isSelected ? " is-selected" : ""}"
            data-pick-value="${escapeHtml(it.code)}"
          >
            <div class="vendor-option-main">
              <div class="vendor-option-title">${escapeHtml(it.name)}</div>
              <div class="vendor-option-sub">${escapeHtml(subParts.join(" • "))}</div>
            </div>
            <div class="vendor-option-check">${isSelected ? "✓" : ""}</div>
          </button>
        `;
      })
      .join("");

    el.vendorPickerList.innerHTML = rowsHtml;
    const selIdx = Array.from(
      el.vendorPickerList.querySelectorAll("button[data-pick-value]"),
    ).findIndex((b) => b.classList.contains("is-selected"));
    updatePickerKeyboardHighlight(selIdx >= 0 ? selIdx : 0);
    return;
  }

  if (state.pickerKind === "composer_cost") {
    const code = state.pickerTargetItemCode;
    const item = code ? state.items.find((i) => i.code === code) : null;
    const currentCode = String(state.composer?.costGroupCode || "")
      .trim()
      .toUpperCase();

    if (el.vendorPickerTitle) {
      el.vendorPickerTitle.textContent = item
        ? `Nhóm chi phí: ${item.name}`
        : "Chọn nhóm chi phí";
    }
    if (el.vendorSheetSearchInput) {
      el.vendorSheetSearchInput.placeholder =
        "Lọc nhanh mã hoặc tên nhóm chi phí...";
    }

    const options = getCostGroupOptionsForItem(item);
    const filteredOptions = kw
      ? options.filter((o) =>
          foldVietnamese(`${o.code} ${o.name} ${o.deptLabel || ""}`).includes(
            kw,
          ),
        )
      : options;

    const clearRowHtml = !kw
      ? `<button
          type="button"
          class="vendor-option-card${!currentCode ? " is-selected" : ""}"
          data-pick-value=""
        >
          <div class="vendor-option-main">
            <div class="vendor-option-title">Mặc định theo mặt hàng / nhóm</div>
            <div class="vendor-option-sub">Tự áp dụng nhóm chi phí mặc định</div>
          </div>
          <div class="vendor-option-check">${!currentCode ? "✓" : ""}</div>
        </button>`
      : "";

    const rowsHtml = filteredOptions
      .map((opt) => {
        const isSelected = opt.code === currentCode;
        const subText = [opt.code, opt.deptLabel, opt.sourceTag]
          .filter(Boolean)
          .join(" • ");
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
  const isHeaderVendor = state.pickerKind === "header_vendor";
  const code = state.pickerTargetItemCode;
  const draft = code ? state.drafts[getDraftKey(code, "RECEIVE")] : null;
  const item = code ? state.items.find((i) => i.code === code) : null;
  const currentVendor = isHeaderVendor
    ? state.defaultVendorKey
      ? state.vendors.find((v) => v._key === state.defaultVendorKey) || null
      : null
    : code
      ? getCardSelectedVendor(item, draft)
      : null;

  if (el.vendorPickerTitle) {
    el.vendorPickerTitle.textContent = isHeaderVendor
      ? "Chọn nhà cung cấp mặc định cho phiếu"
      : item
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
          <div class="vendor-option-title">${
            isHeaderVendor
              ? "Tất cả / Chọn từng dòng"
              : "Chưa chọn nhà cung cấp"
          }</div>
          <div class="vendor-option-sub">${
            isHeaderVendor
              ? "Không ép NCC mặc định toàn phiếu"
              : "Bỏ chọn NCC cho dòng này"
          }</div>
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

function openDefaultVendorPickerShortcut({ toggleIfOpen = false } = {}) {
  if (state.activeMode !== "RECEIVE" || isModalOpen()) return false;
  if (!Array.isArray(state.vendors) || state.vendors.length === 0) return false;

  if (toggleIfOpen && pickerOpen && state.pickerKind === "header_vendor") {
    closePickerSheet(true);
    return true;
  }

  openPickerSheet("header_vendor", "", el.headerVendorPickerBtn);
  return true;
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

  if (kind === "order_item") {
    const pickedCode = String(rawValue ?? "").trim();
    const foundItem = pickedCode
      ? state.items.find((i) => i.code === pickedCode) || null
      : null;
    state.orderComposer.itemCode = foundItem ? foundItem.code : "";
    state.orderComposer.unitIndex = foundItem
      ? getDefaultUnitIndex(foundItem, "ORDER")
      : 0;
    closePickerSheet(false);
    renderEntriesView(el, {
      onRetry: loadData,
      onScheduleViewport: scheduleViewportSync,
    });
    el.orderComposerQtyInput?.focus();
    el.orderComposerQtyInput?.select?.();
    return;
  }

  if (kind === "composer_item") {
    const pickedCode = String(rawValue ?? "").trim();
    const foundItem = pickedCode
      ? state.items.find((i) => i.code === pickedCode) || null
      : null;
    state.composer.itemCode = foundItem ? foundItem.code : "";
    state.composer.unitIndex = foundItem
      ? getDefaultUnitIndex(foundItem, "RECEIVE")
      : 0;
    state.composer.costGroupCode = "";
    state.composer.unitPrice =
      foundItem && roundQty(foundItem.lastUnitPrice) > 0
        ? String(roundQty(foundItem.lastUnitPrice))
        : "";
    state.composer.isTotalManual = false;
    state.composer.manualTotal = "";
    closePickerSheet(false);
    renderEntriesView(el, {
      onRetry: loadData,
      onScheduleViewport: scheduleViewportSync,
    });
    el.composerQtyInput?.focus();
    el.composerQtyInput?.select?.();
    return;
  }

  if (kind === "composer_cost") {
    const chosenCost = String(rawValue || "")
      .trim()
      .toUpperCase();
    state.composer.costGroupCode = chosenCost;
    if (chosenCost) {
      state.lastCostGroupCode = chosenCost;
    }
    closePickerSheet(false);
    renderEntriesView(el, {
      onRetry: loadData,
      onScheduleViewport: scheduleViewportSync,
    });
    el.composerNoteInput?.focus();
    return;
  }

  if (kind === "header_vendor") {
    const found = rawValue
      ? state.vendors.find((v) => v._key === rawValue) || null
      : null;
    state.defaultVendorKey = found ? found._key : "";
    if (found) {
      state.lastVendorKey = found._key;
    }
    closePickerSheet(true);
    render();
    return;
  }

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

function regenVoucherCode() {
  const nextSeq = Math.max(1, parseInt(state.nextSequence, 10) || 1);
  if (state.activeMode === "ORDER") {
    const generatedOrder = buildDefaultOrderVoucherCode(state.date, nextSeq);
    state.orderVoucherCode = generatedOrder;
    state.suggestedOrderVoucherCode = generatedOrder;
    state.voucherDate = state.date;
  } else {
    const generated = buildDefaultVoucherCode(state.date, nextSeq);
    state.voucherCode = generated;
    state.suggestedVoucherCode = generated;
    state.voucherDate = state.date;
    if (el.voucherCodeInput) {
      el.voucherCodeInput.value = generated;
    }
  }
  renderEntriesView(el, {
    onRetry: loadData,
    onScheduleViewport: scheduleViewportSync,
  });
}

function toggleReceiveCards() {
  state.showReceiveCardsOnDesktop = !Boolean(state.showReceiveCardsOnDesktop);
  updateStatusCountersAndFooter(el, {
    isSubmittingLock,
    onSyncViewport: syncBottomSearchOffset,
  });
  renderEntriesView(el, {
    onRetry: loadData,
    onScheduleViewport: scheduleViewportSync,
  });
}

function toggleOrderCards() {
  const nextShow = !Boolean(state.showOrderCardsOnDesktop);
  state.showOrderCardsOnDesktop = nextShow;
  if (nextShow) {
    state.orderRenderLimit = 40;
  }
  updateStatusCountersAndFooter(el, {
    isSubmittingLock,
    onSyncViewport: syncBottomSearchOffset,
  });
  renderEntriesView(el, {
    onRetry: loadData,
    onScheduleViewport: scheduleViewportSync,
  });
}

function commitOrderItem({ reopenItemPicker = false } = {}) {
  const comp = state.orderComposer || {};
  const code = String(comp.itemCode || "").trim();
  if (!code) {
    openPickerSheet("order_item", "", el.orderComposerItemPickerBtn);
    return false;
  }
  const item = state.items.find((i) => i.code === code);
  if (!item) return false;

  const q = parseFloat(comp.qty);
  const hasQty = Number.isFinite(q) && q > 0;
  const cleanNote = String(comp.note || "").trim();

  if (!hasQty && !cleanNote) {
    showModal(
      "Thiếu số lượng báo",
      "Vui lòng nhập Số lượng (hoặc Ghi chú) trước khi thêm vào phiếu báo hàng.",
    );
    el.orderComposerQtyInput?.focus();
    return false;
  }

  const draftKey = getDraftKey(code, "ORDER");
  const cur = state.drafts[draftKey] || {};

  state.drafts[draftKey] = {
    ...cur,
    qty: hasQty ? String(roundQty(q)) : (cur.qty ?? ""),
    unitIndex: Number.isInteger(comp.unitIndex)
      ? comp.unitIndex
      : getDefaultUnitIndex(item, "ORDER"),
    note: cleanNote || cur.note || "",
  };

  state.orderComposer = {
    itemCode: "",
    qty: "",
    unitIndex: 0,
    note: "",
  };

  render();
  updateStatusCountersAndFooter(el, {
    isSubmittingLock,
    onSyncViewport: syncBottomSearchOffset,
  });

  if (reopenItemPicker) {
    openPickerSheet("order_item", "", el.orderComposerItemPickerBtn);
  } else {
    el.orderComposerItemPickerBtn?.focus();
  }
  return true;
}

function commitComposerItem({ reopenItemPicker = false } = {}) {
  const comp = state.composer || {};
  const code = String(comp.itemCode || "").trim();
  if (!code) {
    openPickerSheet("composer_item", "", el.composerItemPickerBtn);
    return false;
  }
  const item = state.items.find((i) => i.code === code);
  if (!item) return false;

  const q = parseFloat(comp.qty);
  const hasQty = Number.isFinite(q) && q > 0;
  const mt = parseFloat(comp.manualTotal);
  const hasManualTotal =
    Boolean(comp.isTotalManual) &&
    String(comp.manualTotal ?? "").trim() !== "" &&
    Number.isFinite(mt) &&
    mt >= 0;

  if (!hasQty && !hasManualTotal && !String(comp.note || "").trim()) {
    showModal(
      "Thiếu số lượng",
      "Vui lòng nhập Số lượng (hoặc Thành tiền / Ghi chú) trước khi thêm vào phiếu.",
    );
    el.composerQtyInput?.focus();
    return false;
  }

  const draftKey = getDraftKey(code, "RECEIVE");
  const cur = state.drafts[draftKey] || {};
  const headerVendor = state.defaultVendorKey
    ? state.vendors.find((v) => v._key === state.defaultVendorKey) || null
    : null;

  state.drafts[draftKey] = {
    ...cur,
    qty: hasQty ? String(roundQty(q)) : (cur.qty ?? ""),
    unitIndex: Number.isInteger(comp.unitIndex)
      ? comp.unitIndex
      : getDefaultUnitIndex(item, "RECEIVE"),
    unitPrice:
      String(comp.unitPrice ?? "").trim() !== ""
        ? String(comp.unitPrice ?? "").trim()
        : cur.unitPrice,
    manualTotal: hasManualTotal
      ? String(roundQty(mt))
      : (cur.manualTotal ?? ""),
    isTotalManual: hasManualTotal,
    costGroupCode: comp.costGroupCode || cur.costGroupCode || "",
    note: String(comp.note || "").trim() || cur.note || "",
    isExpense: Boolean(comp.isExpense),
    supplierKey: cur.supplierKey || (headerVendor ? headerVendor._key : ""),
    supplierCode: cur.supplierCode || (headerVendor ? headerVendor.code : ""),
    supplierName: cur.supplierName || (headerVendor ? headerVendor.name : ""),
    autoAdjust: Boolean(cur.autoAdjust),
  };

  state.composer = {
    itemCode: "",
    qty: "",
    unitIndex: 0,
    unitPrice: "",
    manualTotal: "",
    isTotalManual: false,
    costGroupCode: "",
    note: "",
    isExpense: false,
  };

  render();
  updateStatusCountersAndFooter(el, {
    isSubmittingLock,
    onSyncViewport: syncBottomSearchOffset,
  });

  if (reopenItemPicker) {
    openPickerSheet("composer_item", "", el.composerItemPickerBtn);
  } else {
    el.composerItemPickerBtn?.focus();
  }
  return true;
}

function addQuickExpenseRow() {
  const targetItem =
    state.items.find((i) => i.code === state.composer?.itemCode) ||
    state.items[0];
  if (!targetItem) return;

  const draftKey = getDraftKey(targetItem.code, "RECEIVE");
  const cur = state.drafts[draftKey] || {};
  const headerVendor = state.defaultVendorKey
    ? state.vendors.find((v) => v._key === state.defaultVendorKey) || null
    : null;

  state.drafts[draftKey] = {
    ...cur,
    qty: cur.qty || "1",
    unitIndex: Number.isInteger(cur.unitIndex)
      ? cur.unitIndex
      : getDefaultUnitIndex(targetItem, "RECEIVE"),
    isExpense: true,
    note: cur.note || `${targetItem.name} (${targetItem.baseUnit || "Lần"})`,
    supplierKey: cur.supplierKey || (headerVendor ? headerVendor._key : ""),
    supplierCode: cur.supplierCode || (headerVendor ? headerVendor.code : ""),
    supplierName: cur.supplierName || (headerVendor ? headerVendor.name : ""),
    autoAdjust: Boolean(cur.autoAdjust),
  };

  state.showReceiveCardsOnDesktop = true;
  render();
  updateStatusCountersAndFooter(el, {
    isSubmittingLock,
    onSyncViewport: syncBottomSearchOffset,
  });
  focusCardField(targetItem.code, "total");
}

function openDraftsPreviewModal() {
  const pending = getPendingEntries();
  const modeLabel = state.activeMode === "RECEIVE" ? "Nhận Hàng" : "Báo Hàng";
  const preview = buildDraftPreviewModalData({
    entries: pending,
    date: state.date,
    modeLabel,
  });
  const detailPrefix =
    state.activeMode === "RECEIVE"
      ? `Mã phiếu: ${getActiveVoucherCode()}\n`
      : state.activeMode === "ORDER"
        ? `Mã phiếu báo: ${getActiveOrderVoucherCode()}\n`
        : "";
  showModal(
    preview.title,
    preview.body,
    `${detailPrefix}${preview.detail || ""}`,
  );
}

function syncBottomSearchOffset() {
  if (!el.bottomSearchBar) return;
  const isSummary = state.activeMode === "SUMMARY";
  const isDesktop = window.innerWidth >= 900;
  const hideBottomSearch =
    isSummary || (isDesktop && state.activeMode === "RECEIVE");

  el.bottomSearchBar.classList.toggle("hidden", hideBottomSearch);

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
  const searchBarHeight = hideBottomSearch
    ? 0
    : Math.round(el.bottomSearchBar.getBoundingClientRect().height);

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
      const prevDate = state.voucherDate;
      state.date = res.date;
      state.nextSequence = res.nextSequence || 1;
      state.suggestedVoucherCode =
        res.suggestedVoucherCode ||
        buildDefaultVoucherCode(state.date, state.nextSequence);
      if (!state.voucherCode || prevDate !== state.date) {
        state.voucherCode = state.suggestedVoucherCode;
      }
      state.suggestedOrderVoucherCode =
        res.suggestedOrderVoucherCode ||
        buildDefaultOrderVoucherCode(state.date, state.nextSequence);
      if (!state.orderVoucherCode || prevDate !== state.date) {
        state.orderVoucherCode = state.suggestedOrderVoucherCode;
      }
      state.voucherDate = state.date;
      state.items = res.items;
      state.vendors = res.vendors;
      state.costGroups = res.costGroups;
      if (
        state.lastVendorKey &&
        !state.vendors.some((v) => v._key === state.lastVendorKey)
      ) {
        state.lastVendorKey = "";
      }
      if (
        state.defaultVendorKey &&
        !state.vendors.some((v) => v._key === state.defaultVendorKey)
      ) {
        state.defaultVendorKey = "";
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
    const cleanVoucher = String(
      (el.voucherCodeInput && el.voucherCodeInput.value) ||
        getActiveVoucherCode(),
    )
      .trim()
      .toUpperCase();
    state.voucherCode = cleanVoucher;
    state.voucherDate = state.date;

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

    if (state.vendors.length > 0) {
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

  const activeVoucher =
    state.activeMode === "RECEIVE"
      ? getActiveVoucherCode()
      : state.activeMode === "ORDER"
        ? getActiveOrderVoucherCode()
        : "";
  const builtBatch = buildOrderReceiveBatchPayload({
    date: state.date,
    voucherCode: activeVoucher,
    mode: state.activeMode,
    staffName: cleanStaff,
    pendingEntries: pending,
  });
  const payload = builtBatch.payload;
  const distinctSuppliers = builtBatch.distinctSuppliers;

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
      const savedVoucher = res.maPhieu || res.voucherCode || activeVoucher;
      const voucherSummary = savedVoucher ? `\nMã phiếu: ${savedVoucher}` : "";

      showModal(
        "Lưu phiếu thành công",
        `Đã ghi ${res.savedCount || pending.length} dòng ngày ${state.date}.${voucherSummary}${vendorSummary}`,
        `Người thực hiện: ${cleanStaff}\n${preview}${extra}`,
      );

      state.items.forEach((i) => {
        delete state.drafts[getDraftKey(i.code, state.activeMode)];
      });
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
  onRegenVoucherCode: regenVoucherCode,
  onToggleReceiveCards: toggleReceiveCards,
  onToggleOrderCards: toggleOrderCards,
  onCommitComposerItem: commitComposerItem,
  onCommitOrderItem: commitOrderItem,
  onAddQuickExpenseRow: addQuickExpenseRow,
  onQuickPickDefaultVendor: openDefaultVendorPickerShortcut,
});

render();
loadData(false);

export { state };
