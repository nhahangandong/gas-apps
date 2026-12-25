<script lang="ts">
  import { onMount, tick } from "svelte";
  import "./app.css";
  import InventoryHeader from "./components/InventoryHeader.svelte";
  import ItemSearchPicker from "./components/ItemSearchPicker.svelte";
  import CountCardList from "./components/CountCardList.svelte";
  import HistoryView from "./components/HistoryView.svelte";
  import ConfirmModal from "./components/ConfirmModal.svelte";
  import {
    callGas,
    type InventoryDataResponse,
    type InventoryItem,
    type SubmitInventoryResult,
  } from "./lib/gasClient";
  import {
    buildPendingEntries,
    formatQty,
    getAvailableCategories,
    getFilteredItems,
    getScopeItems,
    normalizePeriodInput,
    resolveCategoryFilter,
    type ActiveView,
    type DraftMap,
    type StatusFilter,
  } from "./lib/inventoryRules";
  import {
    loadLastLocation,
    loadStaffName,
    saveLastLocation,
    saveStaffName,
  } from "./lib/storage";

  let activeView = $state<ActiveView>("count");
  let inventory = $state<InventoryDataResponse | null>(null);
  let loading = $state(true);
  let statusText = $state("Đang đồng bộ danh mục từ Google Sheets...");
  let errorMsg = $state("");

  let staffName = $state("");
  let staffInputError = $state(false);
  let lastLocation = $state("");
  let selectedPeriod = $state("");
  let customPeriods = $state<string[]>([]);
  let showNewPeriod = $state(false);
  let newPeriodInput = $state("");
  let filtersCollapsed = $state(false);

  let deptFilter = $state("ALL");
  let categoryFilter = $state("ALL");
  let searchQuery = $state("");
  let statusFilter = $state<StatusFilter>("ALL");
  let drafts = $state<DraftMap>({});
  let selectedCode = $state("");
  let focusQtySignal = $state(0);
  let focusLocationSignal = $state(0);
  let submitting = $state(false);

  let modalState = $state({
    open: false,
    title: "",
    body: "",
    detail: "",
  });

  let headerRef = $state<InventoryHeader | null>(null);
  let pickerInputEl = $state<HTMLInputElement | null>(null);

  let lastScrollY = 0;
  let autoCollapsedByScroll = false;
  let ignoreScrollUntil = 0;

  const allItems = $derived(inventory?.items ?? []);
  const departments = $derived(inventory?.departments ?? []);

  const periods = $derived.by(() => {
    const set = new Set<string>([
      ...(inventory?.periods ?? []),
      ...customPeriods,
      ...(selectedPeriod ? [selectedPeriod] : []),
    ]);
    return Array.from(set).sort();
  });

  const categories = $derived(getAvailableCategories(allItems, deptFilter));
  const scopeItems = $derived(
    getScopeItems(allItems, deptFilter, categoryFilter, ""),
  );
  const pickerCandidates = $derived(
    getFilteredItems(allItems, deptFilter, categoryFilter, "", statusFilter),
  );
  const activeCountItems = $derived.by(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of allItems) {
      if (Object.prototype.hasOwnProperty.call(drafts, item.code) || item.code === selectedCode) {
        map.set(item.code, item);
      }
    }
    return Array.from(map.values());
  });
  const countedHistoryItems = $derived(
    getFilteredItems(allItems, deptFilter, categoryFilter, searchQuery, "COUNTED"),
  );
  const pendingEntries = $derived(buildPendingEntries(drafts, allItems, deptFilter));

  const totalAll = $derived(scopeItems.length);
  const totalCounted = $derived(scopeItems.filter((i) => i.isCounted).length);
  const totalUncounted = $derived(totalAll - totalCounted);

  function showModal(title: string, body: string, detail = "") {
    modalState = { open: true, title, body, detail };
  }

  function hideModal() {
    modalState = { ...modalState, open: false };
  }

  function isTypingElement(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    if (target.closest("input, textarea, select, [contenteditable='true']")) {
      return true;
    }
    return Boolean((target as HTMLElement).isContentEditable);
  }

  function focusPickerSearch() {
    if (!pickerInputEl) return;
    pickerInputEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    pickerInputEl.focus({ preventScroll: true });
    if (pickerInputEl.value) pickerInputEl.select();
  }

  async function loadInventory(targetPeriod: string, forceRefresh: boolean) {
    loading = true;
    errorMsg = "";
    statusText = forceRefresh
      ? "Đang làm mới dữ liệu từ Google Sheets..."
      : "Đang đồng bộ danh mục từ Google Sheets...";

    try {
      const periodArg = targetPeriod || selectedPeriod || "";
      const res = await callGas<InventoryDataResponse>(
        "getInventoryData",
        [periodArg, Boolean(forceRefresh)],
        2,
        1200,
        (attempt) => {
          statusText = `Máy chủ đang bận, tự động thử lại lần ${attempt}...`;
        },
      );

      if (!res || res.ok === false) {
        errorMsg = res?.error || "Dữ liệu trả về không hợp lệ.";
      } else {
        inventory = res;
        selectedPeriod = res.period || periodArg;
        categoryFilter = resolveCategoryFilter(res.items ?? [], deptFilter, categoryFilter);
      }
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : String(err);
    } finally {
      loading = false;
    }
  }

  async function applyNewPeriod() {
    const norm = normalizePeriodInput(newPeriodInput);
    if (!norm) {
      showModal(
        "Định dạng kỳ chưa đúng",
        "Vui lòng nhập kỳ theo định dạng YYYY-MM (ví dụ: 2026-12 hoặc 12/2026).",
      );
      return;
    }
    if (!customPeriods.includes(norm)) {
      customPeriods = [...customPeriods, norm];
    }
    showNewPeriod = false;
    newPeriodInput = "";
    drafts = {};
    selectedCode = "";
    selectedPeriod = norm;
    await loadInventory(norm, false);
  }

  function openDraftsPreviewModal() {
    if (pendingEntries.length === 0) {
      showModal(
        "Danh sách nháp kiểm kê",
        `Chưa có mặt hàng nào được nhập số lượng cho kỳ ${selectedPeriod || "hiện tại"}.`,
      );
      return;
    }

    const lines = pendingEntries.map((e, idx) => {
      const unitPart = `${formatQty(e.qty)} ${e.unitLabel || e.baseUnit} (×${formatQty(e.factor)})`;
      const convPart =
        e.factor !== 1 && e.baseUnit
          ? ` → ${formatQty(e.convertedQty)} ${e.baseUnit}`
          : ` [${e.baseUnit || "-"}]`;
      const locPart = e.locationNote ? ` @ ${e.locationNote}` : "";
      const modePart = e.mode === "overwrite" ? " [Ghi đè]" : "";
      return `${idx + 1}. ${e.name} (${e.code}): ${unitPart}${convPart}${locPart}${modePart}`;
    });

    showModal(
      `Món nháp kiểm kê (${pendingEntries.length} món)`,
      `Kỳ kiểm kê: ${selectedPeriod || "-"}`,
      lines.join("\n"),
    );
  }

  async function handleSubmit() {
    if (pendingEntries.length === 0 || submitting) return;

    const cleanStaff = staffName.trim();
    if (!cleanStaff) {
      autoCollapsedByScroll = false;
      ignoreScrollUntil = Date.now() + 350;
      filtersCollapsed = false;
      staffInputError = true;
      await tick();
      headerRef?.focusStaffInput();
      showModal(
        "Thiếu thông tin",
        "Vui lòng nhập Tên người kiểm kê trước khi gửi phiếu.",
      );
      return;
    }

    staffInputError = false;
    staffName = cleanStaff;
    saveStaffName(cleanStaff);

    submitting = true;
    try {
      const res = await callGas<SubmitInventoryResult>("submitInventoryBatch", [
        {
          period: selectedPeriod,
          staffName: cleanStaff,
          areaNote: deptFilter !== "ALL" ? deptFilter : "",
          entries: pendingEntries,
        },
      ]);

      if (res?.success) {
        const preview = pendingEntries
          .slice(0, 8)
          .map(
            (e) =>
              `• ${e.name}: ${formatQty(e.qty)} ${e.unitLabel} (×${formatQty(e.factor)}) → ${formatQty(e.convertedQty)} ${e.baseUnit}${e.locationNote ? ` @ ${e.locationNote}` : ""} (${e.mode === "overwrite" ? "Ghi đè" : "Cộng thêm"})`,
          )
          .join("\n");
        const extra =
          pendingEntries.length > 8
            ? `\n...và ${pendingEntries.length - 8} mặt hàng khác`
            : "";

        showModal(
          "Ghi nhận kiểm kê thành công",
          `Đã lưu ${pendingEntries.length} mặt hàng vào kỳ ${selectedPeriod}.`,
          `Người kiểm: ${cleanStaff}\n${preview}${extra}`,
        );
        drafts = {};
        selectedCode = "";
        await loadInventory(selectedPeriod, true);
      } else {
        showModal(
          "Lưu phiếu chưa thành công",
          res?.message || "Vui lòng thử lại.",
        );
      }
    } catch (err) {
      showModal(
        "Lỗi kết nối máy chủ",
        err instanceof Error ? err.message : String(err),
      );
    } finally {
      submitting = false;
    }
  }

  function handleQtyChange(code: string, qty: string) {
    const cur = drafts[code] || {
      qty: "",
      mode: "add",
      unitIndex: 0,
      locationNote: lastLocation,
    };
    const next = { ...drafts };
    if (
      qty.trim() === "" &&
      cur.unitIndex === 0 &&
      cur.mode === "add" &&
      !(cur.locationNote || "").trim()
    ) {
      delete next[code];
    } else {
      next[code] = { ...cur, qty };
    }
    drafts = next;
  }

  function handleUnitChange(code: string, unitIndex: number) {
    const cur = drafts[code] || {
      qty: "",
      mode: "add",
      unitIndex: 0,
      locationNote: lastLocation,
    };
    drafts = { ...drafts, [code]: { ...cur, unitIndex } };
  }

  function handleModeChange(code: string, mode: "add" | "overwrite") {
    const cur = drafts[code] || {
      qty: "",
      mode: "add",
      unitIndex: 0,
      locationNote: lastLocation,
    };
    drafts = { ...drafts, [code]: { ...cur, mode } };
  }

  function handleLocationChange(code: string, location: string) {
    lastLocation = location;
    saveLastLocation(location);
    const cur = drafts[code] || { qty: "", mode: "add", unitIndex: 0 };
    drafts = { ...drafts, [code]: { ...cur, locationNote: location } };
  }

  function handleQtyEnter(code: string) {
    selectedCode = code;
    focusLocationSignal += 1;
  }

  function handleLocationEnter(code: string) {
    selectedCode = code;
    searchQuery = "";
    focusPickerSearch();
  }

  onMount(() => {
    staffName = loadStaffName();
    lastLocation = loadLastLocation();
    lastScrollY = window.scrollY || document.scrollingElement?.scrollTop || 0;

    const onKeydown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || submitting || modalState.open) return;
      const key = e.key.toLowerCase();
      const isModK = (e.ctrlKey || e.metaKey) && !e.altKey && key === "k";
      const isSlash =
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key === "/" &&
        !isTypingElement(e.target);

      if (isModK || isSlash) {
        e.preventDefault();
        focusPickerSearch();
        return;
      }

      if (e.key === "Escape" && document.activeElement === pickerInputEl) {
        if (searchQuery) {
          e.preventDefault();
          searchQuery = "";
        } else {
          pickerInputEl?.blur();
        }
      }
    };

    const onScroll = () => {
      const currentY = window.scrollY || document.scrollingElement?.scrollTop || 0;
      const delta = currentY - lastScrollY;
      lastScrollY = currentY;

      if (Date.now() < ignoreScrollUntil) return;

      if (currentY > 140 && delta > 14 && !filtersCollapsed && !showNewPeriod) {
        filtersCollapsed = true;
        autoCollapsedByScroll = true;
      } else if (currentY < 30 && autoCollapsedByScroll && filtersCollapsed) {
        filtersCollapsed = false;
        autoCollapsedByScroll = false;
      }
    };

    window.addEventListener("keydown", onKeydown);
    window.addEventListener("scroll", onScroll, { passive: true });
    void loadInventory("", false);

    return () => {
      window.removeEventListener("keydown", onKeydown);
      window.removeEventListener("scroll", onScroll);
    };
  });
