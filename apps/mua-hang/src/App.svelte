<script>
  import { onMount } from "svelte";
  import {
    createAppStore,
    getDefaultUnitIndex,
    roundQty,
    getItemUnits
  } from "./lib/store.svelte.js";
  import { buildDraftPreviewModalData, isZaloWebView, calcKeyboardOffset, scrollElementIntoViewSafe } from "./lib/sharedCore.js";
  import AppHeader from "./components/AppHeader.svelte";
  import OrderComposer from "./components/OrderComposer.svelte";
  import ReceiveComposer from "./components/ReceiveComposer.svelte";
  import ItemCard from "./components/ItemCard.svelte";
  import SummaryView from "./components/SummaryView.svelte";
  import PickerSheet from "./components/PickerSheet.svelte";
  import InfoModal from "./components/InfoModal.svelte";

  const app = createAppStore();
  const ORDER_BATCH_SIZE = 40;

  let mainAreaEl = $state(null);
  let footerEl = $state(null);
  let bottomSearchEl = $state(null);
  let pickerOpen = $state(false);
  let lastPickerTrigger = null;

  const isOrder = $derived(app.state.activeMode === "ORDER");
  const isReceive = $derived(app.state.activeMode === "RECEIVE");
  const isSummary = $derived(app.state.activeMode === "SUMMARY");

  const hasSearchOrFilter = $derived(
    Boolean(String(app.state.searchQuery || "").trim()) ||
      String(app.state.itemGroupFilter || "ALL") !== "ALL" ||
      String(app.state.statusFilter || "ALL") !== "ALL"
  );

  const visibleLimit = $derived(
    hasSearchOrFilter ? Math.max(app.state.orderRenderLimit || ORDER_BATCH_SIZE, 120) : (app.state.orderRenderLimit || ORDER_BATCH_SIZE)
  );
  const visibleItems = $derived(app.filteredItems.slice(0, visibleLimit));
  const remainingCount = $derived(Math.max(0, app.filteredItems.length - visibleItems.length));

  const hideCardsOnDesktop = $derived.by(() => {
    if (typeof window === "undefined" || window.innerWidth < 900) return false;
    if (isReceive) return !app.state.showReceiveCardsOnDesktop;
    if (isOrder) return !app.state.showOrderCardsOnDesktop;
    return false;
  });

  const hideBottomSearch = $derived.by(() => {
    if (isSummary) return true;
    if (typeof window !== "undefined" && window.innerWidth >= 900 && isReceive) return true;
    return false;
  });

  function scrollToTopSmooth() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openPickerSheet(kind, targetCode = "", triggerEl = null) {
    if ((kind === "vendor" || kind === "cost") && (!isReceive || !targetCode)) return;
    lastPickerTrigger = triggerEl || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    app.state.pickerKind = kind;
    app.state.pickerTargetItemCode = targetCode;
    app.state.pickerHighlightIndex = 0;
    app.state.sheetSearchKeyword = "";
    pickerOpen = true;
  }

  function closePickerSheet(restoreFocus = true) {
    pickerOpen = false;
    app.state.pickerKind = "";
    app.state.pickerTargetItemCode = "";
    app.state.pickerHighlightIndex = -1;
    app.state.sheetSearchKeyword = "";
    if (restoreFocus && lastPickerTrigger && document.contains(lastPickerTrigger)) {
      const target = lastPickerTrigger;
      lastPickerTrigger = null;
      setTimeout(() => target.focus(), 10);
    } else {
      lastPickerTrigger = null;
    }
  }

  function applyPickedValue(rawValue) {
    const kind = app.state.pickerKind;
    const code = app.state.pickerTargetItemCode;

    if (kind === "order_item") {
      const found = rawValue ? app.state.items.find((i) => i.code === rawValue) || null : null;
      app.state.orderComposer.itemCode = found ? found.code : "";
      app.state.orderComposer.unitIndex = found ? getDefaultUnitIndex(found, "ORDER") : 0;
      closePickerSheet(false);
      document.getElementById("orderComposerQtyInput")?.focus();
      return;
    }
    if (kind === "composer_item") {
      const found = rawValue ? app.state.items.find((i) => i.code === rawValue) || null : null;
      app.state.composer.itemCode = found ? found.code : "";
      app.state.composer.unitIndex = found ? getDefaultUnitIndex(found, "RECEIVE") : 0;
      app.state.composer.costGroupCode = "";
      app.state.composer.unitPrice = found && roundQty(found.lastUnitPrice) > 0 ? String(roundQty(found.lastUnitPrice)) : "";
      app.state.composer.isTotalManual = false;
      app.state.composer.manualTotal = "";
      closePickerSheet(false);
      document.getElementById("composerQtyInput")?.focus();
      return;
    }
    if (kind === "composer_cost") {
      const chosen = String(rawValue || "").trim().toUpperCase();
      app.state.composer.costGroupCode = chosen;
      if (chosen) app.state.lastCostGroupCode = chosen;
      closePickerSheet(false);
      document.getElementById("composerNoteInput")?.focus();
      return;
    }
    if (kind === "header_vendor") {
      const found = rawValue ? app.state.vendors.find((v) => v._key === rawValue) || null : null;
      app.state.defaultVendorKey = found ? found._key : "";
      if (found) app.state.lastVendorKey = found._key;
      closePickerSheet(true);
      return;
    }
    if (kind === "item_group") {
      const picked = String(rawValue ?? "").trim();
      app.state.itemGroupFilter = !picked || picked.toUpperCase() === "ALL" ? "ALL" : picked;
      closePickerSheet(true);
      scrollToTopSmooth();
      return;
    }
    if (kind === "cost" && code) {
      const item = app.state.items.find((i) => i.code === code);
      const key = app.getDraftKeyForActive(code);
      const cur = app.state.drafts[key] || { qty: "", unitIndex: item ? getDefaultUnitIndex(item, "RECEIVE") : 0 };
      const chosen = String(rawValue || "").trim().toUpperCase();
      if (chosen) app.state.lastCostGroupCode = chosen;
      app.state.drafts[key] = { ...cur, costGroupCode: chosen };
      closePickerSheet(false);
      return;
    }
    if (kind === "vendor" && code) {
      const item = app.state.items.find((i) => i.code === code);
      const key = app.getDraftKeyForActive(code);
      const cur = app.state.drafts[key] || { qty: "", unitIndex: item ? getDefaultUnitIndex(item, "RECEIVE") : 0 };
      const found = rawValue ? app.state.vendors.find((v) => v._key === rawValue) || null : null;
      if (found) app.state.lastVendorKey = found._key;
      app.state.drafts[key] = {
        ...cur,
        supplierKey: found ? found._key : "",
        supplierCode: found ? found.code : "",
        supplierName: found ? found.name : ""
      };
      closePickerSheet(false);
      return;
    }
    closePickerSheet(true);
  }

  function commitOrderItem({ reopenItemPicker = false } = {}) {
    const comp = app.state.orderComposer;
    const code = String(comp.itemCode || "").trim();
    if (!code) return openPickerSheet("order_item", "", document.getElementById("orderComposerItemPickerBtn"));
    const item = app.state.items.find((i) => i.code === code);
    if (!item) return;
    const q = parseFloat(comp.qty);
    const hasQty = Number.isFinite(q) && q > 0;
    const note = String(comp.note || "").trim();
    if (!hasQty && !note) {
      app.showModal("Thiếu số lượng báo", "Vui lòng nhập Số lượng (hoặc Ghi chú) trước khi thêm vào phiếu báo hàng.");
      return;
    }
    const key = app.getDraftKeyForActive(code);
    const cur = app.state.drafts[key] || {};
    app.state.drafts[key] = {
      ...cur,
      qty: hasQty ? String(roundQty(q)) : (cur.qty ?? ""),
      unitIndex: Number.isInteger(comp.unitIndex) ? comp.unitIndex : getDefaultUnitIndex(item, "ORDER"),
      note: note || cur.note || ""
    };
    app.state.orderComposer = { itemCode: "", qty: "", unitIndex: 0, note: "" };
    if (reopenItemPicker) openPickerSheet("order_item", "", document.getElementById("orderComposerItemPickerBtn"));
  }

  function commitComposerItem({ reopenItemPicker = false } = {}) {
    const comp = app.state.composer;
    const code = String(comp.itemCode || "").trim();
    if (!code) return openPickerSheet("composer_item", "", document.getElementById("composerItemPickerBtn"));
    const item = app.state.items.find((i) => i.code === code);
    if (!item) return;
    const q = parseFloat(comp.qty);
    const hasQty = Number.isFinite(q) && q > 0;
    const mt = parseFloat(comp.manualTotal);
    const hasManual = Boolean(comp.isTotalManual) && String(comp.manualTotal ?? "").trim() !== "" && Number.isFinite(mt) && mt >= 0;
    if (!hasQty && !hasManual && !String(comp.note || "").trim()) {
      app.showModal("Thiếu số lượng", "Vui lòng nhập Số lượng (hoặc Thành tiền / Ghi chú) trước khi thêm vào phiếu.");
      return;
    }
    const key = app.getDraftKeyForActive(code);
    const cur = app.state.drafts[key] || {};
    const headerVendor = app.getHeaderDefaultVendor();
    app.state.drafts[key] = {
      ...cur,
      qty: hasQty ? String(roundQty(q)) : (cur.qty ?? ""),
      unitIndex: Number.isInteger(comp.unitIndex) ? comp.unitIndex : getDefaultUnitIndex(item, "RECEIVE"),
      unitPrice: String(comp.unitPrice ?? "").trim() !== "" ? String(comp.unitPrice).trim() : cur.unitPrice,
      manualTotal: hasManual ? String(roundQty(mt)) : (cur.manualTotal ?? ""),
      isTotalManual: hasManual,
      costGroupCode: comp.costGroupCode || cur.costGroupCode || "",
      note: String(comp.note || "").trim() || cur.note || "",
      isExpense: Boolean(comp.isExpense),
      supplierKey: cur.supplierKey || headerVendor?._key || "",
      supplierCode: cur.supplierCode || headerVendor?.code || "",
      supplierName: cur.supplierName || headerVendor?.name || "",
      autoAdjust: Boolean(cur.autoAdjust)
    };
    app.state.composer = { itemCode: "", qty: "", unitIndex: 0, unitPrice: "", manualTotal: "", isTotalManual: false, costGroupCode: "", note: "", isExpense: false };
    if (reopenItemPicker) openPickerSheet("composer_item", "", document.getElementById("composerItemPickerBtn"));
  }

  function addQuickExpenseRow() {
    const targetItem = app.state.items.find((i) => i.code === app.state.composer.itemCode) || app.state.items[0];
    if (!targetItem) return;
    const key = app.getDraftKeyForActive(targetItem.code);
    const cur = app.state.drafts[key] || {};
    const headerVendor = app.getHeaderDefaultVendor();
    app.state.drafts[key] = {
      ...cur,
      qty: cur.qty || "1",
      unitIndex: Number.isInteger(cur.unitIndex) ? cur.unitIndex : getDefaultUnitIndex(targetItem, "RECEIVE"),
      isExpense: true,
      note: cur.note || `${targetItem.name} (${targetItem.baseUnit || "Lần"})`,
      supplierKey: cur.supplierKey || headerVendor?._key || "",
      supplierCode: cur.supplierCode || headerVendor?.code || "",
      supplierName: cur.supplierName || headerVendor?.name || "",
      autoAdjust: Boolean(cur.autoAdjust)
    };
    app.state.showReceiveCardsOnDesktop = true;
  }

  function openDraftsPreview() {
    const modeLabel = isReceive ? "Nhận Hàng" : "Báo Hàng";
    const preview = buildDraftPreviewModalData({ entries: app.pendingEntries, date: app.state.date, modeLabel });
    const prefix = isReceive ? `Mã phiếu: ${app.activeVoucherCode}\n` : isOrder ? `Mã phiếu báo: ${app.activeOrderVoucherCode}\n` : "";
    app.showModal(preview.title, preview.body, `${prefix}${preview.detail || ""}`);
  }

  function focusNextEntryInput(currentInput) {
    if (!mainAreaEl || !currentInput) return;
    const inputs = Array.from(mainAreaEl.querySelectorAll('input[data-entry-input="1"]'));
    const idx = inputs.indexOf(currentInput);
    if (idx >= 0 && idx + 1 < inputs.length) {
      inputs[idx + 1].focus();
      scrollElementIntoViewSafe(inputs[idx + 1].closest(".item-card"));
    }
  }

  function syncViewport() {
    const keyboardShift = calcKeyboardOffset({
      visualViewport: window.visualViewport,
      activeElement: document.activeElement,
      windowInnerHeight: window.innerHeight,
      clientHeight: document.documentElement.clientHeight,
      isZalo: isZaloWebView()
    });
    const footerH = !isSummary && footerEl ? Math.round(footerEl.getBoundingClientRect().height) : 0;
    const searchH = !hideBottomSearch && bottomSearchEl ? Math.round(bottomSearchEl.getBoundingClientRect().height) : 0;
    document.documentElement.style.setProperty("--footer-h", `${footerH}px`);
    document.documentElement.style.setProperty("--bottom-search-h", `${searchH}px`);
    document.documentElement.style.setProperty("--bottom-offset", `${keyboardShift}px`);
    if (footerEl) footerEl.style.transform = !isSummary ? `translate3d(0, ${-keyboardShift}px, 0)` : "translate3d(0, 0, 0)";
    if (bottomSearchEl) bottomSearchEl.style.transform = `translate3d(0, ${-keyboardShift}px, 0)`;
  }

  onMount(() => {
    app.initStaffName();
    app.loadData(false);
    syncViewport();

    const onKeydown = (e) => {
      if (e.key === "Escape") {
        if (pickerOpen) { e.preventDefault(); closePickerSheet(true); return; }
        if (app.state.modal.open) { e.preventDefault(); app.hideModal(); return; }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        if (!pickerOpen && !app.state.modal.open && app.pendingEntries.length > 0 && !app.state.submitting) {
          e.preventDefault();
          app.submitBatch();
        }
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const k = String(e.key || "").toLowerCase();
        if ((k === "a" || e.key === "Enter") && isReceive && !pickerOpen && !app.state.modal.open) {
          e.preventDefault(); commitComposerItem({ reopenItemPicker: false }); return;
        }
        if ((k === "a" || e.key === "Enter") && isOrder && !pickerOpen && !app.state.modal.open) {
          e.preventDefault(); commitOrderItem({ reopenItemPicker: false }); return;
        }
        if (k === "n" && isReceive && !app.state.modal.open) {
          e.preventDefault(); openPickerSheet("composer_item", ""); return;
        }
        if (k === "n" && isOrder && !app.state.modal.open) {
          e.preventDefault(); openPickerSheet("order_item", ""); return;
        }
        if (k === "v" && window.innerWidth >= 900 && isReceive && !app.state.modal.open) {
          e.preventDefault();
          if (pickerOpen && app.state.pickerKind === "header_vendor") closePickerSheet(true);
          else openPickerSheet("header_vendor", "");
          return;
        }
        if (k === "c" && isReceive && !app.state.modal.open) {
          e.preventDefault(); openPickerSheet("composer_cost", app.state.composer.itemCode || "");
        }
      }
    };

    window.addEventListener("keydown", onKeydown);
    window.addEventListener("resize", syncViewport);
    window.visualViewport?.addEventListener("resize", syncViewport);
    window.visualViewport?.addEventListener("scroll", syncViewport);

    return () => {
      window.removeEventListener("keydown", onKeydown);
      window.removeEventListener("resize", syncViewport);
      window.visualViewport?.removeEventListener("resize", syncViewport);
      window.visualViewport?.removeEventListener("scroll", syncViewport);
    };
  });

  $effect(() => {
    document.body.classList.toggle("is-summary-mode", isSummary);
    document.body.classList.toggle("is-order-mode", isOrder);
  });
