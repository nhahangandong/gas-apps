<script lang="ts">
  import type { InventoryItem } from "../lib/gasClient";
  import { formatQty, getItemBaseUnit } from "../lib/inventoryRules";

  interface Props {
    loading: boolean;
    statusText: string;
    selectedPeriod: string;
    totalAll: number;
    totalCounted: number;
    countedItems: InventoryItem[];
  }

  let {
    loading,
    statusText,
    selectedPeriod,
    totalAll,
    totalCounted,
    countedItems,
  }: Props = $props();

  const totalUncounted = $derived(Math.max(0, totalAll - totalCounted));
</script>

<section class="view-section">
  <div class="summary-grid">
    <div class="stat-card">
      <div class="stat-label">Kỳ đang xem</div>
      <div class="stat-value">{selectedPeriod || "-"}</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Đã kiểm kê</div>
      <div class="stat-value">{totalCounted}</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Chưa kiểm kê</div>
      <div class="stat-value">{totalUncounted}</div>
    </div>
  </div>

  <div class="history-list">
    {#if loading}
      <div class="state-box">{statusText}</div>
    {:else if countedItems.length === 0}
      <div class="state-box">Chưa có mặt hàng nào được ghi nhận trong kỳ này.</div>
    {:else}
      {#each countedItems as item (item.code)}
        <div class="item-card history-row">
          <div class="item-meta">
            <div class="badges">
              <span class="code-badge">{item.code}</span>
              <span class="cat-text">{item.category}</span>
              <span class="item-sub">{item.department || ""}</span>
            </div>
            <div class="item-name">{item.name}</div>
          </div>
          <div class="history-qty">
            {formatQty(item.countedQty)} <span>{getItemBaseUnit(item)}</span>
          </div>
        </div>
      {/each}
    {/if}
  </div>
</section>
