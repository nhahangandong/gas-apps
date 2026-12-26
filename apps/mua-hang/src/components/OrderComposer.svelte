<script>
  import { formatQty, getItemUnits } from "../lib/store.svelte.js";

  let { app, onOpenPicker, onCommitOrderItem } = $props();

  let qtyEl = $state(null);
  let unitEl = $state(null);
  let noteEl = $state(null);

  const selectedItem = $derived(
    app.state.orderComposer.itemCode
      ? app.state.items.find((i) => i.code === app.state.orderComposer.itemCode) || null
      : null
  );
  const units = $derived(selectedItem ? getItemUnits(selectedItem) : []);

  function handleKeydown(e) {
    if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (!t?.classList?.contains("order-composer-flow-input")) return;
    e.preventDefault();
    if (t === noteEl) {
      onCommitOrderItem({ reopenItemPicker: true });
      return;
    }
    const order = [qtyEl, unitEl, noteEl].filter(Boolean);
    const idx = order.indexOf(t);
    if (idx >= 0 && idx + 1 < order.length && !order[idx + 1].disabled) {
      order[idx + 1].focus();
      order[idx + 1].select?.();
    } else {
      onCommitOrderItem({ reopenItemPicker: true });
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="receive-composer-card" onkeydown={handleKeydown}>
  <div class="composer-top">
    <div class="composer-title-group">
      <span class="composer-badge">Thêm dòng báo hàng</span>
      <span class="composer-voucher-tag">{app.activeOrderVoucherCode ? `Phiếu báo: ${app.activeOrderVoucherCode}` : ""}</span>
      <span class="composer-kbd-tip">
        <kbd>Alt+N</kbd> Chọn món • <kbd>Enter</kbd> Ô tiếp / Thêm dòng • <kbd>Ctrl+Enter</kbd> Gửi phiếu
      </span>
    </div>
    <div class="composer-top-actions">
      <button
        type="button"
        class="mini-btn composer-toggle-cards-btn"
        onclick={() => {
          app.state.showOrderCardsOnDesktop = !app.state.showOrderCardsOnDesktop;
          if (app.state.showOrderCardsOnDesktop) app.state.orderRenderLimit = 40;
        }}
      >
        {app.state.showOrderCardsOnDesktop ? "Ẩn danh sách mặt hàng" : "Hiện danh sách mặt hàng"}
      </button>
    </div>
  </div>

  <div class="composer-grid">
    <div class="composer-field composer-item-field">
      <span class="voucher-label">Chọn mặt hàng</span>
      <button
        id="orderComposerItemPickerBtn"
        type="button"
        class="control-input composer-picker-btn"
        class:has-vendor={Boolean(selectedItem)}
        onclick={(e) => onOpenPicker("order_item", "", e.currentTarget)}
      >
        <span class="bottom-group-label">{selectedItem ? `${selectedItem.code} - ${selectedItem.name}` : "-- Tìm & chọn mặt hàng cần báo --"}</span>
        <span class="card-vendor-caret">▾</span>
      </button>
    </div>

    <div class="composer-field">
      <label for="orderComposerQtyInput" class="voucher-label">Số lượng</label>
      <input
        bind:this={qtyEl}
        id="orderComposerQtyInput"
        type="number"
        step="any"
        min="0"
        inputmode="decimal"
        class="control-input order-composer-flow-input"
        placeholder="0"
        value={app.state.orderComposer.qty}
        oninput={(e) => (app.state.orderComposer.qty = e.currentTarget.value)}
      />
    </div>

    <div class="composer-field">
      <label for="orderComposerUnitSelect" class="voucher-label">ĐVT</label>
      <select
        bind:this={unitEl}
        id="orderComposerUnitSelect"
        class="control-input order-composer-flow-input"
        disabled={!selectedItem}
        value={String(app.state.orderComposer.unitIndex ?? 0)}
        onchange={(e) => (app.state.orderComposer.unitIndex = parseInt(e.currentTarget.value, 10) || 0)}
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

    <div class="composer-field composer-note-field">
      <label for="orderComposerNoteInput" class="voucher-label">Ghi chú báo hàng</label>
      <input
        bind:this={noteEl}
        id="orderComposerNoteInput"
        type="text"
        class="control-input order-composer-flow-input"
        placeholder="Ghi chú thêm cho món báo (Enter để thêm nhanh)..."
        value={app.state.orderComposer.note}
        oninput={(e) => (app.state.orderComposer.note = e.currentTarget.value)}
      />
    </div>

    <div class="composer-actions">
      <button type="button" class="submit-btn composer-commit-btn" onclick={() => onCommitOrderItem({ reopenItemPicker: false })}>
        + Thêm vào báo hàng
      </button>
    </div>
  </div>

  <div class="voucher-lines-section">
    <div class="voucher-lines-header">
      <span class="voucher-lines-title">
        Danh sách dòng báo hàng (<strong>{app.pendingEntries.length}</strong>)
      </span>
    </div>
    <div class="voucher-lines-container">
      {#if app.pendingEntries.length === 0}
        <div class="voucher-lines-empty">Chưa có dòng báo hàng nào. Chọn mặt hàng ở trên hoặc bấm Hiện danh sách mặt hàng.</div>
      {:else}
        {#each app.pendingEntries as entry (entry.code + "::" + entry.mode)}
          <div class="voucher-line-row">
            <div class="voucher-line-main">
              <div class="voucher-line-top">
                <span class="code-badge">{entry.code}</span>
                <span class="badge-info">Báo hàng</span>
                <span class="voucher-line-name">{entry.name}</span>
              </div>
              <div class="voucher-line-sub">
                {[
                  `${formatQty(entry.qty)} ${entry.unitLabel || entry.baseUnit || ""}`,
                  entry.warehouse,
                  entry.note
                ].filter(Boolean).join(" • ")}
              </div>
            </div>
            <button
              type="button"
              class="voucher-line-remove"
              title="Xóa dòng báo hàng"
              onclick={() => app.removeDraftLine(entry.code, "order")}
            >✕</button>
          </div>
        {/each}
      {/if}
    </div>
  </div>
</div>