</script>

<AppHeader {app} onOpenPicker={openPickerSheet} onScrollTop={scrollToTopSmooth} />

<main bind:this={mainAreaEl} class="main-area">
  {#if isSummary}
    <SummaryView {app} />
  {:else}
    <section class="view-section">
      {#if isOrder}
        <OrderComposer {app} onOpenPicker={openPickerSheet} onCommitOrderItem={commitOrderItem} />
      {:else if isReceive}
        <ReceiveComposer {app} onOpenPicker={openPickerSheet} onCommitComposerItem={commitComposerItem} onAddQuickExpenseRow={addQuickExpenseRow} />
      {/if}

      {#if !hideCardsOnDesktop}
        <div class="history-list">
          {#if app.state.loading}
            <div class="state-box">{app.state.statusText}</div>
          {:else if app.state.errorMsg}
            <div class="error-box">
              <div><strong>Lỗi tải dữ liệu:</strong></div>
              <div style="margin-top:4px;">{app.state.errorMsg}</div>
              <button type="button" class="retry-btn" onclick={() => app.loadData(true)}>Thử tải lại</button>
            </div>
          {:else if app.filteredItems.length === 0}
            <div class="state-box">Không tìm thấy mặt hàng phù hợp.</div>
          {:else}
            {#each visibleItems as item (item.code)}
              <ItemCard {app} {item} onOpenPicker={openPickerSheet} onFocusNext={focusNextEntryInput} />
            {/each}
            {#if remainingCount > 0}
              <div class="load-more-wrap" style="padding:12px;text-align:center;">
                <button type="button" class="mini-btn" onclick={() => (app.state.orderRenderLimit = visibleLimit + ORDER_BATCH_SIZE)}>
                  Hiện thêm {Math.min(remainingCount, ORDER_BATCH_SIZE)} mặt hàng (còn {remainingCount})
                </button>
              </div>
            {/if}
          {/if}
        </div>
      {/if}
    </section>
  {/if}
</main>

{#if !hideBottomSearch}
  <div bind:this={bottomSearchEl} class="bottom-search-bar" class:is-summary-mode={isSummary} role="search">
    <div class="bottom-search-inner">
      <div class="bottom-filter-split">
        <div class="search-wrap quick-search-bar">
          <input
            type="search"
            class="control-input bottom-search-input"
            placeholder="Tìm tên, mã hàng..."
            autocomplete="off"
            value={app.state.searchQuery}
            oninput={(e) => (app.state.searchQuery = e.currentTarget.value)}
          />
          {#if app.state.searchQuery}
            <button type="button" class="clear-search-btn" aria-label="Xóa tìm kiếm" onclick={() => (app.state.searchQuery = "")}>✕</button>
          {/if}
        </div>
        <button
          type="button"
          class="bottom-group-btn"
          class:is-filtered={app.state.itemGroupFilter && app.state.itemGroupFilter !== "ALL"}
          onclick={(e) => onOpenPicker("item_group", "", e.currentTarget)}
        >
          <span class="bottom-group-label">{app.state.itemGroupFilter && app.state.itemGroupFilter !== "ALL" ? app.state.itemGroupFilter : "Tất cả nhóm hàng"}</span>
          <span class="card-vendor-caret">▾</span>
        </button>
      </div>
    </div>
  </div>
{/if}

{#if !isSummary}
  <footer bind:this={footerEl} class="app-footer">
    <div class="footer-inner">
      <div class="draft-info">
        <button type="button" class="draft-summary-btn" onclick={openDraftsPreview}>
          Đã nhập: <strong>{app.pendingEntries.length}</strong> món
        </button>
        {#if app.pendingEntries.length > 0}
          <button type="button" class="clear-draft-btn" onclick={() => app.clearActiveDrafts()}>Xóa nháp</button>
        {/if}
        <span class="desktop-kbd-hint">
          <kbd>Alt+N</kbd> Chọn món • <kbd>Enter</kbd> Ô tiếp • <kbd>Ctrl+Enter</kbd> Gửi phiếu
        </span>
      </div>
      <button
        type="button"
        class="submit-btn"
        disabled={app.pendingEntries.length === 0 || app.state.submitting}
        onclick={() => app.submitBatch()}
      >
        {app.state.submitting ? "Đang gửi..." : isReceive ? "Gửi Phiếu Nhận Hàng" : "Gửi Phiếu Báo Hàng"}
      </button>
    </div>
  </footer>
{/if}

<PickerSheet {app} open={pickerOpen} onClose={closePickerSheet} onApplyPicked={applyPickedValue} />
<InfoModal modal={app.state.modal} onClose={app.hideModal} />
