<script lang="ts">
  import type { DepartmentItem } from "../lib/gasClient";
  import type { TransferSummaryFilter, TransferSummaryResponse } from "../lib/summaryTypes";

  interface Props {
    departments: DepartmentItem[];
    defaultDate: string;
    loading: boolean;
    error: string;
    data: TransferSummaryResponse | null;
    onLoad: (filter: TransferSummaryFilter) => void;
  }

  let { departments, defaultDate, loading, error, data, onLoad }: Props = $props();

  const fallbackDate = $derived(defaultDate || new Date().toISOString().slice(0, 10));

  let mode = $state<"day" | "range">("day");
  let fromDate = $state("");
  let toDate = $state("");
  let dept = $state("");
  let reason = $state("");
  let keyword = $state("");
  let viewMode = $state<"rows" | "pairs">("rows");
  let initialized = false;

  $effect(() => {
    if (!initialized && fallbackDate) {
      initialized = true;
      fromDate = fallbackDate;
      toDate = fallbackDate;
    }
  });

  const filteredRows = $derived.by(() => {
    const list = data?.rows ?? [];
    const kw = keyword.trim().toLowerCase();
    if (!kw) return list;
    return list.filter(
      (r) =>
        r.code.toLowerCase().includes(kw) ||
        r.name.toLowerCase().includes(kw) ||
        r.srcCode.toLowerCase().includes(kw) ||
        r.srcName.toLowerCase().includes(kw) ||
        r.dstCode.toLowerCase().includes(kw) ||
        r.dstName.toLowerCase().includes(kw) ||
        r.reason.toLowerCase().includes(kw),
    );
  });

  function triggerLoad() {
    const start = fromDate || fallbackDate;
    const end = mode === "day" ? start : toDate || start;
    onLoad({ fromDate: start, toDate: end, dept, reason });
  }

  function formatCp(code: string, name: string): string {
    if (!code && !name) return "—";
    return name ? `${code} · ${name}` : code;
  }

  function formatMoney(v: number): string {
    return new Intl.NumberFormat("vi-VN").format(Math.round(v || 0));
  }
</script>