</script>

<InventoryHeader
  bind:this={headerRef}
  {periods}
  {selectedPeriod}
  {showNewPeriod}
  {newPeriodInput}
  {filtersCollapsed}
  {staffName}
  {staffInputError}
  {departments}
  {deptFilter}
  {categories}
  {categoryFilter}
  {activeView}
  {statusFilter}
  {totalAll}
  {totalCounted}
  {totalUncounted}
  onPeriodChange={(p) => {
    selectedPeriod = p;
    drafts = {};
    selectedCode = "";
    void loadInventory(p, false);
  }}
  onToggleNewPeriod={async () => {
    showNewPeriod = !showNewPeriod;
    if (showNewPeriod) {
      await tick();
      headerRef?.focusNewPeriodInput();
    }
  }}
  onNewPeriodInput={(v) => {
    newPeriodInput = v;
  }}
  onApplyNewPeriod={() => void applyNewPeriod()}
  onRefresh={() => void loadInventory(selectedPeriod, true)}
  onToggleFilters={() => {
    autoCollapsedByScroll = false;
    ignoreScrollUntil = Date.now() + 350;
    filtersCollapsed = !filtersCollapsed;
    lastScrollY = window.scrollY || document.scrollingElement?.scrollTop || 0;
  }}
  onViewChange={(v) => {
    activeView = v;
  }}
  onStaffInput={(v) => {
    staffName = v;
    if (v.trim()) staffInputError = false;
  }}
  onClearStaff={() => {
    staffName = "";
    staffInputError = false;
  }}
  onDeptChange={(d) => {
    deptFilter = d;
    categoryFilter = "ALL";
  }}
  onCategoryChange={(c) => {
    categoryFilter = c;
  }}
  onStatusChange={(s) => {
    statusFilter = s;
  }}
