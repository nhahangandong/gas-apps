<script lang="ts">
  import type { ActiveView, StatusFilter } from "../lib/inventoryRules";

  interface Props {
    periods: string[];
    selectedPeriod: string;
    showNewPeriod: boolean;
    newPeriodInput: string;
    filtersCollapsed: boolean;
    staffName: string;
    staffInputError: boolean;
    departments: string[];
    deptFilter: string;
    categories: string[];
    categoryFilter: string;
    activeView: ActiveView;
    statusFilter: StatusFilter;
    totalAll: number;
    totalCounted: number;
    totalUncounted: number;
    onPeriodChange: (period: string) => void;
    onToggleNewPeriod: () => void;
    onNewPeriodInput: (value: string) => void;
    onApplyNewPeriod: () => void;
    onRefresh: () => void;
    onToggleFilters: () => void;
    onViewChange: (view: ActiveView) => void;
    onStaffInput: (value: string) => void;
    onClearStaff: () => void;
    onDeptChange: (dept: string) => void;
    onCategoryChange: (category: string) => void;
    onStatusChange: (status: StatusFilter) => void;
  }

  let {
    periods,
    selectedPeriod,
    showNewPeriod,
    newPeriodInput,
    filtersCollapsed,
    staffName,
    staffInputError,
    departments,
    deptFilter,
    categories,
    categoryFilter,
    activeView,
    statusFilter,
    totalAll,
    totalCounted,
    totalUncounted,
    onPeriodChange,
    onToggleNewPeriod,
    onNewPeriodInput,
    onApplyNewPeriod,
    onRefresh,
    onToggleFilters,
    onViewChange,
    onStaffInput,
    onClearStaff,
    onDeptChange,
    onCategoryChange,
    onStatusChange,
  }: Props = $props();

  let staffInputEl = $state<HTMLInputElement | null>(null);
  let newPeriodEl = $state<HTMLInputElement | null>(null);

  export function focusStaffInput() {
    staffInputEl?.focus();
  }

  export function focusNewPeriodInput() {
    newPeriodEl?.focus();
  }
</script>

<header class="app-header">
  <div class="container">
    <div class="top-bar">
      <div class="brand-group">
        <select
          class="period-select"
          aria-label="Chọn kỳ kiểm kê"
          value={selectedPeriod}
          onchange={(e) => onPeriodChange(e.currentTarget.value)}
        >
          {#each periods as p}
            <option value={p}>{p}</option>
          {/each}
        </select>
        <button type="button" class="mini-btn" onclick={onToggleNewPeriod}>
          + Kỳ
        </button>
      </div>

      <div class="action-group">
        <button type="button" class="mini-btn" title="Làm mới dữ liệu" onclick={onRefresh}>
          ↻ Làm mới
        </button>
        <button type="button" class="mini-btn" onclick={onToggleFilters}>
          {filtersCollapsed ? "▼ Bộ lọc" : "▲ Thu gọn"}
        </button>
      </div>
    </div>

    {#if showNewPeriod}
      <div class="new-period-box">
        <span>Kỳ mới:</span>
        <input
          bind:this={newPeriodEl}
          type="text"
          maxlength="7"
          placeholder="2026-12 hoặc 12/2026"
          value={newPeriodInput}
          oninput={(e) => onNewPeriodInput(e.currentTarget.value)}
          onkeydown={(e) => {
            if (e.key === "Enter") onApplyNewPeriod();
          }}
        />
        <button type="button" class="apply-btn" onclick={onApplyNewPeriod}>
          Áp dụng
        </button>
      </div>
    {/if}

    <div class="nav-tabs" role="tablist">
      <button
        type="button"
        class="nav-tab"
        class:is-active={activeView === "count"}
        role="tab"
        aria-selected={activeView === "count"}
        onclick={() => onViewChange("count")}
      >
        Phiếu Kiểm Kê
      </button>
      <button
        type="button"
        class="nav-tab"
        class:is-active={activeView === "history"}
        role="tab"
        aria-selected={activeView === "history"}
        onclick={() => onViewChange("history")}
      >
        Tổng Hợp Kỳ
      </button>
    </div>

    {#if !filtersCollapsed}
      <div class="filters-panel">
        <div class="filters-grid">
          <div class="input-wrap">
            <input
              bind:this={staffInputEl}
              type="text"
              class="control-input has-clear"
              class:input-error={staffInputError}
              placeholder="Tên người kiểm *"
              autocomplete="name"
              value={staffName}
              oninput={(e) => onStaffInput(e.currentTarget.value)}
            />
            {#if staffName.length > 0}
              <button
                type="button"
                class="clear-search-btn"
                aria-label="Xóa tên người kiểm"
                onclick={() => {
                  onClearStaff();
                  staffInputEl?.focus();
                }}
              >
                ✕
              </button>
            {/if}
          </div>
          <select
            class="control-select"
            aria-label="Lọc bộ phận"
            value={deptFilter}
            onchange={(e) => onDeptChange(e.currentTarget.value)}
          >
            <option value="ALL">Tất cả bộ phận</option>
            {#each departments as dept}
              <option value={dept}>{dept}</option>
            {/each}
          </select>
        </div>

        <div class="filters-single">
          <select
            class="control-select"
            aria-label="Lọc nhóm chi phí"
            value={categoryFilter}
            onchange={(e) => onCategoryChange(e.currentTarget.value)}
          >
            <option value="ALL">Tất cả nhóm</option>
            {#each categories as cat}
              <option value={cat}>{cat}</option>
            {/each}
          </select>
        </div>
      </div>
    {/if}

    <div class="status-pills">
      <button
        type="button"
        class="pill-btn"
        class:is-active={statusFilter === "ALL"}
        onclick={() => onStatusChange("ALL")}
      >
        Tất cả ({totalAll})
      </button>
      <button
        type="button"
        class="pill-btn"
        class:is-active={statusFilter === "UNCOUNTED"}
        onclick={() => onStatusChange("UNCOUNTED")}
      >
        Chưa đếm ({totalUncounted})
      </button>
      <button
        type="button"
        class="pill-btn"
        class:is-active={statusFilter === "COUNTED"}
        onclick={() => onStatusChange("COUNTED")}
      >
        Đã đếm ({totalCounted})
      </button>
    </div>
  </div>
</header>
