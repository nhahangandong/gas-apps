<script>
  import { formatQty, formatMoney, roundQty, getItemCategoryName } from "../lib/store.svelte.js";

  let { app } = $props();

  const stats = $derived.by(() => {
    let orderItemsCount = 0;
    let receiveItemsCount = 0;
    let totalReceiveValue = 0;
    for (const i of app.summaryItems) {
      if (roundQty(i.orderedBaseQty) > 0) orderItemsCount += 1;
      if (roundQty(i.receivedBaseQty) > 0) receiveItemsCount += 1;
      totalReceiveValue += Number(i.receivedValue) || 0;
    }
    return { orderItemsCount, receiveItemsCount, totalReceiveValue };
  });
</script>

<section class="view-section">
  <div class="summary-grid">
    <div class="stat-card">
      <div class="stat-label">Ngày chọn</div>
      <div class="stat-value">{app.state.date || "-"}</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Báo hàng</div>
      <div class="stat-value">{stats.orderItemsCount} món</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Nhận hàng</div>
      <div class="stat-value">{stats.receiveItemsCount} món</div>
    </div>
  </div>
  <div class="stat-card stat-card-wide">
    <div class="stat-label">Tổng giá trị nhận trong ngày</div>
    <div class="stat-value">{formatMoney(stats.totalReceiveValue)} đ</div>
  </div>

  <div class="history-list">
    {#if app.state.loading}
      <div class="state-box">{app.state.statusText}</div>
    {:else if app.summaryItems.length === 0}
      <div class="state-box">Không có mặt hàng phát sinh báo/nhận phù hợp với tìm kiếm.</div>
    {:else}
      {#each app.summaryItems as item (item.code)}
        {@const ordered = roundQty(item.orderedBaseQty)}
        {@const received = roundQty(item.receivedBaseQty)}
        {@const pending = roundQty(item.pendingOrderQty)}
        {@const recVal = Number(item.receivedValue) || 0}
        {@const lastPrice = Number(item.lastUnitPrice) || 0}
        {@const diff = roundQty(received - ordered)}
        <div class="item-card history-row">
          <div class="badges">
            <span class="code-badge">{item.code}</span>
            <span class="cat-text">{getItemCategoryName(item)}</span>
            {#if received > 0 && diff >= 0}<span class="badge-done">Đã nhận đủ</span>
            {:else if received > 0}<span class="badge-warn">Nhận một phần</span>
            {:else if pending > 0}<span class="badge-warn">Chờ nhận</span>
            {:else if ordered > 0}<span class="badge-warn">Chưa nhận</span>
            {:else}<span class="badge-muted">Có tồn báo</span>{/if}
          </div>
          <div class="item-name">{item.name}</div>
          <div class="summary-row-grid">
            <div class="summary-cell"><span>Báo ngày</span><strong>{formatQty(ordered)} {item.baseUnit}</strong></div>
            <div class="summary-cell"><span>Nhận tương ứng</span><strong>{formatQty(received)} {item.baseUnit}</strong></div>
            <div class="summary-cell">
              <span>Chênh lệch</span>
              <strong class:text-danger={diff < 0} class:text-primary={diff > 0} class:text-muted={diff === 0}>
                {diff > 0 ? "+" : ""}{formatQty(diff)} {item.baseUnit}
              </strong>
            </div>
          </div>
          {#if recVal > 0 || lastPrice > 0}
            <div class="summary-value-line">
              <span>{lastPrice > 0 ? `Đơn giá gần nhất: ${formatMoney(lastPrice)} đ` : ""}</span>
              <strong>{recVal > 0 ? `GT nhận: ${formatMoney(recVal)} đ` : ""}</strong>
            </div>
          {/if}
        </div>
      {/each}
    {/if}
  </div>
</section>