/>

<main class="main-area">
  {#if activeView === "count"}
    <section class="view-section">
      <div class="item-card" style="padding: 10px 12px;">
        <div class="item-sub" style="margin-bottom: 6px;">
          Chọn mã bằng <strong>Tab / Shift+Tab</strong> + <strong>Enter</strong> → nhập SL (<strong>Enter</strong>) → ghi chú vị trí (<strong>Enter</strong>) → quay lại chọn mã.
        </div>
        <ItemSearchPicker
          bind:inputEl={pickerInputEl}
          items={pickerCandidates}
          {selectedCode}
          query={searchQuery}
          disabled={loading || Boolean(errorMsg)}
          onQueryChange={(v) => {
            searchQuery = v;
          }}
          onSelect={(item) => {
            selectedCode = item.code;
            searchQuery = `${item.code} - ${item.name}`;
          }}
          onCommitFocus={(item) => {
            selectedCode = item.code;
            focusQtySignal += 1;
          }}
        />
      </div>

      <CountCardList
        {loading}
        {statusText}
        {errorMsg}
        items={activeCountItems}
        {drafts}
        {selectedCode}
        {lastLocation}
        {focusQtySignal}
        {focusLocationSignal}
        onRetry={() => void loadInventory(selectedPeriod, true)}
        onSelectItem={(code) => {
          selectedCode = code;
        }}
        onQtyChange={handleQtyChange}
        onUnitChange={handleUnitChange}
        onModeChange={handleModeChange}
        onLocationChange={handleLocationChange}
        onQtyEnter={handleQtyEnter}
        onLocationEnter={handleLocationEnter}
      />
    </section>
  {:else}
    <HistoryView
      {loading}
      {statusText}
      {selectedPeriod}
      {totalAll}
      {totalCounted}
      countedItems={countedHistoryItems}
    />
  {/if}
</main>

{#if activeView === "count"}
  <footer class="app-footer">
    <div class="footer-inner">
      <div class="draft-info">
        <button
          type="button"
          class="draft-summary-btn"
          aria-label="Xem danh sách món nháp kiểm kê"
          onclick={openDraftsPreviewModal}
        >
          Đang nhập: <strong>{pendingEntries.length}</strong> món
        </button>
        {#if pendingEntries.length > 0 && !submitting}
          <button
            type="button"
            class="clear-draft-btn"
            onclick={() => {
              drafts = {};
              selectedCode = "";
            }}
          >
            Xóa nháp
          </button>
        {/if}
      </div>
      <button
        type="button"
        class="submit-btn"
        disabled={pendingEntries.length === 0 || submitting}
        onclick={() => void handleSubmit()}
      >
        {submitting ? "Đang lưu..." : "Gửi Phiếu Kiểm Kê"}
      </button>
    </div>
  </footer>
{/if}

<ConfirmModal
  open={modalState.open}
  title={modalState.title}
  body={modalState.body}
  detail={modalState.detail}
  onClose={hideModal}
/>
