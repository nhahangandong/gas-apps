<script lang="ts">
  import type { AdjustmentLine } from "../lib/gasClient";
  import { formatNum } from "../lib/adjustmentRules";

  interface Props {
    lines: AdjustmentLine[];
    onRemove: (idx: number) => void;
    onClearAll: () => void;
  }

  let { lines, onRemove, onClearAll }: Props = $props();

  const totalQty = $derived(
    lines.reduce((acc, r) => acc + (Number(r.slDieuChinh) || 0), 0),
  );
</script>

<div class="lines-box">
  <div class="lines-header">
    <span>Danh sách dòng trong phiếu (<span>{lines.length}</span> dòng)</span>
    <span class="lines-summary">Tổng SL: {formatNum(totalQty)}</span>
    <button type="button" class="btn-clear-lines" onclick={onClearAll}>Xóa tất cả</button>
  </div>

  {#if lines.length === 0}
    <div class="lines-empty">
      Chưa có dòng nào. Điền thông tin mặt hàng rồi bấm <strong>+ Thêm dòng vào phiếu</strong>.
    </div>
  {:else}
    <div class="line-cards">
      {#each lines as r, idx}
        <div class="line-card">
          <div class="line-card-main">
            <div class="line-card-title">#{idx + 1} • {r.tenHang || r.maHang} ({r.maHang})</div>
            <div class="line-card-sub">
              SL: <strong>{formatNum(r.slDieuChinh)}</strong> {r.uom || ""} • Nguồn: {r.maChiPhiNguon}{r.maChiPhiDich ? ` → Đích: ${r.maChiPhiDich}` : ""}{r.gtDieuChinh !== "" ? ` • GT: ${formatNum(r.gtDieuChinh)}` : ""}
            </div>
          </div>
          <button type="button" class="btn-del-line" title="Xóa dòng" onclick={() => onRemove(idx)}>×</button>
        </div>
      {/each}
    </div>

    <div class="line-table-wrap">
      <table class="line-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Mã hàng</th>
            <th>Tên mặt hàng</th>
            <th>ĐVT</th>
            <th class="num">SL</th>
            <th class="num">Giá trị</th>
            <th>CP Nguồn</th>
            <th>CP Đích</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {#each lines as r, idx}
            <tr>
              <td>{idx + 1}</td>
              <td><code>{r.maHang}</code></td>
              <td>{r.tenHang || r.maHang}</td>
              <td>{r.uom || "-"}</td>
              <td class="num">{formatNum(r.slDieuChinh)}</td>
              <td class="num">{r.gtDieuChinh !== "" ? formatNum(r.gtDieuChinh) : "-"}</td>
              <td>{r.maChiPhiNguon}</td>
              <td>{r.maChiPhiDich || "-"}</td>
              <td><button type="button" class="btn-del-line" title="Xóa dòng" onclick={() => onRemove(idx)}>×</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>