<section class="summary-wrap">
  <div class="filter-bar">
    <div class="mode-switch">
      <button
        type="button"
        class:active={mode === "day"}
        onclick={() => {
          mode = "day";
          toDate = fromDate || fallbackDate;
          triggerLoad();
        }}
      >
        Theo 1 ngày
      </button>
      <button
        type="button"
        class:active={mode === "range"}
        onclick={() => {
          mode = "range";
          if (!toDate) toDate = fromDate || fallbackDate;
        }}
      >
        Từ ngày – Đến ngày
      </button>
    </div>

    <div class="filter-grid">
      <label>
        <span>{mode === "day" ? "Ngày" : "Từ ngày"}</span>
        <input
          type="date"
          bind:value={fromDate}
          onchange={() => {
            if (mode === "day") toDate = fromDate;
          }}
        />
      </label>

      {#if mode === "range"}
        <label>
          <span>Đến ngày</span>
          <input type="date" bind:value={toDate} />
        </label>
      {/if}

      <label>
        <span>Kho / Bộ phận</span>
        <select bind:value={dept}>
          <option value="">-- Tất cả --</option>
          {#each departments as d (d.code)}
            <option value={d.code}>{d.name ? `${d.name} (${d.code})` : d.code}</option>
          {/each}
        </select>
      </label>

      <label>
        <span>Lý do</span>
        <input type="text" placeholder="VD: ĂN CA, HỦY..." bind:value={reason} />
      </label>

      <label>
        <span>Lọc nhanh mã / tên / CP</span>
        <input type="text" placeholder="Gõ để lọc tại chỗ..." bind:value={keyword} />
      </label>

      <div class="filter-actions">
        <button type="button" class="btn-primary" onclick={triggerLoad} disabled={loading}>
          {loading ? "Đang tải..." : "Xem tổng hợp"}
        </button>
      </div>
    </div>
  </div>

  {#if error}
    <div class="alert-err">{error}</div>
  {/if}

  {#if data}
    <div class="kpi-row">
      <div class="kpi-card">
        <span>Số dòng</span>
        <strong>{filteredRows.length}</strong>
      </div>
      <div class="kpi-card">
        <span>Tổng SL</span>
        <strong>{data.totals.qty}</strong>
      </div>
      <div class="kpi-card">
        <span>Tổng giá trị</span>
        <strong>{formatMoney(data.totals.amount)}</strong>
      </div>
    </div>

    <div class="sub-tabs">
      <button
        type="button"
        class:active={viewMode === "rows"}
        onclick={() => (viewMode = "rows")}
      >
        Chi tiết dòng ({filteredRows.length})
      </button>
      <button
        type="button"
        class:active={viewMode === "pairs"}
        onclick={() => (viewMode = "pairs")}
      >
        Gộp theo CP Nguồn → Đích ({data.byPair.length})
      </button>
    </div>

    {#if viewMode === "rows"}
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Ngày</th>
              <th>Mặt hàng</th>
              <th>ĐVT</th>
              <th class="num">SL</th>
              <th class="num">Giá trị</th>
              <th>CP Nguồn</th>
              <th>CP Đích</th>
              <th>Lý do</th>
              <th>Người lập</th>
            </tr>
          </thead>
          <tbody>
            {#each filteredRows as r, i (i)}
              <tr>
                <td>{r.date}</td>
                <td><strong>{r.code}</strong> · {r.name}</td>
                <td>{r.unit}</td>
                <td class="num">{r.qty}</td>
                <td class="num">{formatMoney(r.amount)}</td>
                <td>{formatCp(r.srcCode, r.srcName)}</td>
                <td>{formatCp(r.dstCode, r.dstName)}</td>
                <td>{r.reason || "—"}</td>
                <td>{r.staff || "—"}</td>
              </tr>
            {:else}
              <tr>
                <td colspan="9" class="empty">Không có dữ liệu trong khoảng ngày đã chọn.</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>CP Nguồn</th>
              <th>CP Đích</th>
              <th class="num">Số dòng</th>
              <th class="num">Tổng SL</th>
              <th class="num">Tổng giá trị</th>
            </tr>
          </thead>
          <tbody>
            {#each data.byPair as p, i (i)}
              <tr>
                <td>{formatCp(p.srcCode, p.srcName)}</td>
                <td>{formatCp(p.dstCode, p.dstName)}</td>
                <td class="num">{p.count}</td>
                <td class="num">{p.qty}</td>
                <td class="num">{formatMoney(p.amount)}</td>
              </tr>
            {:else}
              <tr>
                <td colspan="5" class="empty">Chưa có nhóm CP nào.</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/if}
</section>

<style>
  .summary-wrap { display: flex; flex-direction: column; gap: 12px; }
  .filter-bar { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; }
  .mode-switch { display: flex; gap: 8px; margin-bottom: 10px; }
  .mode-switch button, .sub-tabs button {
    padding: 6px 12px; border-radius: 6px; border: 1px solid #cbd5e1; background: #fff; cursor: pointer; font-size: 13px;
  }
  .mode-switch button.active, .sub-tabs button.active {
    background: #1d4ed8; color: #fff; border-color: #1d4ed8;
  }
  .filter-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; align-items: end; }
  .filter-grid label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: #475569; }
  .filter-grid input, .filter-grid select { padding: 7px 9px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; background: #fff; }
  .btn-primary { padding: 8px 14px; border-radius: 6px; border: none; background: #1d4ed8; color: #fff; font-weight: 600; cursor: pointer; width: 100%; }
  .kpi-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .kpi-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; }
  .kpi-card span { font-size: 12px; color: #64748b; }
  .kpi-card strong { font-size: 18px; color: #0f172a; }
  .sub-tabs { display: flex; gap: 8px; }
  .table-wrap { overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 8px; background: #fff; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #f1f5f9; text-align: left; white-space: nowrap; }
  th { background: #f8fafc; font-weight: 600; color: #334155; }
  .num { text-align: right; }
  .empty { text-align: center; color: #64748b; padding: 18px; }
  .alert-err { padding: 10px 12px; border-radius: 8px; background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
</style>
