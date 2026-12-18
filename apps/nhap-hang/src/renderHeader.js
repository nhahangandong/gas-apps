import { escapeHtml } from "@gas-apps/shared-core/format";
import {
  state,
  getDraftKey,
  getAvailableItemGroups,
  getPendingEntries,
  hasDraftActivity,
} from "./state.js";

const STAFF_STORAGE_KEY = "nh_staff_name";

export function loadSavedStaffName() {
  try {
    return localStorage.getItem(STAFF_STORAGE_KEY) || "";
  } catch (_) {
    return "";
  }
}

export function saveStaffName(val) {
  try {
    const clean = String(val || "").trim();
    if (clean) {
      localStorage.setItem(STAFF_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(STAFF_STORAGE_KEY);
    }
  } catch (_) {
    // ignore storage errors
  }
}

export function setStaffNameValue(el, val) {
  const clean = String(val ?? "");
  state.staffName = clean;
  if (el.staffNameInput && el.staffNameInput.value !== clean) {
    el.staffNameInput.value = clean;
  }
  if (el.orderStaffInput && el.orderStaffInput.value !== clean) {
    el.orderStaffInput.value = clean;
  }
  if (clean.trim()) {
    el.staffNameInput?.classList.remove("input-error");
    el.orderStaffInput?.classList.remove("input-error");
  }
  el.clearOrderStaffBtn?.classList.toggle("hidden", !clean);
  el.clearReceiveStaffBtn?.classList.toggle("hidden", !clean);
  saveStaffName(clean);
}

export function getStatusCounts() {
  const isReceive = state.activeMode === "RECEIVE";
  let allCount = 0;
  let pendingCount = 0;
  let doneCount = 0;

  for (const item of state.items) {
    if (
      state.itemGroupFilter &&
      state.itemGroupFilter !== "ALL" &&
      String(item.itemGroup || item.category || "").toLowerCase() !==
        String(state.itemGroupFilter).toLowerCase()
    ) {
      continue;
    }

    const draft = state.drafts[getDraftKey(item.code, state.activeMode)];
    const hasDraft = hasDraftActivity(draft);
    const isDone = isReceive
      ? Number(item.receivedBaseQty || item.receivedOnDateQty || 0) > 0
      : Number(item.orderedBaseQty || 0) > 0;

    allCount += 1;
    if (hasDraft) {
      pendingCount += 1;
    } else if (isDone) {
      doneCount += 1;
    }
  }

  return { allCount, pendingCount, doneCount };
}

export function updateStatusCountersAndFooter(
  el,
  { isSubmittingLock = false, onSyncViewport = null } = {},
) {
  const isSummary = state.activeMode === "SUMMARY";
  const isReceive = state.activeMode === "RECEIVE";
  const isDesktop = window.innerWidth >= 900;
  // Khi ở tab Nhận Hàng trên desktop: cards đang hiện nếu showReceiveCardsOnDesktop bật
  // hoặc nếu người dùng đang tìm kiếm / lọc nhóm hàng
  const hasActiveListFilter =
    Boolean(String(state.searchKeyword || "").trim()) ||
    Boolean(state.itemGroupFilter && state.itemGroupFilter !== "ALL");
  const showReceiveCards =
    !isDesktop ||
    Boolean(state.showReceiveCardsOnDesktop) ||
    hasActiveListFilter;

  document.body.classList.toggle("is-summary-mode", isSummary);
  el.bottomSearchBar?.classList.toggle("is-summary-mode", isSummary);

  const counts = getStatusCounts();
  if (el.statusPills) {
    const pills = el.statusPills.querySelectorAll("button[data-status]");
    pills.forEach((btn) => {
      const st = btn.getAttribute("data-status");
      const active = st === state.statusFilter;
      btn.classList.toggle("is-active", active);
      if (st === "ALL") btn.textContent = `Tất cả (${counts.allCount})`;
      if (st === "PENDING")
        btn.textContent = `Đang nhập (${counts.pendingCount})`;
      if (st === "DONE") {
        btn.textContent = isReceive
          ? `Đã nhận (${counts.doneCount})`
          : `Đã báo (${counts.doneCount})`;
      }
    });
    const hideStatusPills = isSummary || (isReceive && isDesktop);
    el.statusPills.classList.toggle("hidden", hideStatusPills);
  }

  if (el.quickFilterRow) {
    const showQuickChips = !isSummary && isReceive && showReceiveCards;
    el.quickFilterRow.classList.toggle("hidden", !showQuickChips);
    if (showQuickChips) {
      const chips = el.quickFilterRow.querySelectorAll("button[data-quick]");
      chips.forEach((chip) => {
        chip.classList.toggle(
          "is-active",
          chip.getAttribute("data-quick") === state.quickFilter,
        );
      });
    }
  }

  if (el.itemGroupPickerLabel) {
    const availableGroups = getAvailableItemGroups();
    if (
      state.itemGroupFilter &&
      state.itemGroupFilter !== "ALL" &&
      !availableGroups.some(
        (g) => g.toLowerCase() === String(state.itemGroupFilter).toLowerCase(),
      )
    ) {
      state.itemGroupFilter = "ALL";
    }
    const isFiltered =
      Boolean(state.itemGroupFilter) && state.itemGroupFilter !== "ALL";
    el.itemGroupPickerLabel.textContent = isFiltered
      ? state.itemGroupFilter
      : "Tất cả nhóm hàng";
    el.itemGroupPickerBtn?.classList.toggle("is-filtered", isFiltered);
  }

  if (el.appFooter) {
    el.appFooter.classList.toggle("hidden", isSummary);
  }

  if (isSummary) {
    onSyncViewport?.();
    return;
  }

  const pending = getPendingEntries();
  if (el.draftCountText) {
    el.draftCountText.textContent = String(pending.length);
  }
  if (el.clearDraftsBtn) {
    el.clearDraftsBtn.classList.toggle("hidden", pending.length === 0);
  }
  if (el.submitBtn) {
    el.submitBtn.disabled =
      pending.length === 0 || state.submitting || isSubmittingLock;
    if (state.submitting || isSubmittingLock) {
      el.submitBtn.textContent = "Đang gửi...";
    } else {
      el.submitBtn.textContent = isReceive
        ? "Gửi Phiếu Nhận Hàng"
        : "Gửi Phiếu Báo Hàng";
    }
  }

  onSyncViewport?.();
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

  const isOrder = state.activeMode === "ORDER";
  const isReceive = state.activeMode === "RECEIVE";
  const isSummary = state.activeMode === "SUMMARY";

  el.tabOrder?.classList.toggle("is-active", isOrder);
  el.tabOrder?.setAttribute("aria-selected", isOrder ? "true" : "false");

  el.tabReceive?.classList.toggle("is-active", isReceive);
  el.tabReceive?.setAttribute("aria-selected", isReceive ? "true" : "false");

  el.tabSummary?.classList.toggle("is-active", isSummary);
  el.tabSummary?.setAttribute("aria-selected", isSummary ? "true" : "false");

  if (
    isPickerOpen &&
    (state.pickerKind === "vendor" || state.pickerKind === "cost") &&
    !isReceive
  ) {
    onClosePicker?.(false);
  } else if (isPickerOpen) {
    onRenderPicker?.();
  }

  el.viewEntries?.classList.toggle("hidden", isSummary);
  el.viewSummary?.classList.toggle("hidden", !isSummary);

  updateStatusCountersAndFooter(el, { isSubmittingLock, onSyncViewport });
}

export function renderVoucherHeaderDebugInfo() {
  return escapeHtml(state.voucherCode || "");
}
