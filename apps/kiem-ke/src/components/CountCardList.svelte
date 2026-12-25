<script lang="ts">
  import { tick } from "svelte";
  import type { InventoryItem } from "../lib/gasClient";
  import {
    computeDraftCalc,
    formatQty,
    type DraftMap,
  } from "../lib/inventoryRules";

  interface Props {
    loading: boolean;
    statusText: string;
    errorMsg: string;
    items: InventoryItem[];
    drafts: DraftMap;
    selectedCode: string;
    lastLocation: string;
    focusQtySignal: number;
    focusLocationSignal: number;
    onRetry: () => void;
    onSelectItem: (code: string) => void;
    onQtyChange: (code: string, qty: string) => void;
    onUnitChange: (code: string, unitIndex: number) => void;
    onModeChange: (code: string, mode: "add" | "overwrite") => void;
    onLocationChange: (code: string, location: string) => void;
    onQtyEnter: (code: string) => void;
    onLocationEnter: (code: string) => void;
  }

  let {
    loading,
    statusText,
    errorMsg,
    items,
    drafts,
    selectedCode,
    lastLocation,
    focusQtySignal,
    focusLocationSignal,
    onRetry,
    onSelectItem,
    onQtyChange,
    onUnitChange,
    onModeChange,
    onLocationChange,
    onQtyEnter,
    onLocationEnter,
  }: Props = $props();

  let qtyInputRefs = $state<Record<string, HTMLInputElement | null>>({});
  let locationInputRefs = $state<Record<string, HTMLInputElement | null>>({});
  let lastQtySignal = 0;
  let lastLocSignal = 0;

  $effect(() => {
    if (focusQtySignal !== lastQtySignal) {
      lastQtySignal = focusQtySignal;
      if (focusQtySignal > 0 && selectedCode) {
        tick().then(() => {
          const input = qtyInputRefs[selectedCode];
          input?.scrollIntoView({ block: "nearest", behavior: "smooth" });
          input?.focus();
          input?.select();
        });
      }
    }
  });

  $effect(() => {
    if (focusLocationSignal !== lastLocSignal) {
      lastLocSignal = focusLocationSignal;
      if (focusLocationSignal > 0 && selectedCode) {
        tick().then(() => {
          const input = locationInputRefs[selectedCode];
          input?.scrollIntoView({ block: "nearest", behavior: "smooth" });
          input?.focus();
          input?.select();
        });
      }
    }
  });
</script>

<div id="listContainer">
  {#if loading}
    <div class="state-box">{statusText}</div>
  {:else if errorMsg}
    <div class="error-box">
      <div><strong>Lỗi tải dữ liệu:</strong></div>
      <div style="margin-top:4px;">{errorMsg}</div>
      <button type="button" class="retry-btn" onclick={onRetry}>Thử tải lại</button>
    </div>
  {:else if items.length === 0}
    <div class="state-box">
      Chưa có mặt hàng nào trong phiếu. Dùng ô tìm kiếm ở trên (Tab/Shift+Tab, Enter) để chọn mặt hàng cần kiểm.
    </div>
  {:else}
    {#each items as item (item.code)}
      {@const draft = drafts[item.code] || {
        qty: "",
        mode: "add",
        unitIndex: 0,
        locationNote: lastLocation,
      }}
      {@const calc = computeDraftCalc(item, draft)}
      {@const baseUnitLabel = calc.baseUnit || "-"}
      {@const isSelected = item.code === selectedCode}
      <article
        class="item-card"
        class:drafted={calc.hasDraft}
        style={isSelected ? "border-color: var(--primary); box-shadow: 0 0 0 1px var(--primary), var(--shadow);" : ""}
        onclick={() => onSelectItem(item.code)}
      >
        <div class="item-main">
          <div class="item-meta">
            <div class="badges">
              <span class="code-badge">{item.code}</span>
              <span class="cat-text">{item.category}</span>
              {#if item.isCounted}
                <span class="counted-badge">
                  Đã đếm: {formatQty(item.countedQty)} {baseUnitLabel}
                </span>
              {:else}
                <span class="uncounted-badge">Chưa đếm</span>
              {/if}
            </div>
            <div class="item-name">{item.name}</div>
            <div class="item-sub">
              {item.department || "Chưa phân bộ phận"} • ĐVT chuẩn:
              <strong>{baseUnitLabel}</strong>
            </div>
            <div style="margin-top: 6px;" onclick={(e) => e.stopPropagation()}>
              <input
                bind:this={locationInputRefs[item.code]}
                type="text"
                class="control-input"
                style="height: 28px; font-size: 11.5px;"
                placeholder="Vị trí đếm (vd: Tủ mát 1, Kệ A2...)"
                value={draft.locationNote ?? lastLocation}
                onfocus={() => onSelectItem(item.code)}
                oninput={(e) => onLocationChange(item.code, e.currentTarget.value)}
                onkeydown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
                    e.preventDefault();
                    onLocationEnter(item.code);
                  }
                }}
              />
            </div>
          </div>

          <div class="qty-box" onclick={(e) => e.stopPropagation()}>
            <input
              bind:this={qtyInputRefs[item.code]}
              type="number"
              step="any"
              min="0"
              inputmode="decimal"
              placeholder="0"
              class="qty-input"
              value={draft.qty}
              onfocus={() => onSelectItem(item.code)}
              oninput={(e) => onQtyChange(item.code, e.currentTarget.value)}
              onkeydown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
                  e.preventDefault();
                  onQtyEnter(item.code);
                }
              }}
            />
            {#if calc.units.length > 1}
              <select
                class="unit-select"
                value={String(Number(draft.unitIndex || 0))}
                onchange={(e) =>
                  onUnitChange(item.code, Number.parseInt(e.currentTarget.value, 10) || 0)
                }
              >
                {#each calc.units as u, idx}
                  <option value={String(idx)}>
                    {u.label}{Number(u.factor) !== 1 ? ` (×${u.factor})` : ""}
                  </option>
                {/each}
              </select>
            {:else}
              <div class="unit-hint">ĐVT chuẩn: <strong>{baseUnitLabel}</strong></div>
            {/if}
            {#if calc.showConvert}
              <div class="convert-hint">
                Quy đổi: {formatQty(calc.convertedQty)} {baseUnitLabel}
              </div>
            {/if}
          </div>
        </div>

        {#if item.isCounted}
          <div class="mode-bar" onclick={(e) => e.stopPropagation()}>
            <span class="mode-label">Trùng mã trong kỳ:</span>
            <div class="mode-options">
              <label>
                <input
                  type="radio"
                  name={`mode_${item.code}`}
                  value="add"
                  checked={draft.mode !== "overwrite"}
                  onchange={() => onModeChange(item.code, "add")}
                />
                <span>Cộng (+{formatQty(item.countedQty)})</span>
              </label>
              <label style="color: var(--rose-text); font-weight: 600;">
                <input
                  type="radio"
                  name={`mode_${item.code}`}
                  value="overwrite"
                  checked={draft.mode === "overwrite"}
                  onchange={() => onModeChange(item.code, "overwrite")}
                />
                <span>Ghi đè</span>
              </label>
            </div>
          </div>
        {/if}
      </article>
    {/each}
  {/if}
</div>
