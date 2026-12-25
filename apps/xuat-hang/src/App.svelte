<script lang="ts">
  import { onMount, tick } from "svelte";
  import AdjustmentHeader from "./components/AdjustmentHeader.svelte";
  import LineEntryForm, { type FocusTarget } from "./components/LineEntryForm.svelte";
  import LinesList from "./components/LinesList.svelte";
  import TransferSummaryTab from "./components/TransferSummaryTab.svelte";
  import type { PickerOption } from "./components/SearchablePicker.svelte";
  import {
    callGas,
    type AdjustmentBatchPayload,
    type AdjustmentLine,
    type CatalogItem,
    type CostCenterItem,
    type CostGroupRule,
    type DepartmentItem,
    type ExceptionRule,
    type FormMasterData,
  } from "./lib/gasClient";
  import type { TransferSummaryFilter, TransferSummaryResponse } from "./lib/summaryTypes";
  import {
    foldText,
    isInternalSaleReason,
    resolveCodeFromInput,
    suggestSourceCostCode,
  } from "./lib/adjustmentRules";
  import { loadDraftLines, loadSavedUser, saveDraftLines, saveUser } from "./lib/storage";

  interface IndexedItem extends CatalogItem {
    searchKey: string;
  }

  interface IndexedCostCenter extends CostCenterItem {
    searchKey: string;
  }

  let activeTab = $state<"form" | "summary">("form");
  let summaryLoading = $state(false);
  let summaryError = $state("");
  let summaryData = $state<TransferSummaryResponse | null>(null);

  let kyThang = $state("");
  let ngay = $state("");
  let boPhan = $state("");
  let nguoiLap = $state("");
  let lyDo = $state("");
  let slDieuChinh = $state("");
  let gtDieuChinh = $state("");

  let items = $state<IndexedItem[]>([]);
  let departments = $state<DepartmentItem[]>([]);
  let costCenters = $state<IndexedCostCenter[]>([]);
  let costGroupRules = $state<CostGroupRule[]>([]);
  let exceptionRules = $state<ExceptionRule[]>([]);

  let selectedItem = $state<IndexedItem | null>(null);
  let itemQuery = $state("");
  let selectedSrcCode = $state("");
  let srcQuery = $state("");
  let selectedDstCode = $state("");
  let dstQuery = $state("");

  let filterItemByDept = $state(true);
  let filterSrcByDept = $state(true);

  let lines = $state<AdjustmentLine[]>([]);
  let submitting = $state(false);
  let statusType = $state<"" | "info" | "ok" | "err">("");
  let statusText = $state("");

  let focusTarget = $state<FocusTarget>(null);
  let focusSeq = $state(0);
  let selectAllItem = $state(false);
  let closePickersSeq = $state(0);
  let openPickers = $state({ item: false, src: false, dst: false });
  let formEl = $state<HTMLFormElement | null>(null);

  function triggerFocus(target: FocusTarget, selectAll = false) {
    focusTarget = target;
    selectAllItem = selectAll;
    focusSeq += 1;
  }

  const isInternalSale = $derived(isInternalSaleReason(lyDo));
  const currentUom = $derived(selectedItem?.uom || "-");

  const itemMetaText = $derived.by(() => {
    if (!items.length) return "Đang tải danh mục hàng hóa...";
    if (!selectedItem) return `${items.length} mặt hàng — gõ tên hoặc mã để tìm`;
    const autoCp = suggestSourceCostCode(
      selectedItem,
      boPhan || selectedItem.dept,
      exceptionRules,
      costGroupRules,
    );
    return `${selectedItem.code} | ĐVT chuẩn: ${selectedItem.uom || "-"} | ${selectedItem.itemGroup || "-"} | CP: ${autoCp || "-"}`;
  });

  const itemOptions = $derived.by<PickerOption[]>(() => {
    const q = foldText(selectedItem ? "" : itemQuery);
    let pool = items;
    if (filterItemByDept && boPhan) {
      const target = boPhan.toUpperCase();
      pool = pool.filter((it) => !it.dept || it.dept === target);
    }
    if (q) pool = pool.filter((it) => it.searchKey.includes(q));
    return pool.slice(0, 60).map((it) => ({
      code: it.code,
      label: it.name || it.code,
      dept: it.dept,
      sub: `ĐVT: ${it.uom || "-"}${it.dept ? ` • BP: ${it.dept}` : ""}${it.itemGroup ? ` • Nhóm: ${it.itemGroup}` : ""}`,
    }));
  });

  const srcOptions = $derived.by<PickerOption[]>(() => {
    const q = foldText(selectedSrcCode ? "" : srcQuery);
    let pool = costCenters;
    if (filterSrcByDept && boPhan) {
      const target = boPhan.toUpperCase();
      const matched = pool.filter((c) => !c.dept || c.dept === target);
      if (matched.length > 0) pool = matched;
    }
    if (q) pool = pool.filter((c) => c.searchKey.includes(q));
    return pool.map((c) => ({
      code: c.code,
      label: c.name || c.code,
      dept: c.dept,
      sub: c.dept ? `Bộ phận: ${c.dept}` : "",
    }));
  });

  const dstOptions = $derived.by<PickerOption[]>(() => {
    const q = foldText(selectedDstCode ? "" : dstQuery);
    let pool = costCenters;
    if (selectedSrcCode) pool = pool.filter((c) => c.code !== selectedSrcCode);
    if (q) pool = pool.filter((c) => c.searchKey.includes(q));
    return pool.map((c) => ({
      code: c.code,
      label: c.name || c.code,
      dept: c.dept,
      sub: c.dept ? `Bộ phận: ${c.dept}` : "",
    }));
  });

  function setStatus(type: "info" | "ok" | "err", text: string) {
    statusType = type;
    statusText = text;
  }

  function clearStatus() {
    statusType = "";
    statusText = "";
  }

  function normalizeCostCode(raw: string): string {
    const s = String(raw || "").trim().toUpperCase();
    if (!s) return "";
    const m = s.match(/\(([^)]+)\)\s*$/) || s.match(/^([A-Za-z0-9_-]+)/);
    return m ? m[1].trim().toUpperCase() : s;
  }

  function findCostCenter(code: string): IndexedCostCenter | undefined {
    const norm = normalizeCostCode(code);
    return costCenters.find((c) => c.code === norm);
  }

  function applyCostCenter(role: "src" | "dst", opt: PickerOption | null) {
    if (!opt?.code) {
      if (role === "src") {
        selectedSrcCode = "";
        srcQuery = "";
      } else {
        selectedDstCode = "";
        dstQuery = "";
      }
      return;
    }

    const code = normalizeCostCode(opt.code);
    const found = findCostCenter(code);
    const label = found?.name || opt.label || code;

    if (role === "dst" && isInternalSale) {
      selectedDstCode = "";
      dstQuery = "";
      return;
    }

    if (role === "src") {
      selectedSrcCode = code;
      srcQuery = label !== code ? `${label} (${code})` : code;
      if (normalizeCostCode(selectedDstCode) === code) {
        selectedDstCode = "";
        dstQuery = "";
      }
    } else {
      if (normalizeCostCode(selectedSrcCode) === code) {
        setStatus("err", "Mã CP Đích không được trùng với Mã CP Nguồn.");
        return;
      }
      selectedDstCode = code;
      dstQuery = label !== code ? `${label} (${code})` : code;
    }
  }

  function syncSrcFromRules(item: IndexedItem | null, dept: string) {
    if (!item) return;
    const autoCp = suggestSourceCostCode(item, dept, exceptionRules, costGroupRules);
    if (!autoCp) return;
    const cp = findCostCenter(autoCp);
    applyCostCenter(
      "src",
      cp ? { code: cp.code, label: cp.name || cp.code } : { code: autoCp, label: autoCp },
    );
  }

  function handleCostQueryChange(role: "src" | "dst", value: string) {
    const trimmed = value.trim();
    const matched = trimmed ? findCostCenter(trimmed) : undefined;
    if (role === "src") {
      selectedSrcCode = matched ? matched.code : "";
      srcQuery = value;
      if (matched && normalizeCostCode(selectedDstCode) === matched.code) {
        selectedDstCode = "";
        dstQuery = "";
      }
    } else {
      if (matched && normalizeCostCode(selectedSrcCode) === matched.code) {
        setStatus("err", "Mã CP Đích không được trùng với Mã CP Nguồn.");
        selectedDstCode = "";
        dstQuery = "";
        return;
      }
      selectedDstCode = matched ? matched.code : "";
      dstQuery = value;
    }
  }

  function applyItemSelection(opt: PickerOption | null) {
    if (!opt?.code) {
      selectedItem = null;
      itemQuery = "";
      return;
    }
    const found = items.find((it) => it.code === opt.code) || null;
    selectedItem = found;
    itemQuery = found ? `${found.name || found.code} (${found.code})` : opt.code;

    if (found && !boPhan && found.dept) boPhan = found.dept;
    const activeDept = boPhan || found?.dept || "";
    syncSrcFromRules(found, activeDept);
  }

  function resetLineInputs() {
    slDieuChinh = "";
    gtDieuChinh = "";
    applyCostCenter("src", null);
    applyCostCenter("dst", null);
    applyItemSelection(null);
  }

  function addCurrentLineToBatch() {
    clearStatus();
    const maHang = resolveCodeFromInput(selectedItem?.code || "", itemQuery);
    const slRaw = Number(slDieuChinh);
    const gtStr = gtDieuChinh.trim();
    const cpNguon = resolveCodeFromInput(selectedSrcCode, srcQuery);
    const cpDich = isInternalSale ? "" : resolveCodeFromInput(selectedDstCode, dstQuery);

    if (!maHang) {
      setStatus("err", "Vui lòng chọn hoặc nhập Mặt hàng trước khi thêm dòng.");
      triggerFocus("item");
      return;
    }
    if (!Number.isFinite(slRaw) || slRaw <= 0) {
      setStatus("err", "Vui lòng nhập Số lượng điều chỉnh > 0.");
      triggerFocus("qty");
      return;
    }
    if (!cpNguon) {
      setStatus("err", "Vui lòng chọn Mã CP Nguồn (- SL).");
      triggerFocus("src");
      return;
    }
    if (cpDich && cpDich === cpNguon) {
      setStatus("err", "Mã CP Đích không được trùng với Mã CP Nguồn.");
      triggerFocus("dst");
      return;
    }

    const matched = selectedItem || items.find((it) => it.code === maHang) || null;
    const gtVal: number | "" =
      gtStr !== "" && Number.isFinite(Number(gtStr)) ? Math.abs(Number(gtStr)) : "";

    const newLine: AdjustmentLine = {
      maHang,
      tenHang: matched?.name || maHang,
      uom: matched?.uom || "",
      slDieuChinh: Math.abs(slRaw),
      gtDieuChinh: gtVal,
      maChiPhiNguon: cpNguon,
      maChiPhiDich: cpDich,
    };

    const next = [...lines];
    const dupIdx = next.findIndex(
      (x) =>
        x.maHang === newLine.maHang &&
        x.maChiPhiNguon === newLine.maChiPhiNguon &&
        x.maChiPhiDich === newLine.maChiPhiDich,
    );
    if (dupIdx >= 0) {
      next[dupIdx] = {
        ...next[dupIdx],
        slDieuChinh: Number(next[dupIdx].slDieuChinh) + newLine.slDieuChinh,
        gtDieuChinh:
          newLine.gtDieuChinh !== ""
            ? (Number(next[dupIdx].gtDieuChinh) || 0) + newLine.gtDieuChinh
            : next[dupIdx].gtDieuChinh,
      };
    } else {
      next.push(newLine);
    }

    lines = next;
    saveDraftLines(lines);
    resetLineInputs();
    triggerFocus("item");
  }

  function handleDeptChange() {
    syncSrcFromRules(selectedItem, boPhan);
  }

  function handleReasonInput() {
    if (isInternalSale && (selectedDstCode || dstQuery.trim())) {
      applyCostCenter("dst", null);
    }
  }

  function handleQtyKeydown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      formEl?.requestSubmit();
    } else if (e.altKey && e.key === "Enter") {
      e.preventDefault();
      addCurrentLineToBatch();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (isInternalSale) triggerFocus("addLine");
      else triggerFocus("dst");
    }
  }

  async function handleSubmit(e: Event) {
    e.preventDefault();
    clearStatus();

    const periodVal = kyThang.trim();
    const dateVal = ngay.trim();
    if (!periodVal || !dateVal) {
      setStatus("err", "Vui lòng nhập đầy đủ Kỳ tháng và Ngày.");
      return;
    }

    const pendingCode = resolveCodeFromInput(selectedItem?.code || "", itemQuery);
    const pendingQty = Number(slDieuChinh);
    if (pendingCode && Number.isFinite(pendingQty) && pendingQty > 0) {
      addCurrentLineToBatch();
    }
    if (!lines.length) {
      setStatus("err", "Phiếu chưa có dòng mặt hàng nào để gửi.");
      triggerFocus("item");
      return;
    }

    const userVal = nguoiLap.trim();
    saveUser(userVal);

    const payload: AdjustmentBatchPayload = {
      header: { kyThang: periodVal, ngay: dateVal, boPhan, lyDo, nguoiLap: userVal },
      lines,
    };

    submitting = true;
    setStatus("info", `Đang lưu ${lines.length} dòng vào DIEU_CHINH...`);
    try {
      const res = await callGas<{ message: string }>("submitAdjustmentBatch", [payload]);
      setStatus("ok", res?.message || "Đã lưu phiếu thành công.");
      lines = [];
      saveDraftLines(lines);
      resetLineInputs();
      await tick();
      triggerFocus("item");
    } catch (err) {
      setStatus("err", err instanceof Error ? err.message : String(err));
    } finally {
      submitting = false;
    }
  }

  async function loadSummary(filter: TransferSummaryFilter) {
    summaryLoading = true;
    summaryError = "";
    try {
      const res = await callGas<TransferSummaryResponse>("getTransferSummary", [filter]);
      if (!res?.ok) {
        summaryError = res?.error || "Không tải được tổng hợp xuất hàng.";
        return;
      }
      summaryData = res;
    } catch (err) {
      summaryError = err instanceof Error ? err.message : String(err);
    } finally {
      summaryLoading = false;
    }
  }

  function switchTab(tab: "form" | "summary") {
    activeTab = tab;
    if (tab === "summary" && !summaryData) {
      const targetDate = ngay || new Date().toISOString().slice(0, 10);
      void loadSummary({ fromDate: targetDate, toDate: targetDate, dept: "", reason: "" });
    }
  }

  onMount(() => {
    nguoiLap = loadSavedUser();
    lines = loadDraftLines();

    const onDocClick = (e: MouseEvent) => {
      if (!(e.target as HTMLElement | null)?.closest(".picker-box")) {
        closePickersSeq += 1;
      }
    };

    const onKeydown = (e: KeyboardEvent) => {
      if (activeTab !== "form") return;
      const anyOpen = openPickers.item || openPickers.src || openPickers.dst;
      const key = String(e.key || "").toLowerCase();

      if (e.altKey && !e.ctrlKey && !e.metaKey && key === "n") {
        e.preventDefault();
        closePickersSeq += 1;
        triggerFocus("item", true);
      } else if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === "Enter" && !anyOpen) {
        e.preventDefault();
        addCurrentLineToBatch();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        e.key === "Enter" &&
        !anyOpen &&
        !submitting &&
        lines.length
      ) {
        e.preventDefault();
        formEl?.requestSubmit();
      }
    };

    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKeydown);

    callGas<FormMasterData>("getFormMasterData")
      .then((data) => {
        kyThang = data.defaultPeriod || "";
        ngay = data.defaultDate || "";
        items = (data.items || []).map((it) => ({
          ...it,
          code: String(it.code || "").trim().toUpperCase(),
          dept: String(it.dept || "").trim().toUpperCase(),
          searchKey: foldText(`${it.code} ${it.name} ${it.itemGroup} ${it.dept}`),
        }));

        const deptMap = new Map<string, DepartmentItem>();
        for (const d of data.departments || []) {
          const code = String(d.code || "").trim().toUpperCase();
          if (!code) continue;
          const prev = deptMap.get(code);
          if (!prev || (!prev.name && d.name)) {
            deptMap.set(code, { code, name: String(d.name || "").trim() });
          }
        }
        departments = Array.from(deptMap.values());

        costCenters = (data.costCenters || []).map((c) => ({
          ...c,
          code: String(c.code || "").trim().toUpperCase(),
          dept: String(c.dept || "").trim().toUpperCase(),
          searchKey: foldText(`${c.code} ${c.name} ${c.dept}`),
        }));
        costGroupRules = data.costGroupRules || [];
        exceptionRules = data.exceptionRules || [];
      })
      .catch((err) => setStatus("err", err instanceof Error ? err.message : String(err)));

    return () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKeydown);
    };
  });
