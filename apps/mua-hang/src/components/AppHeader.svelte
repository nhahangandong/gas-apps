<script>
  import { getTodayISO, addDaysISO, buildDefaultVoucherCode, buildDefaultOrderVoucherCode, buildVendorShortTitle } from "../lib/store.svelte.js";

  let {
    app,
    onOpenPicker,
    onScrollTop
  } = $props();

  const isOrder = $derived(app.state.activeMode === "ORDER");
  const isReceive = $derived(app.state.activeMode === "RECEIVE");
  const isSummary = $derived(app.state.activeMode === "SUMMARY");
  const headerVendor = $derived(app.getHeaderDefaultVendor());

  function handleDateChange(e) {
    if (!e.currentTarget.value) return;
    app.state.date = e.currentTarget.value;
    app.state.voucherCode = "";
    app.state.orderVoucherCode = "";
    app.loadData(false);
    onScrollTop?.();
  }

  function setToday() {
    app.state.date = getTodayISO();
    app.state.voucherCode = "";
    app.state.orderVoucherCode = "";
    app.loadData(false);
    onScrollTop?.();
  }

  function setTomorrow() {
    app.state.date = addDaysISO(getTodayISO(), 1);
    app.state.voucherCode = "";
    app.state.orderVoucherCode = "";
    app.loadData(false);
    onScrollTop?.();
  }

  function switchTab(mode) {
    app.state.activeMode = mode;
    app.state.statusFilter = "ALL";
    if (mode !== "RECEIVE") app.state.quickFilter = "ALL";
    onScrollTop?.();
  }

  function regenVoucher() {
    const seq = Math.max(1, parseInt(app.state.nextSequence, 10) || 1);
    if (app.state.activeMode === "ORDER") {
      const code = buildDefaultOrderVoucherCode(app.state.date, seq);
      app.state.orderVoucherCode = code;
      app.state.suggestedOrderVoucherCode = code;
    } else {
      const code = buildDefaultVoucherCode(app.state.date, seq);
      app.state.voucherCode = code;
      app.state.suggestedVoucherCode = code;
    }
    app.state.voucherDate = app.state.date;
  }
</script>

<header class="app-header">
  <div class="container">
    <div class="top-bar">
      <div class="brand-group">
        <input
          type="date"
          class="date-input"
          aria-label="Chọn ngày"
          value={app.state.date}
          onchange={handleDateChange}
        />
        <button type="button" class="mini-btn" onclick={setToday}>Hôm nay</button>
        <button type="button" class="mini-btn" onclick={setTomorrow}>Ngày mai</button>
      </div>
      <div class="action-group">
        <button
          type="button"
          class="mini-btn refresh-btn"
          aria-label="Làm mới dữ liệu"
          onclick={() => app.loadData(true)}
        >↻</button>
      </div>
    </div>

    <nav class="nav-tabs" role="tablist" aria-label="Chế độ thao tác">
      <button
        type="button"
        role="tab"
        aria-selected={isOrder}
        class="nav-tab"
        class:is-active={isOrder}
        onclick={() => switchTab("ORDER")}
      >Báo Hàng</button>
      <button
        type="button"
        role="tab"
        aria-selected={isReceive}
        class="nav-tab"
        class:is-active={isReceive}
        onclick={() => switchTab("RECEIVE")}
      >Nhận Hàng</button>
      <button
        type="button"
        role="tab"
        aria-selected={isSummary}
        class="nav-tab"
        class:is-active={isSummary}
        onclick={() => switchTab("SUMMARY")}
      >Tổng Hợp Ngày</button>
    </nav>

    {#if isReceive}
      <div class="receive-setup-bar">
        <div class="voucher-header-grid">
          <div class="voucher-field">
            <label for="voucherCodeInput" class="voucher-label">Mã phiếu</label>
            <div class="voucher-code-row">
              <input
                id="voucherCodeInput"
                type="text"
                class="control-input voucher-code-input"
                placeholder="MH2026121701"
                value={app.activeVoucherCode}
                oninput={(e) => { app.state.voucherCode = String(e.currentTarget.value || "").trim().toUpperCase(); }}
              />
              <button type="button" class="mini-btn" title="Cấp lại mã phiếu theo ngày" onclick={regenVoucher}>
                Cấp mã
              </button>
            </div>
          </div>

          <div class="voucher-field">
            <label for="staffNameInput" class="voucher-label">Người nhận</label>
            <div class="input-wrap">
              <input
                id="staffNameInput"
                type="text"
                class="control-input has-clear"
                placeholder="Tên người nhận hàng..."
                autocomplete="name"
                value={app.state.staffName}
                oninput={(e) => app.setStaffName(e.currentTarget.value)}
              />
              {#if app.state.staffName}
                <button type="button" class="clear-search-btn" aria-label="Xóa tên người nhận hàng" onclick={() => app.setStaffName("")}>✕</button>
              {/if}
            </div>
          </div>

          <div class="voucher-field">
            <span class="voucher-label">NCC mặc định</span>
            <button
              type="button"
              class="control-input voucher-vendor-btn"
              class:has-vendor={Boolean(headerVendor)}
              title="Chọn NCC mặc định (Alt+V)"
              onclick={(e) => onOpenPicker("header_vendor", "", e.currentTarget)}
            >
              <span class="bottom-group-label">{headerVendor ? buildVendorShortTitle(headerVendor) : "Tất cả / Chọn từng dòng"}</span>
              <span class="card-vendor-caret">▾</span>
            </button>
          </div>
        </div>
      </div>
    {:else if isOrder}
      <div class="order-staff-bar">
        <div class="input-wrap">
          <input
            id="orderStaffInput"
            type="text"
            class="control-input has-clear"
            placeholder="Tên người báo hàng..."
            autocomplete="name"
            value={app.state.staffName}
            oninput={(e) => app.setStaffName(e.currentTarget.value)}
          />
          {#if app.state.staffName}
            <button type="button" class="clear-search-btn" aria-label="Xóa tên người báo hàng" onclick={() => app.setStaffName("")}>✕</button>
          {/if}
        </div>
      </div>
    {/if}

    {#if !isSummary}
      <div class="status-pills">
        <button type="button" class="pill-btn" class:is-active={app.state.statusFilter === "ALL"} onclick={() => (app.state.statusFilter = "ALL")}>
          Tất cả ({app.statusCounts.allCount})
        </button>
        <button type="button" class="pill-btn" class:is-active={app.state.statusFilter === "PENDING"} onclick={() => (app.state.statusFilter = "PENDING")}>
          Đang nhập ({app.statusCounts.pendingCount})
        </button>
        <button type="button" class="pill-btn" class:is-active={app.state.statusFilter === "DONE"} onclick={() => (app.state.statusFilter = "DONE")}>
          {isReceive ? "Đã nhận" : "Đã báo"} ({app.statusCounts.doneCount})
        </button>
      </div>

      {#if isReceive}
        <div class="quick-filter-row">
          <button type="button" class="quick-chip" class:is-active={app.state.quickFilter === "ALL"} onclick={() => (app.state.quickFilter = "ALL")}>Tất cả</button>
          <button type="button" class="quick-chip" class:is-active={app.state.quickFilter === "HAS_ORDER"} onclick={() => (app.state.quickFilter = "HAS_ORDER")}>Có báo/Tồn</button>
          <button type="button" class="quick-chip" class:is-active={app.state.quickFilter === "PENDING_ONLY"} onclick={() => (app.state.quickFilter = "PENDING_ONLY")}>Tồn chưa nhận</button>
        </div>
      {/if}
    {/if}
  </div>
</header>
