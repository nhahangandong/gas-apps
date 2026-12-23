<script lang="ts">
  import type { DepartmentItem } from "../lib/gasClient";

  interface Props {
    kyThang: string;
    ngay: string;
    boPhan: string;
    nguoiLap: string;
    departments: DepartmentItem[];
    onDeptChange?: () => void;
  }

  let {
    kyThang = $bindable(""),
    ngay = $bindable(""),
    boPhan = $bindable(""),
    nguoiLap = $bindable(""),
    departments,
    onDeptChange,
  }: Props = $props();
</script>

<div class="row-2-mobile">
  <div class="field f-period">
    <label for="kyThang">Kỳ tháng <span class="req">*</span></label>
    <input id="kyThang" type="text" placeholder="2026-12" required bind:value={kyThang} />
  </div>
  <div class="field f-date">
    <label for="ngay">Ngày <span class="req">*</span></label>
    <input id="ngay" type="date" required bind:value={ngay} />
  </div>
</div>

<div class="field f-dept">
  <label for="boPhan">1. Kho / Bộ phận</label>
  <select id="boPhan" bind:value={boPhan} onchange={() => onDeptChange?.()}>
    <option value="">-- Tất cả bộ phận --</option>
    {#each departments as d}
      <option value={d.code}>{d.name ? `${d.name} (${d.code})` : d.code}</option>
    {/each}
  </select>
</div>

<div class="field f-user">
  <label for="nguoiLap">8. Người lập</label>
  <input id="nguoiLap" type="text" placeholder="Tên người nhập" bind:value={nguoiLap} />
</div>