</script>

<div class="wrap">
  <div class="card">
    <div class="header">
      <h2 class="title">Phiếu Điều Chỉnh Kho</h2>
      <span class="badge">DIEU_CHINH</span>
    </div>

    <div class="top-tabs" role="tablist">
      <button
        type="button"
        class="tab-btn"
        class:active={activeTab === "form"}
        role="tab"
        aria-selected={activeTab === "form"}
        onclick={() => switchTab("form")}
      >
        Phiếu Điều Chỉnh
      </button>
      <button
        type="button"
        class="tab-btn"
        class:active={activeTab === "summary"}
        role="tab"
        aria-selected={activeTab === "summary"}
        onclick={() => switchTab("summary")}
      >
        Tổng Hợp Xuất Hàng
      </button>
    </div>

    {#if activeTab === "form"}
      <form bind:this={formEl} onsubmit={handleSubmit} autocomplete="off">
        <div class="grid">
          <AdjustmentHeader
            bind:kyThang
            bind:ngay
            bind:boPhan
            bind:nguoiLap
            {departments}
            onDeptChange={() => handleDeptChange()}
          />

          <LineEntryForm
            itemsCount={items.length}
            {boPhan}
            {selectedItem}
            {itemQuery}
            {itemOptions}
            {itemMetaText}
            {filterItemByDept}
            bind:slDieuChinh
            bind:gtDieuChinh
            {currentUom}
            {selectedSrcCode}
            {srcQuery}
            {srcOptions}
            {filterSrcByDept}
            {selectedDstCode}
            {dstQuery}
            {dstOptions}
            {isInternalSale}
            bind:lyDo
            {focusTarget}
            {focusSeq}
            {selectAllItem}
            {closePickersSeq}
            onPickerOpenChange={(role, open) => {
              openPickers = { ...openPickers, [role]: open };
            }}
            onToggleItemDeptFilter={() => (filterItemByDept = !filterItemByDept)}
            onSelectItem={applyItemSelection}
            onItemQueryChange={(v) => {
              selectedItem = null;
              itemQuery = v;
            }}
            onItemCommitFocus={(opt) => {
              if (opt) triggerFocus("qty");
            }}
            onQtyKeydown={(e) => handleQtyKeydown(e)}
            onToggleSrcDeptFilter={() => (filterSrcByDept = !filterSrcByDept)}
            onSelectSrc={(opt) => applyCostCenter("src", opt)}
            onSrcQueryChange={(v) => handleCostQueryChange("src", v)}
            onSrcCommitFocus={() => triggerFocus(isInternalSale ? "addLine" : "dst")}
            onSelectDst={(opt) => applyCostCenter("dst", opt)}
            onDstQueryChange={(v) => handleCostQueryChange("dst", v)}
            onReasonInput={() => handleReasonInput()}
            onAddLine={addCurrentLineToBatch}
            onResetLine={() => {
              resetLineInputs();
              triggerFocus("item");
            }}
          />
        </div>

        <LinesList
          {lines}
          onRemove={(idx) => {
            lines = lines.filter((_, i) => i !== idx);
            saveDraftLines(lines);
          }}
          onClearAll={() => {
            lines = [];
            saveDraftLines(lines);
            clearStatus();
          }}
        />

        <div class="actions">
          <button class="btn-submit" type="submit" disabled={submitting || lines.length === 0}>
            {lines.length > 0
              ? `Gửi Phiếu (${lines.length} dòng) • Ctrl+Enter`
              : "Gửi Phiếu (0 dòng) • Ctrl+Enter"}
          </button>
        </div>
        {#if statusType}
          <div class="status show {statusType}">{statusText}</div>
        {/if}
      </form>
    {:else}
      <TransferSummaryTab
        {departments}
        defaultDate={ngay}
        loading={summaryLoading}
        error={summaryError}
        data={summaryData}
        onLoad={(filter) => void loadSummary(filter)}
      />
    {/if}
  </div>
</div>

<style>
  .top-tabs {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
  }

  .tab-btn {
    padding: 7px 14px;
    border-radius: 7px;
    border: 1px solid #cbd5e1;
    background: #f8fafc;
    color: #334155;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }

  .tab-btn.active {
    background: #0f172a;
    color: #ffffff;
    border-color: #0f172a;
  }
</style>
