import {
  state,
  getTodayISO,
  addDaysISO,
  roundQty,
  getDraftKey,
  getItemUnits,
  getDefaultUnitIndex,
  getSuggestedReceiveUnitQty,
  shouldHideFillRemaining,
  hasDraftActivity,
} from "./state.js";
import {
  setStaffNameValue,
  updateStatusCountersAndFooter,
} from "./renderHeader.js";
import {
  renderEntriesView,
  renderVoucherComposerAndLines,
  renderOrderComposerAndLines,
  syncCardLiveState,
} from "./renderEntries.js";
import { renderSummaryView } from "./renderSummary.js";

export function bindAppEvents(
  el,
  {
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
    getPickerOpen,
    getIsSubmittingLock,
    scrollToTopSmooth,
    syncBottomSearchOffset,
    scheduleViewportSync,
    ensureFocusedCardVisible,
    focusCardField,
    clearSuggestedPriceIfNeeded,
    onRegenVoucherCode,
    onToggleReceiveCards,
    onToggleOrderCards,
    onCommitComposerItem,
    onCommitOrderItem,
    onAddQuickExpenseRow,
    onQuickPickDefaultVendor,
  },
) {
  function focusNextEntryInput(currentInput) {
    if (!el.listContainer || !currentInput) return;
    const inputs = Array.from(
      el.listContainer.querySelectorAll(
        'input[data-action="qty"], input[data-action="price"], input[data-action="total"]',
      ),
    );
    const idx = inputs.indexOf(currentInput);
    if (idx >= 0 && idx + 1 < inputs.length) {
      inputs[idx + 1].focus();
      ensureFocusedCardVisible?.(inputs[idx + 1]);
    }
  }

  function focusNextComposerField(currentField) {
    const order = [
      el.composerQtyInput,
      el.composerUnitSelect,
      el.composerPriceInput,
      el.composerTotalInput,
      el.composerNoteInput,
    ].filter(Boolean);
    const idx = order.indexOf(currentField);
    if (idx >= 0 && idx + 1 < order.length) {
      const next = order[idx + 1];
      if (!next.disabled) {
        next.focus();
        next.select?.();
        return true;
      }
    }
    return false;
  }

  function focusNextOrderComposerField(currentField) {
    const order = [
      el.orderComposerQtyInput,
      el.orderComposerUnitSelect,
      el.orderComposerNoteInput,
    ].filter(Boolean);
    const idx = order.indexOf(currentField);
    if (idx >= 0 && idx + 1 < order.length) {
      const next = order[idx + 1];
      if (!next.disabled) {
        next.focus();
        next.select?.();
        return true;
      }
    }
    return false;
  }

  function refreshEntriesAndCounters() {
    updateStatusCountersAndFooter(el, {
      isSubmittingLock: getIsSubmittingLock?.() || false,
      onSyncViewport: syncBottomSearchOffset,
    });
    renderEntriesView(el, {
      onRetry: loadData,
      onScheduleViewport: scheduleViewportSync,
    });
  }

  window.addEventListener("resize", scheduleViewportSync);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", scheduleViewportSync);
    window.visualViewport.addEventListener("scroll", scheduleViewportSync);
  }
  if (typeof ResizeObserver !== "undefined" && el.appFooter) {
    const footerObserver = new ResizeObserver(() => scheduleViewportSync());
    footerObserver.observe(el.appFooter);
  }

  document.addEventListener("keydown", (e) => {
    const pickerOpen = Boolean(getPickerOpen?.());
    if (e.key === "Escape") {
      if (pickerOpen) {
        e.preventDefault();
        closePickerSheet(true);
        return;
      }
      if (isModalOpen?.()) {
        e.preventDefault();
        hideModal();
        return;
      }
    }

    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      if (!pickerOpen && !isModalOpen?.() && !el.submitBtn?.disabled) {
        e.preventDefault();
        handleSubmit();
      }
      return;
    }

    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = String(e.key || "").toLowerCase();
      if (
        (k === "a" || e.key === "Enter") &&
        state.activeMode === "RECEIVE" &&
        !pickerOpen &&
        !isModalOpen?.()
      ) {
        e.preventDefault();
        onCommitComposerItem?.({ reopenItemPicker: false });
        return;
      }
      if (
        (k === "a" || e.key === "Enter") &&
        state.activeMode === "ORDER" &&
        !pickerOpen &&
        !isModalOpen?.()
      ) {
        e.preventDefault();
        onCommitOrderItem?.({ reopenItemPicker: false });
        return;
      }
      if (k === "n" && state.activeMode === "RECEIVE" && !isModalOpen?.()) {
        e.preventDefault();
        openPickerSheet("composer_item", "", el.composerItemPickerBtn);
        return;
      }
      if (k === "n" && state.activeMode === "ORDER" && !isModalOpen?.()) {
        e.preventDefault();
        openPickerSheet("order_item", "", el.orderComposerItemPickerBtn);
        return;
      }
      if (
        k === "v" &&
        window.innerWidth >= 900 &&
        state.activeMode === "RECEIVE" &&
        !isModalOpen?.()
      ) {
        e.preventDefault();
        if (typeof onQuickPickDefaultVendor === "function") {
          onQuickPickDefaultVendor({ toggleIfOpen: true });
        } else if (pickerOpen && state.pickerKind === "header_vendor") {
          closePickerSheet(true);
        } else {
          openPickerSheet("header_vendor", "", el.headerVendorPickerBtn);
        }
        return;
      }
      if (k === "c" && state.activeMode === "RECEIVE" && !isModalOpen?.()) {
        e.preventDefault();
        openPickerSheet(
          "composer_cost",
          state.composer?.itemCode || "",
          el.composerCostPickerBtn,
        );
        return;
      }
    }

    if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const active = document.activeElement;
      const isTyping =
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.tagName === "SELECT" ||
          active.isContentEditable);
      if (
        !isTyping &&
        !pickerOpen &&
        !isModalOpen?.() &&
        state.activeMode !== "SUMMARY" &&
        el.searchInput &&
        !el.bottomSearchBar?.classList.contains("hidden")
      ) {
        e.preventDefault();
        el.searchInput.focus();
        el.searchInput.select();
      }
    }
  });

  el.receiveComposerCard?.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    if (!target || !target.matches?.(".composer-flow-input")) return;

    e.preventDefault();
    if (target === el.composerNoteInput) {
      onCommitComposerItem?.({ reopenItemPicker: true });
      return;
    }

    if (!focusNextComposerField(target)) {
      onCommitComposerItem?.({ reopenItemPicker: true });
    }
  });

  el.orderComposerCard?.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    if (!target || !target.matches?.(".order-composer-flow-input")) return;

    e.preventDefault();
    if (target === el.orderComposerNoteInput) {
      onCommitOrderItem?.({ reopenItemPicker: true });
      return;
    }

    if (!focusNextOrderComposerField(target)) {
      onCommitOrderItem?.({ reopenItemPicker: true });
    }
  });

  document.addEventListener("focusin", (e) => {
    const target = e.target;
    if (target && target.matches?.("input, select, textarea")) {
      syncBottomSearchOffset?.();
      ensureFocusedCardVisible?.(target);
      setTimeout(() => syncBottomSearchOffset?.(), 150);
      setTimeout(() => syncBottomSearchOffset?.(), 350);
    }
  });

  document.addEventListener("focusout", () => {
    setTimeout(() => syncBottomSearchOffset?.(), 120);
  });

  el.dateSelect?.addEventListener("change", () => {
    if (!el.dateSelect.value) return;
    state.date = el.dateSelect.value;
    state.voucherCode = "";
    state.orderVoucherCode = "";
    loadData(false);
    scrollToTopSmooth?.();
  });

  el.todayBtn?.addEventListener("click", () => {
    state.date = getTodayISO();
    state.voucherCode = "";
    state.orderVoucherCode = "";
    loadData(false);
    scrollToTopSmooth?.();
  });

  el.tomorrowBtn?.addEventListener("click", () => {
    state.date = addDaysISO(getTodayISO(), 1);
    state.voucherCode = "";
    state.orderVoucherCode = "";
    loadData(false);
    scrollToTopSmooth?.();
  });

  el.refreshBtn?.addEventListener("click", () => loadData(true));

  el.tabOrder?.addEventListener("click", () => {
    state.activeMode = "ORDER";
    state.statusFilter = "ALL";
    state.quickFilter = "ALL";
    render();
    scrollToTopSmooth?.();
  });

  el.tabReceive?.addEventListener("click", () => {
    state.activeMode = "RECEIVE";
    state.statusFilter = "ALL";
    render();
    scrollToTopSmooth?.();
  });

  el.tabSummary?.addEventListener("click", () => {
    state.activeMode = "SUMMARY";
    state.statusFilter = "ALL";
    state.quickFilter = "ALL";
    render();
    scrollToTopSmooth?.();
  });

  el.voucherCodeInput?.addEventListener("input", () => {
    state.voucherCode = String(el.voucherCodeInput.value || "")
      .trim()
      .toUpperCase();
    renderVoucherComposerAndLines(el);
  });

  el.regenVoucherBtn?.addEventListener("click", () => {
    onRegenVoucherCode?.();
  });

  el.toggleReceiveCardsBtn?.addEventListener("click", () => {
    onToggleReceiveCards?.();
  });

  el.toggleOrderCardsBtn?.addEventListener("click", () => {
    onToggleOrderCards?.();
  });

  el.headerVendorPickerBtn?.addEventListener("click", () => {
    openPickerSheet("header_vendor", "", el.headerVendorPickerBtn);
  });

  el.staffNameInput?.addEventListener("input", () => {
    setStaffNameValue(el, el.staffNameInput.value);
  });

  el.orderStaffInput?.addEventListener("input", () => {
    setStaffNameValue(el, el.orderStaffInput.value);
  });

  el.clearOrderStaffBtn?.addEventListener("click", () => {
    setStaffNameValue(el, "");
    el.orderStaffInput?.focus();
  });

  el.clearReceiveStaffBtn?.addEventListener("click", () => {
    setStaffNameValue(el, "");
    el.staffNameInput?.focus();
  });

  el.orderComposerItemPickerBtn?.addEventListener("click", () => {
    openPickerSheet("order_item", "", el.orderComposerItemPickerBtn);
  });

  el.orderComposerQtyInput?.addEventListener("input", () => {
    state.orderComposer.qty = el.orderComposerQtyInput.value;
    renderOrderComposerAndLines(el);
  });

  el.orderComposerUnitSelect?.addEventListener("change", () => {
    state.orderComposer.unitIndex =
      parseInt(el.orderComposerUnitSelect.value, 10) || 0;
    renderOrderComposerAndLines(el);
  });

  el.orderComposerNoteInput?.addEventListener("input", () => {
    state.orderComposer.note = el.orderComposerNoteInput.value;
  });

  el.commitOrderItemBtn?.addEventListener("click", () => {
    onCommitOrderItem?.({ reopenItemPicker: false });
  });

  el.composerItemPickerBtn?.addEventListener("click", () => {
    openPickerSheet("composer_item", "", el.composerItemPickerBtn);
  });

  el.composerCostPickerBtn?.addEventListener("click", () => {
    openPickerSheet(
      "composer_cost",
      state.composer.itemCode || "",
      el.composerCostPickerBtn,
    );
  });

  el.composerQtyInput?.addEventListener("input", () => {
    state.composer.qty = el.composerQtyInput.value;
    const q = parseFloat(state.composer.qty);
    const selectedItem = state.composer.itemCode
      ? state.items.find((i) => i.code === state.composer.itemCode)
      : null;
    if (state.composer.isTotalManual) {
      const mt = parseFloat(state.composer.manualTotal);
      if (Number.isFinite(q) && q > 0 && Number.isFinite(mt) && mt >= 0) {
        state.composer.unitPrice = String(roundQty(mt / q));
      }
    } else {
      const p = parseFloat(
        state.composer.unitPrice !== undefined &&
          String(state.composer.unitPrice ?? "").trim() !== ""
          ? state.composer.unitPrice
          : selectedItem?.lastUnitPrice,
      );
      if (Number.isFinite(q) && q > 0 && Number.isFinite(p) && p >= 0) {
        state.composer.manualTotal = String(roundQty(q * p));
      } else {
        state.composer.manualTotal = "";
      }
    }
    renderVoucherComposerAndLines(el);
  });

  el.composerUnitSelect?.addEventListener("change", () => {
    state.composer.unitIndex = parseInt(el.composerUnitSelect.value, 10) || 0;
    renderVoucherComposerAndLines(el);
  });

  el.composerPriceInput?.addEventListener("input", () => {
    state.composer.unitPrice = el.composerPriceInput.value;
    state.composer.isTotalManual = false;
    const q = parseFloat(state.composer.qty);
    const p = parseFloat(state.composer.unitPrice);
    if (Number.isFinite(q) && q > 0 && Number.isFinite(p) && p >= 0) {
      state.composer.manualTotal = String(roundQty(q * p));
    } else {
      state.composer.manualTotal = "";
    }
    renderVoucherComposerAndLines(el);
  });

  el.composerTotalInput?.addEventListener("input", () => {
    const raw = el.composerTotalInput.value;
    const mt = parseFloat(raw);
    const valid = String(raw).trim() !== "" && Number.isFinite(mt) && mt >= 0;
    state.composer.manualTotal = raw;
    state.composer.isTotalManual = valid;
    if (valid) {
      const q = parseFloat(state.composer.qty);
      if (Number.isFinite(q) && q > 0) {
        state.composer.unitPrice = String(roundQty(mt / q));
      }
    }
    renderVoucherComposerAndLines(el);
  });

  el.composerNoteInput?.addEventListener("input", () => {
    state.composer.note = el.composerNoteInput.value;
  });

  el.composerExpenseCheck?.addEventListener("change", () => {
    state.composer.isExpense = Boolean(el.composerExpenseCheck.checked);
    renderVoucherComposerAndLines(el);
  });

  el.commitComposerItemBtn?.addEventListener("click", () => {
    onCommitComposerItem?.({ reopenItemPicker: false });
  });

  el.addQuickItemRowBtn?.addEventListener("click", () => {
    onAddQuickExpenseRow?.();
  });

  function handleRemoveLineClick(e) {
    const removeBtn = e.target.closest("button[data-remove-line-code]");
    if (!removeBtn) return;
    const code = removeBtn.getAttribute("data-remove-line-code");
    const lineMode = removeBtn.getAttribute("data-remove-line-mode");
    if (!code) return;
    const draftKey = getDraftKey(code, state.activeMode);
    const cur = state.drafts[draftKey];
    if (!cur) return;

    if (lineMode === "adjust") {
      const next = { ...cur, autoAdjust: false };
      if (!hasDraftActivity(next)) delete state.drafts[draftKey];
      else state.drafts[draftKey] = next;
    } else {
      const next = {
        ...cur,
        qty: "",
        note: lineMode === "order" ? "" : cur.note,
        manualTotal: "",
        isTotalManual: false,
      };
      if (!hasDraftActivity(next)) delete state.drafts[draftKey];
      else state.drafts[draftKey] = next;
    }

    refreshEntriesAndCounters();
  }

  el.voucherLinesContainer?.addEventListener("click", handleRemoveLineClick);
  el.orderLinesContainer?.addEventListener("click", handleRemoveLineClick);

  if (el.vendorSheetSearchInput) {
    el.vendorSheetSearchInput.addEventListener("input", () => {
      state.sheetSearchKeyword = el.vendorSheetSearchInput.value;
      renderPickerList();
    });

    el.vendorSheetSearchInput.addEventListener("keydown", (e) => {
      if (!getPickerOpen?.()) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        updatePickerKeyboardHighlight(state.pickerHighlightIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        updatePickerKeyboardHighlight(state.pickerHighlightIndex - 1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const buttons = el.vendorPickerList
          ? Array.from(
              el.vendorPickerList.querySelectorAll("button[data-pick-value]"),
            )
          : [];
        const pickedBtn =
          buttons[state.pickerHighlightIndex] || buttons[0] || null;
        if (pickedBtn) {
          applyPickedValue(pickedBtn.getAttribute("data-pick-value") ?? "");
        }
      }
    });
  }

  if (el.vendorPickerList) {
    el.vendorPickerList.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-pick-value]");
      if (!btn) return;
      applyPickedValue(btn.getAttribute("data-pick-value") ?? "");
    });
  }

  el.vendorCloseBtn?.addEventListener("click", () => closePickerSheet(true));
  el.vendorBackdrop?.addEventListener("click", () => closePickerSheet(true));

  el.itemGroupPickerBtn?.addEventListener("click", () => {
    openPickerSheet("item_group", "", el.itemGroupPickerBtn);
  });

  el.searchInput?.addEventListener("input", () => {
    state.searchQuery = el.searchInput.value;
    el.clearSearchBtn?.classList.toggle("hidden", !state.searchQuery);
    refreshEntriesAndCounters();
    renderSummaryView(el, {
      onScheduleViewport: scheduleViewportSync,
    });
  });

  el.clearSearchBtn?.addEventListener("click", () => {
    state.searchQuery = "";
    if (el.searchInput) el.searchInput.value = "";
    el.clearSearchBtn.classList.add("hidden");
    refreshEntriesAndCounters();
    renderSummaryView(el, {
      onScheduleViewport: scheduleViewportSync,
    });
    el.searchInput?.focus();
  });

  el.statusPills?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-status]");
    if (!btn) return;
    state.statusFilter = btn.getAttribute("data-status") || "ALL";
    render();
    scrollToTopSmooth?.();
  });

  el.quickFilterRow?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-quick]");
    if (!btn) return;
    state.quickFilter = btn.getAttribute("data-quick") || "ALL";
    refreshEntriesAndCounters();
    scrollToTopSmooth?.();
  });

  el.listContainer?.addEventListener("pointerdown", (e) => {
    clearSuggestedPriceIfNeeded?.(e.target);
  });

  el.listContainer?.addEventListener("focusin", (e) => {
    clearSuggestedPriceIfNeeded?.(e.target);
  });

  el.listContainer?.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    if (!target || !target.matches) return;
    if (
      target.matches(
        'input[data-action="qty"], input[data-action="price"], input[data-action="total"]',
      )
    ) {
      e.preventDefault();
      focusNextEntryInput(target);
    }
  });

  el.listContainer?.addEventListener("click", (e) => {
    const adjustBtn = e.target.closest("button[data-action='toggle-adjust']");
    if (adjustBtn) {
      const code = adjustBtn.getAttribute("data-code");
      if (!code) return;
      const item = state.items.find((i) => i.code === code);
      const key = getDraftKey(code, state.activeMode);
      const cur = state.drafts[key] || {
        qty: "",
        unitIndex: item ? getDefaultUnitIndex(item, state.activeMode) : 0,
        unitPrice: undefined,
        manualTotal: "",
        isTotalManual: false,
        note: "",
        costGroupCode: "",
        supplierKey: "",
        supplierCode: "",
        supplierName: "",
        autoAdjust: false,
        isExpense: false,
      };
      const nextDraft = {
        ...cur,
        autoAdjust: !Boolean(cur.autoAdjust),
        isExpense: Boolean(cur.isExpense),
        isTotalManual: Boolean(cur.isTotalManual),
        manualTotal: cur.manualTotal ?? "",
      };
      if (!hasDraftActivity(nextDraft)) {
        delete state.drafts[key];
      } else {
        state.drafts[key] = nextDraft;
      }
      refreshEntriesAndCounters();
      return;
    }

    const vendorBtn = e.target.closest("button[data-action='pick-vendor']");
    if (vendorBtn) {
      const code = vendorBtn.getAttribute("data-code");
      if (code) openPickerSheet("vendor", code, vendorBtn);
      return;
    }

    const costBtn = e.target.closest("button[data-action='pick-cost']");
    if (costBtn) {
      const code = costBtn.getAttribute("data-code");
      if (code) openPickerSheet("cost", code, costBtn);
      return;
    }

    const suggestBtn = e.target.closest("button[data-action='fill-suggested']");
    if (suggestBtn) {
      const code = suggestBtn.getAttribute("data-code");
      if (!code) return;
      const item = state.items.find((i) => i.code === code);
      const key = getDraftKey(code, state.activeMode);
      const cur = state.drafts[key] || {};
      if (!item || shouldHideFillRemaining(item, cur)) return;

      const units = getItemUnits(item);
      const unitIdx = Number.isInteger(cur.unitIndex)
        ? cur.unitIndex
        : getDefaultUnitIndex(item, "RECEIVE");
      const activeUnit = units[unitIdx] || units[0];
      const suggestedQty = getSuggestedReceiveUnitQty(item, activeUnit, cur);
      if (suggestedQty <= 0) return;

      const nextPrice = cur.unitPrice;
      const numPrice = parseFloat(nextPrice);
      const hasManualTotal =
        Boolean(cur.isTotalManual) &&
        String(cur.manualTotal ?? "").trim() !== "" &&
        Number.isFinite(parseFloat(cur.manualTotal));
      const nextUnitPrice = hasManualTotal
        ? String(roundQty(parseFloat(cur.manualTotal) / suggestedQty))
        : nextPrice;

      state.drafts[key] = {
        ...cur,
        qty: String(roundQty(suggestedQty)),
        unitIndex: unitIdx,
        unitPrice: nextUnitPrice,
        manualTotal: hasManualTotal
          ? cur.manualTotal
          : Number.isFinite(numPrice) && numPrice >= 0
            ? String(roundQty(suggestedQty * numPrice))
            : (cur.manualTotal ?? ""),
        isTotalManual: hasManualTotal,
        note: cur.note ?? "",
        costGroupCode: cur.costGroupCode ?? "",
        supplierKey: cur.supplierKey ?? "",
        supplierCode: cur.supplierCode ?? "",
        supplierName: cur.supplierName ?? "",
        autoAdjust: Boolean(cur.autoAdjust),
        isExpense: Boolean(cur.isExpense),
      };

      refreshEntriesAndCounters();
      if (window.innerWidth >= 900) {
        focusCardField?.(code, "price");
      }
      return;
    }

    const btn = e.target.closest("button[data-action='fill-pending']");
    if (!btn) return;
    const code = btn.getAttribute("data-code");
    if (!code) return;
    const item = state.items.find((i) => i.code === code);
    if (!item) return;

    const pendingBase = roundQty(item.pendingOrderQty);
    if (pendingBase <= 0) return;

    const units = getItemUnits(item);
    const baseIdx = units.findIndex((u) => u.isBase);
    const unitIndex = baseIdx >= 0 ? baseIdx : 0;
    const key = getDraftKey(code, state.activeMode);
    const cur = state.drafts[key] || {};

    state.drafts[key] = {
      ...cur,
      qty: String(pendingBase),
      unitIndex,
      unitPrice: cur.unitPrice,
      manualTotal: cur.manualTotal ?? "",
      isTotalManual: Boolean(cur.isTotalManual),
      note: cur.note ?? "",
      costGroupCode: cur.costGroupCode ?? "",
      supplierKey: cur.supplierKey ?? "",
      supplierCode: cur.supplierCode ?? "",
      supplierName: cur.supplierName ?? "",
      autoAdjust: Boolean(cur.autoAdjust),
      isExpense: Boolean(cur.isExpense),
    };

    refreshEntriesAndCounters();
  });

  el.listContainer?.addEventListener("input", (e) => {
    const target = e.target;
    if (!target) return;
    const action = target.getAttribute("data-action");
    if (
      action !== "qty" &&
      action !== "price" &&
      action !== "total" &&
      action !== "note"
    ) {
      return;
    }

    const code = target.getAttribute("data-code");
    if (!code) return;

    const item = state.items.find((i) => i.code === code);
    const key = getDraftKey(code, state.activeMode);
    const cur = state.drafts[key] || {
      qty: "",
      unitIndex: item ? getDefaultUnitIndex(item, state.activeMode) : 0,
      unitPrice: undefined,
      manualTotal: "",
      isTotalManual: false,
      note: "",
      costGroupCode: "",
      supplierKey: "",
      supplierCode: "",
      supplierName: "",
      autoAdjust: false,
      isExpense: false,
    };

    let nextDraft = {
      ...cur,
      isExpense: Boolean(cur.isExpense),
      isTotalManual: Boolean(cur.isTotalManual),
      manualTotal: cur.manualTotal ?? "",
    };

    if (action === "qty") {
      nextDraft.qty = target.value;
      const q = parseFloat(nextDraft.qty);
      if (nextDraft.isTotalManual) {
        const mt = parseFloat(nextDraft.manualTotal);
        if (Number.isFinite(q) && q > 0 && Number.isFinite(mt) && mt >= 0) {
          nextDraft.unitPrice = String(roundQty(mt / q));
        }
      } else {
        const p = parseFloat(
          nextDraft.unitPrice !== undefined
            ? nextDraft.unitPrice
            : item?.lastUnitPrice,
        );
        if (Number.isFinite(q) && q > 0 && Number.isFinite(p) && p >= 0) {
          nextDraft.manualTotal = String(roundQty(q * p));
        } else {
          nextDraft.manualTotal = "";
        }
      }
    } else if (action === "price") {
      target.removeAttribute("data-suggested-price");
      nextDraft.unitPrice = target.value;
      nextDraft.isTotalManual = false;
      const q = parseFloat(nextDraft.qty);
      const p = parseFloat(nextDraft.unitPrice);
      if (Number.isFinite(q) && q > 0 && Number.isFinite(p) && p >= 0) {
        nextDraft.manualTotal = String(roundQty(q * p));
      } else {
        nextDraft.manualTotal = "";
      }
    } else if (action === "total") {
      const rawTotal = target.value;
      const mt = parseFloat(rawTotal);
      const hasValidTotal =
        String(rawTotal).trim() !== "" && Number.isFinite(mt) && mt >= 0;
      nextDraft.manualTotal = rawTotal;
      nextDraft.isTotalManual = hasValidTotal;
      if (hasValidTotal) {
        const q = parseFloat(nextDraft.qty);
        if (Number.isFinite(q) && q > 0) {
          nextDraft.unitPrice = String(roundQty(mt / q));
        }
      } else {
        nextDraft.isTotalManual = false;
        const q = parseFloat(nextDraft.qty);
        const p = parseFloat(
          nextDraft.unitPrice !== undefined
            ? nextDraft.unitPrice
            : item?.lastUnitPrice,
        );
        nextDraft.manualTotal =
          Number.isFinite(q) && q > 0 && Number.isFinite(p) && p >= 0
            ? String(roundQty(q * p))
            : "";
      }
    } else if (action === "note") {
      nextDraft.note = target.value;
    }

    if (!hasDraftActivity(nextDraft)) {
      delete state.drafts[key];
    } else {
      state.drafts[key] = nextDraft;
    }

    syncCardLiveState(el, code);
    updateStatusCountersAndFooter(el, {
      isSubmittingLock: getIsSubmittingLock?.() || false,
      onSyncViewport: syncBottomSearchOffset,
    });
  });

  el.listContainer?.addEventListener("change", (e) => {
    const target = e.target;
    if (!target) return;
    const action = target.getAttribute("data-action");
    const code = target.getAttribute("data-code");
    if (!code) return;

    const item = state.items.find((i) => i.code === code);
    const key = getDraftKey(code, state.activeMode);
    const cur = state.drafts[key] || {
      qty: "",
      unitIndex: item ? getDefaultUnitIndex(item, state.activeMode) : 0,
      unitPrice: undefined,
      manualTotal: "",
      isTotalManual: false,
      note: "",
      costGroupCode: "",
      supplierKey: "",
      supplierCode: "",
      supplierName: "",
      autoAdjust: false,
      isExpense: false,
    };

    if (action === "toggle-expense" || action === "expense") {
      const nextDraft = { ...cur, isExpense: Boolean(target.checked) };
      if (!hasDraftActivity(nextDraft)) {
        delete state.drafts[key];
      } else {
        state.drafts[key] = nextDraft;
      }
      syncCardLiveState(el, code);
      updateStatusCountersAndFooter(el, {
        isSubmittingLock: getIsSubmittingLock?.() || false,
        onSyncViewport: syncBottomSearchOffset,
      });
      return;
    }

    if (action !== "unit") return;

    state.drafts[key] = {
      ...cur,
      unitIndex: parseInt(target.value, 10) || 0,
      isExpense: Boolean(cur.isExpense),
    };
    syncCardLiveState(el, code);
    updateStatusCountersAndFooter(el, {
      isSubmittingLock: getIsSubmittingLock?.() || false,
      onSyncViewport: syncBottomSearchOffset,
    });
  });

  el.previewDraftsBtn?.addEventListener("click", openDraftsPreviewModal);

  el.clearDraftsBtn?.addEventListener("click", () => {
    state.items.forEach((i) => {
      delete state.drafts[getDraftKey(i.code, state.activeMode)];
    });
    render();
  });

  el.submitBtn?.addEventListener("click", handleSubmit);
  el.modalOkBtn?.addEventListener("click", hideModal);
  el.modalBackdrop?.addEventListener("click", (e) => {
    if (e.target === el.modalBackdrop) hideModal();
  });
}
