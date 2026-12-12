import {
  state,
  parseValidQty,
  getItemCategoryName,
  getAvailableItemGroups,
  getScopeItems,
  getBaseSummaryItems,
  isItemDone,
  isSummaryItemShort,
  isSummaryItemFulfilled,
  getDraftKey,
  getPendingEntries,
} from "./state.js";

export function syncStaffInputs(el) {
  const hasVal = Boolean(String(state.staffName || "").trim());
  if (
    el.staffNameInput &&
    document.activeElement !== el.staffNameInput &&
    el.staffNameInput.value !== state.staffName
  ) {
    el.staffNameInput.value = state.staffName;
  }
  if (
    el.orderStaffInput &&
    document.activeElement !== el.orderStaffInput &&
    el.orderStaffInput.value !== state.staffName
  ) {
    el.orderStaffInput.value = state.staffName;
  }
  if (el.clearOrderStaffBtn) {
    el.clearOrderStaffBtn.classList.toggle("hidden", !hasVal);
  }
  if (el.clearReceiveStaffBtn) {
    el.clearReceiveStaffBtn.classList.toggle("hidden", !hasVal);
  }
}

export function setStaffNameValue(el, val) {
  state.staffName = val;
  if (el.staffNameInput && el.staffNameInput.value !== val) {
    el.staffNameInput.value = val;
  }
  if (el.orderStaffInput && el.orderStaffInput.value !== val) {
    el.orderStaffInput.value = val;
  }
  if (String(val || "").trim()) {
    el.staffNameInput?.classList.remove("input-error");
    el.orderStaffInput?.classList.remove("input-error");
  }
  syncStaffInputs(el);
}

export function syncItemGroupFilterButton(el) {
  if (!el.itemGroupPickerBtn || !el.itemGroupPickerLabel) return;
  const groups = getAvailableItemGroups();
  const current = String(state.itemGroupFilter ?? "ALL").trim();

  if (!current || current.toUpperCase() === "ALL") {
    state.itemGroupFilter = "ALL";
    el.itemGroupPickerLabel.textContent = "Tất cả nhóm hàng";
    el.itemGroupPickerBtn.classList.remove("is-filtered");
    return;
  }

  const matchedGroup =
    groups.find(
      (g) => String(g).trim().toLowerCase() === current.toLowerCase(),
    ) || current;

  state.itemGroupFilter = matchedGroup;
  el.itemGroupPickerLabel.textContent = matchedGroup;
  el.itemGroupPickerBtn.classList.add("is-filtered");
}

export function syncBottomSearchBarMode(el, isSummary) {
  const bottomSearchBar =
    el.bottomSearchBar ||
    el.searchInput?.closest(".bottom-search-bar") ||
    document.querySelector(".bottom-search-bar");

  if (bottomSearchBar) {
    bottomSearchBar.classList.remove("hidden");
    bottomSearchBar.classList.toggle("is-summary-mode", Boolean(isSummary));
  }
  if (el.searchInput) {
    el.searchInput.classList.remove("hidden");
    el.searchInput.disabled = false;
    if (el.searchInput.value !== state.searchQuery) {
      el.searchInput.value = state.searchQuery;
    }
  }
  document.body?.classList.toggle("is-summary-mode", Boolean(isSummary));
}

