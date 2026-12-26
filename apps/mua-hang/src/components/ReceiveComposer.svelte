<script>
  import { formatQty, formatMoney, getItemUnits, roundQty } from "../lib/store.svelte.js";

  let { app, onOpenPicker, onCommitComposerItem, onAddQuickExpenseRow } = $props();

  let qtyEl = $state(null);
  let unitEl = $state(null);
  let priceEl = $state(null);
  let totalEl = $state(null);
  let noteEl = $state(null);

  const comp = $derived(app.state.composer);
  const selectedItem = $derived(comp.itemCode ? app.state.items.find((i) => i.code === comp.itemCode) || null : null);
  const units = $derived(selectedItem ? getItemUnits(selectedItem) : []);
  const resolvedCost = $derived(app.resolveItemCostGroup(selectedItem, { costGroupCode: comp.costGroupCode }));

  const effectivePrice = $derived.by(() => {
    if (comp.unitPrice !== undefined && String(comp.unitPrice ?? "").trim() !== "") return String(comp.unitPrice);
    if (selectedItem && roundQty(selectedItem.lastUnitPrice) > 0) return String(roundQty(selectedItem.lastUnitPrice));
    return "";
  });

  const hasManualTotal = $derived.by(() => {
    const mt = parseFloat(comp.manualTotal);
    return Boolean(comp.isTotalManual) && String(comp.manualTotal ?? "").trim() !== "" && Number.isFinite(mt) && mt >= 0;
  });

  const computedTotalText = $derived.by(() => {
    if (hasManualTotal) return String(comp.manualTotal ?? "");
    const q = parseFloat(comp.qty);
    const p = parseFloat(effectivePrice);
    if (Number.isFinite(q) && q > 0 && Number.isFinite(p) && p >= 0) return String(roundQty(q * p));
    return "";
  });

  function onQtyInput(e) {
    comp.qty = e.currentTarget.value;
    const q = parseFloat(comp.qty);
    if (comp.isTotalManual) {
      const mt = parseFloat(comp.manualTotal);
      if (Number.isFinite(q) && q > 0 && Number.isFinite(mt) && mt >= 0) comp.unitPrice = String(roundQty(mt / q));
    } else {
      const p = parseFloat(comp.unitPrice !== undefined && String(comp.unitPrice).trim() !== "" ? comp.unitPrice : selectedItem?.lastUnitPrice);
      comp.manualTotal = Number.isFinite(q) && q > 0 && Number.isFinite(p) && p >= 0 ? String(roundQty(q * p)) : "";
    }
  }

  function onPriceInput(e) {
    comp.unitPrice = e.currentTarget.value;
    comp.isTotalManual = false;
    const q = parseFloat(comp.qty);
    const p = parseFloat(comp.unitPrice);
    comp.manualTotal = Number.isFinite(q) && q > 0 && Number.isFinite(p) && p >= 0 ? String(roundQty(q * p)) : "";
  }

  function onTotalInput(e) {
    const raw = e.currentTarget.value;
    const mt = parseFloat(raw);
    const valid = String(raw).trim() !== "" && Number.isFinite(mt) && mt >= 0;
    comp.manualTotal = raw;
    comp.isTotalManual = valid;
    if (valid) {
      const q = parseFloat(comp.qty);
      if (Number.isFinite(q) && q > 0) comp.unitPrice = String(roundQty(mt / q));
    }
  }

  function handleKeydown(e) {
    if (e.ctrlKey || e.metaKey) return;

    if (e.altKey && (e.key === "Enter" || String(e.key || "").toLowerCase() === "a")) {
      e.preventDefault();
      e.stopPropagation();
      onCommitComposerItem({ reopenItemPicker: false });
      return;
    }

    if (e.altKey || e.key !== "Enter") return;
    const t = e.target;
    if (!t?.classList?.contains("composer-flow-input")) return;
    e.preventDefault();
    if (t === noteEl) {
      onCommitComposerItem({ reopenItemPicker: true });
      return;
    }
    const order = [qtyEl, unitEl, priceEl, totalEl, noteEl].filter(Boolean);
    const idx = order.indexOf(t);
    if (idx >= 0 && idx + 1 < order.length && !order[idx + 1].disabled) {
      order[idx + 1].focus();
      order[idx + 1].select?.();
    } else {
      onCommitComposerItem({ reopenItemPicker: true });
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="receive-composer-card" onkeydown={handleKeydown}>
  <div class="composer-top">
    <div class="composer-title-group">
      <span class="composer-badge">Thêm dòng vào phiếu</span>
      <span class="composer-voucher-tag">{app.activeVoucherCode ? `Phiếu: ${app.activeVoucherCode}` : ""}</span>
      <span class="composer-kbd-tip">
        <kbd>Alt+N</kbd> Chọn món • <kbd>Enter</kbd> Ô tiếp • <kbd>Alt+Enter</kbd> Thêm dòng • <kbd>Ctrl+Enter</kbd> Gửi phiếu
      </span>
    </div>
    <div class="composer-top-actions">
      <button
        type="button"
        class="mini-btn composer-toggle-cards-btn"
        onclick={() => (app.state.showReceiveCardsOnDesktop = !app.state.showReceiveCardsOnDesktop)}
      >
        {app.state.showReceiveCardsOnDesktop ? "Ẩn gợi ý" : "Hiện gợi ý"}
      </button>
      <button type="button" class="mini-btn composer-add-btn" onclick={onAddQuickExpenseRow}>
        + Chi phí
      </button>
    </div>
  </div>

  <div class="composer-grid">
    <div class="composer-field composer-item-field">
      <span class="voucher-label">Chọn mặt hàng</span>
      <button
        id="composerItemPickerBtn"
        type="button"
        class="control-input composer-picker-btn"
        class:has-vendor={Boolean(selectedItem)}
        onclick={(e) => onOpenPicker("composer_item", "", e.currentTarget)}
      >
        <span class="bottom-group-label">{selectedItem ? `${selectedItem.code} - ${selectedItem.name}` : "-- Tìm & chọn mặt hàng để thêm --"}</span>
        <span class="card-vendor-caret">▾</span>
      </button>
    </div>

    <div class="composer-field">
      <label for="composerQtyInput" class="voucher-label">Số lượng</label>
      <input bind:this={qtyEl} id="composerQtyInput" type="number" step="any" min="0" inputmode="decimal" class="control-input composer-flow-input" placeholder="0" value={comp.qty} oninput={onQtyInput} />
    </div>

    <div class="composer-field">
      <label for="composerUnitSelect" class="voucher-label">ĐVT</label>
      <select
        bind:this={unitEl}
        id="composerUnitSelect"
        class="control-input composer-flow-input"
        disabled={!selectedItem}
        value={String(comp.unitIndex ?? 0)}
        onchange={(e) => (comp.unitIndex = parseInt(e.currentTarget.value, 10) || 0)}
      >
        {#if selectedItem}
          {#each units as u, idx}
            <option value={String(idx)}>{u.label}{!u.isBase ? ` (×${formatQty(u.factor)})` : ""}</option>
          {/each}
        {:else}
          <option value="">ĐVT</option>
        {/if}
      </select>
    </div>

    <div class="composer-field">
      <label for="composerPriceInput" class="voucher-label">Đơn giá</label>
      <input bind:this={priceEl} id="composerPriceInput" type="number" step="any" min="0" inputmode="decimal" class="control-input composer-flow-input" placeholder="0" value={effectivePrice} oninput={onPriceInput} />
    </div>

    <div class="composer-field">
      <label for="composerTotalInput" class="voucher-label">Thành tiền</label>
      <input
        bind:this={totalEl}
        id="composerTotalInput"
        type="number"
        step="any"
        min="0"
        inputmode="decimal"
        class="control-input composer-flow-input"
        class:is-manual-total={hasManualTotal}
        placeholder="Tự tính"
        value={computedTotalText}
        oninput={onTotalInput}
      />
    </div>

    <div class="composer-field">
      <span class="voucher-label">Nhóm chi phí</span>
      <button
        type="button"
        class="control-input composer-picker-btn"
        class:has-cost={Boolean(resolvedCost.code)}
        onclick={(e) => onOpenPicker("composer_cost", comp.itemCode || "", e.currentTarget)}
      >
        <span class="bottom-group-label">{resolvedCost.name || "Mặc định"}</span>
        <span class="card-vendor-caret">▾</span>
      </button>
    </div>

    <div class="composer-field composer-note-field">
      <label for="composerNoteInput" class="voucher-label">Ghi chú / Diễn giải</label>
      <input bind:this={noteEl} id="composerNoteInput" type="text" class="control-input composer-flow-input" placeholder="Ghi chú dòng hàng (Enter để thêm nhanh, Alt+Enter thêm vào phiếu)..." value={comp.note} oninput={(e) => (comp.note = e.currentTarget.value)} />
    </div>

    <div class="composer-actions">
      <label class="expense-check-label">
        <input type="checkbox" checked={Boolean(comp.isExpense)} onchange={(e) => (comp.isExpense = e.currentTarget.checked)} />
        <span>Chi phí</span>
      </label>
      <button type="button" class="submit-btn composer-commit-btn" onclick={() => onCommitComposerItem({ reopenItemPicker: false })}>
        + Thêm vào phiếu
      </button>
    </div>
  </div>

  <div class="voucher-lines-section">
    <div class="voucher-lines-header">
      <span class="voucher-lines-title">Danh sách dòng trong phiếu (<strong>{app.pendingEntries.length}</strong>)</span>
      <span class="voucher-lines-total">Tổng phiếu: <strong>{formatMoney(app.voucherGrandTotal)}</strong></span>
    </div>
    <div class="voucher-lines-container">
      {#if app.pendingEntries.length === 0}
        <div class="voucher-lines-empty">Chưa có dòng nào trong phiếu. Chọn mặt hàng ở trên và nhấn + Thêm vào phiếu.</div>
      {:else}
        {#each app.pendingEntries as entry (entry.code + "::" + entry.mode)}
          {@const isAdjust = entry.mode === "adjust"}
          {@const badgeClass = isAdjust ? "badge-info" : entry.isExpense ? "badge-warn" : "badge-done"}
          {@const typeLabel = isAdjust ? "Cân báo" : entry.isExpense ? "Chi phí" : "Nhận hàng"}
          <div class="voucher-line-row">
            <div class="voucher-line-main">
              <div class="voucher-line-top">
                <span class="code-badge">{entry.code}</span>
                <span class={badgeClass}>{typeLabel}</span>
                <span class="voucher-line-name">{entry.name}</span>
              </div>
              <div class="voucher-line-sub">
                {[
                  `${isAdjust && entry.qty > 0 ? "+" : ""}${formatQty(entry.qty)} ${entry.unitLabel || entry.baseUnit || ""}`,
                  !isAdjust && entry.unitPrice > 0 ? `ĐG: ${formatMoney(entry.unitPrice)}` : "",
                  !isAdjust && entry.lineTotal > 0 ? `TT: ${formatMoney(entry.lineTotal)}` : "",
                  entry.supplierName ? `NCC: ${entry.supplierName}` : "",
                  entry.costGroupName ? `CP: ${entry.costGroupName}` : "",
                  entry.note
                ].filter(Boolean).join(" • ")}
              </div>
            </div>
            <button type="button" class="voucher-line-remove" title="Xóa dòng khỏi phiếu" onclick={() => app.removeDraftLine(entry.code, entry.mode || "receive")}>✕</button>
          </div>
        {/each}
      {/if}
    </div>
  </div>
</div>