export function updateStatusCountersAndFooter(
  el,
  { isSubmittingLock = false, onSyncViewport = null } = {},
) {
  const isOrder = state.activeMode === "ORDER";
  const isReceive = state.activeMode === "RECEIVE";
  const isSummary = state.activeMode === "SUMMARY";

  if (el.statusPills) {
    el.statusPills.classList.toggle("hidden", isReceive);
  }

  if (isSummary) {
    const summaryBase = getBaseSummaryItems();
    const totalActive = summaryBase.length;
    const totalShort = summaryBase.filter(isSummaryItemShort).length;
    const totalFulfilled = summaryBase.filter(isSummaryItemFulfilled).length;

    el.statusPills?.querySelectorAll("button[data-status]").forEach((btn) => {
      const st = btn.getAttribute("data-status");
      btn.classList.toggle("is-active", st === state.statusFilter);
      if (st === "ALL") btn.textContent = `Phát sinh (${totalActive})`;
      if (st === "PENDING") btn.textContent = `Thiếu / Chờ (${totalShort})`;
      if (st === "DONE") btn.textContent = `Đã đủ (${totalFulfilled})`;
    });
  } else {
    const scopeItems = getScopeItems();
    const totalAll = scopeItems.length;
    const totalDone = scopeItems.filter((i) =>
      isItemDone(i, state.activeMode),
    ).length;
    const totalPending = totalAll - totalDone;
    const totalDrafting = scopeItems.filter((i) => {
      const draft = state.drafts[getDraftKey(i.code, state.activeMode)];
      return draft && parseValidQty(draft.qty) !== null;
    }).length;

    el.statusPills?.querySelectorAll("button[data-status]").forEach((btn) => {
      const st = btn.getAttribute("data-status");
      btn.classList.toggle("is-active", st === state.statusFilter);
      if (isOrder) {
        if (st === "ALL") btn.textContent = `Tất cả (${totalAll})`;
        if (st === "PENDING") btn.textContent = `Đang nhập (${totalDrafting})`;
        if (st === "DONE") btn.textContent = `Đã báo (${totalDone})`;
      } else {
        if (st === "ALL") btn.textContent = `Tất cả (${totalAll})`;
        if (st === "PENDING") btn.textContent = `Chưa ghi (${totalPending})`;
        if (st === "DONE") btn.textContent = `Đã ghi (${totalDone})`;
      }
    });
  }

  if (el.quickFilterRow) {
    el.quickFilterRow.classList.toggle("hidden", !isReceive);
    el.quickFilterRow.querySelectorAll("button[data-quick]").forEach((btn) => {
      const q = btn.getAttribute("data-quick");
      btn.classList.toggle("is-active", q === state.quickFilter);
    });
  }

  const pending = getPendingEntries();
  if (el.draftCountText) {
    el.draftCountText.textContent = String(pending.length);
  }
  el.clearDraftsBtn?.classList.toggle(
    "hidden",
    pending.length === 0 || state.submitting,
  );
  if (el.submitBtn) {
    el.submitBtn.disabled =
      pending.length === 0 || state.submitting || isSubmittingLock;
    el.submitBtn.textContent = state.submitting
      ? "Đang lưu..."
      : isReceive
        ? "Gửi Phiếu Nhận Hàng"
        : "Gửi Phiếu Báo Hàng";
  }
  el.appFooter?.classList.toggle("hidden", isSummary);
  syncBottomSearchBarMode(el, isSummary);

  if (typeof onSyncViewport === "function") {
    onSyncViewport();
  }
}

export function renderHeaderControls(
  el,
  {
    isPickerOpen = false,
    onRenderPicker = null,
    onClosePicker = null,
    isSubmittingLock = false,
    onSyncViewport = null,
  } = {},
) {
  if (el.dateSelect && el.dateSelect.value !== state.date) {
    el.dateSelect.value = state.date;
  }

  el.clearSearchBtn?.classList.toggle("hidden", !state.searchQuery);
  syncStaffInputs(el);
  syncItemGroupFilterButton(el);

  const isOrder = state.activeMode === "ORDER";
  const isReceive = state.activeMode === "RECEIVE";
  const isSummary = state.activeMode === "SUMMARY";

  el.tabOrder?.classList.toggle("is-active", isOrder);
  el.tabOrder?.setAttribute("aria-selected", String(isOrder));
  el.tabReceive?.classList.toggle("is-active", isReceive);
  el.tabReceive?.setAttribute("aria-selected", String(isReceive));
  el.tabSummary?.classList.toggle("is-active", isSummary);
  el.tabSummary?.setAttribute("aria-selected", String(isSummary));

  el.receiveSetupBar?.classList.toggle("hidden", !isReceive);
  el.orderStaffBar?.classList.toggle("hidden", !isOrder);

  if (isSummary && typeof onClosePicker === "function") {
    onClosePicker(false);
  }

  el.viewEntries?.classList.toggle("hidden", isSummary);
  el.viewSummary?.classList.toggle("hidden", !isSummary);

  if (isPickerOpen && typeof onRenderPicker === "function") {
    onRenderPicker();
  }

  updateStatusCountersAndFooter(el, { isSubmittingLock, onSyncViewport });
}

export function getItemCategoryLabel(item) {
  return getItemCategoryName(item);
}
