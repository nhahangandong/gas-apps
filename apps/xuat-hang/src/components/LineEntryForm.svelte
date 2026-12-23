<script lang="ts">
  import SearchablePicker, { type PickerOption } from "./SearchablePicker.svelte";
  import type { CatalogItem } from "../lib/gasClient";

  export type FocusTarget = "item" | "qty" | "src" | "dst" | "addLine" | null;

  interface Props {
    itemsCount: number;
    boPhan: string;
    selectedItem: CatalogItem | null;
    itemQuery: string;
    itemOptions: PickerOption[];
    itemMetaText: string;
    filterItemByDept: boolean;
    slDieuChinh: string;
    gtDieuChinh: string;
    currentUom: string;
    selectedSrcCode: string;
    srcQuery: string;
    srcOptions: PickerOption[];
    filterSrcByDept: boolean;
    selectedDstCode: string;
    dstQuery: string;
    dstOptions: PickerOption[];
    isInternalSale: boolean;
    lyDo: string;
    focusTarget: FocusTarget;
    focusSeq: number;
    selectAllItem: boolean;
    closePickersSeq: number;
    onPickerOpenChange?: (role: "item" | "src" | "dst", open: boolean) => void;
    onToggleItemDeptFilter?: () => void;
    onSelectItem: (opt: PickerOption | null) => void;
    onItemQueryChange: (value: string) => void;
    onItemCommitFocus?: (opt: PickerOption | null) => void;
    onQtyKeydown?: (e: KeyboardEvent) => void;
    onToggleSrcDeptFilter?: () => void;
    onSelectSrc: (opt: PickerOption | null) => void;
    onSrcQueryChange: (value: string) => void;
    onSrcCommitFocus?: () => void;
    onSelectDst: (opt: PickerOption | null) => void;
    onDstQueryChange: (value: string) => void;
    onReasonInput?: () => void;
    onAddLine?: () => void;
    onResetLine?: () => void;
  }

  let {
    itemsCount,
    boPhan,
    selectedItem,
    itemQuery,
    itemOptions,
    itemMetaText,
    filterItemByDept,
    slDieuChinh = $bindable(""),
    gtDieuChinh = $bindable(""),
    currentUom,
    selectedSrcCode,
    srcQuery,
    srcOptions,
    filterSrcByDept,
    selectedDstCode,
    dstQuery,
    dstOptions,
    isInternalSale,
    lyDo = $bindable(""),
    focusTarget,
    focusSeq,
    selectAllItem,
    closePickersSeq,
    onPickerOpenChange,
    onToggleItemDeptFilter,
    onSelectItem,
    onItemQueryChange,
    onItemCommitFocus,
    onQtyKeydown,
    onToggleSrcDeptFilter,
    onSelectSrc,
    onSrcQueryChange,
    onSrcCommitFocus,
    onSelectDst,
    onDstQueryChange,
    onReasonInput,
    onAddLine,
    onResetLine,
  }: Props = $props();

  let itemFocusSignal = $state(0);
  let srcFocusSignal = $state(0);
  let dstFocusSignal = $state(0);
  let selectAllOnFocus = $state(false);
  let qtyInputEl = $state<HTMLInputElement | null>(null);
  let addLineBtnEl = $state<HTMLButtonElement | null>(null);
  let lastFocusSeq = 0;

  $effect(() => {
    if (focusSeq !== lastFocusSeq) {
      lastFocusSeq = focusSeq;
      if (focusSeq > 0 && focusTarget) {
        if (focusTarget === "item") {
          selectAllOnFocus = selectAllItem;
          itemFocusSignal += 1;
        } else if (focusTarget === "src") {
          srcFocusSignal += 1;
        } else if (focusTarget === "dst") {
          dstFocusSignal += 1;
        } else if (focusTarget === "qty") {
          queueMicrotask(() => qtyInputEl?.focus());
        } else if (focusTarget === "addLine") {
          queueMicrotask(() => addLineBtnEl?.focus());
        }
      }
    }
  });

  const reasonChips = [
    { label: "ĂN CA", val: "ĂN CA" },
    { label: "BÁN HÀNG", val: "BÁN HÀNG NỘI BỘ" },
    { label: "ĐIỀU CHUYỂN", val: "ĐIỀU CHUYỂN NỘI BỘ" },
    { label: "HỦY HÀNG", val: "HỦY HÀNG" },
  ];
</script>

<div class="field f-item">
  <div class="label-row">
    <label for="itemInput">2. Mặt hàng (tên, nhóm, mã) <span class="req">*</span></label>
    <button
      type="button"
      class="filter-toggle"
      class:off={!filterItemByDept}
      onclick={() => onToggleItemDeptFilter?.()}
    >
      Lọc BP: {filterItemByDept ? "BẬT" : "TẮT"}
    </button>
  </div>
  <SearchablePicker
    id="itemInput"
    dropdownId="itemDropdown"
    placeholder={itemsCount
      ? "Gõ tên hàng hoặc mã (VD: bap cai, NL-RCQ-093)..."
      : "Đang tải danh mục..."}
    selectedCode={selectedItem?.code || ""}
    query={itemQuery}
    options={itemOptions}
    emptyText={`Không tìm thấy mặt hàng phù hợp${boPhan && filterItemByDept ? ` trong BP ${boPhan}` : ""}`}
    focusSignal={itemFocusSignal}
    selectAllOnFocus={selectAllOnFocus}
    forceCloseSignal={closePickersSeq}
    onOpenChange={(open) => onPickerOpenChange?.("item", open)}
    onSelect={onSelectItem}
    onQueryChange={onItemQueryChange}
    onCommitFocus={(opt) => onItemCommitFocus?.(opt)}
  />
  <div class="meta" class:active={!!selectedItem} title={itemMetaText}>{itemMetaText}</div>
</div>

<div class="field f-qty">
  <label for="slDieuChinh">3. SL (+) (ĐVT: <strong>{currentUom}</strong>) <span class="req">*</span></label>
  <input
    id="slDieuChinh"
    type="number"
    inputmode="decimal"
    step="any"
    min="0.0001"
    placeholder="Nhập SL (Enter sang CP đích)..."
    bind:this={qtyInputEl}
    bind:value={slDieuChinh}
    onkeydown={(e) => onQtyKeydown?.(e)}
  />
</div>

<div class="field f-val">
  <label for="gtDieuChinh">4. Giá trị (tùy chọn)</label>
  <input
    id="gtDieuChinh"
    type="number"
    inputmode="decimal"
    step="any"
    min="0"
    placeholder="Để trống nếu tự tính"
    bind:value={gtDieuChinh}
  />
</div>

<div class="field f-src">
  <div class="label-row">
    <label for="cpNguonInput">5. Mã CP Nguồn (- SL) <span class="req">*</span></label>
    <button
      type="button"
      class="filter-toggle"
      class:off={!filterSrcByDept}
      onclick={() => onToggleSrcDeptFilter?.()}
    >
      Lọc BP: {filterSrcByDept ? "BẬT" : "TẮT"}
    </button>
  </div>
  <SearchablePicker
    id="cpNguonInput"
    dropdownId="cpNguonDropdown"
    placeholder="Tìm mã hoặc tên CP nguồn..."
    selectedCode={selectedSrcCode}
    query={srcQuery}
    options={srcOptions}
    emptyText="Không có mã chi phí phù hợp"
    focusSignal={srcFocusSignal}
    forceCloseSignal={closePickersSeq}
    onOpenChange={(open) => onPickerOpenChange?.("src", open)}
    onSelect={onSelectSrc}
    onQueryChange={onSrcQueryChange}
    onCommitFocus={() => onSrcCommitFocus?.()}
  />
  <div class="kbd-hint">
    <kbd>Alt+N</kbd> chọn MH • <kbd>Alt+Enter</kbd> thêm dòng • <kbd>Ctrl+Enter</kbd> gửi
  </div>
</div>

<div class="field f-dst">
  <div class="label-row">
    <label for="cpDichInput">6. Mã CP Đích (+ SL, tùy chọn)</label>
    <span class="filter-toggle" class:off={isInternalSale}>
      {isInternalSale ? "Bán nội bộ: không CP đích" : "Trừ CP nguồn"}
    </span>
  </div>
  <SearchablePicker
    id="cpDichInput"
    dropdownId="cpDichDropdown"
    disabled={isInternalSale}
    placeholder={isInternalSale
      ? "Bán nội bộ để trống (doanh thu khác riêng)"
      : "Tìm CP đích hoặc để trống..."}
    selectedCode={selectedDstCode}
    query={dstQuery}
    options={dstOptions}
    includeNullOption={true}
    nullLabel="(Trống — chỉ giảm ở nguồn)"
    nullSub="Dùng cho Bán nội bộ, Hủy hàng..."
    focusSignal={dstFocusSignal}
    forceCloseSignal={closePickersSeq}
    onOpenChange={(open) => onPickerOpenChange?.("dst", open)}
    onSelect={onSelectDst}
    onQueryChange={onDstQueryChange}
  />
  <div class="kbd-hint">
    <kbd>↑</kbd> <kbd>↓</kbd> di chuyển • <kbd>Tab</kbd>/<kbd>Enter</kbd> chọn • <kbd>Esc</kbd> đóng
  </div>
</div>

<div class="field f-reason">
  <label for="lyDo">7. Lý do</label>
  <input
    id="lyDo"
    list="reasonList"
    placeholder="VD: BÁN HÀNG NỘI BỘ"
    bind:value={lyDo}
    oninput={() => onReasonInput?.()}
  />
  <datalist id="reasonList">
    <option value="BÁN HÀNG NỘI BỘ"></option>
    <option value="ĐIỀU CHUYỂN NỘI BỘ"></option>
    <option value="HỦY HÀNG"></option>
    <option value="ĂN CA"></option>
  </datalist>
  <div class="chips">
    {#each reasonChips as chip}
      <button
        type="button"
        class="chip"
        onclick={() => {
          lyDo = chip.val;
          onReasonInput?.();
        }}
      >
        {chip.label}
      </button>
    {/each}
  </div>
</div>

<div class="field field-full">
  <div class="line-entry-actions">
    <button
      type="button"
      class="btn-add-line"
      bind:this={addLineBtnEl}
      onclick={() => onAddLine?.()}
    >
      + Thêm dòng vào phiếu (Alt+Enter)
    </button>
    <button
      type="button"
      class="btn-ghost"
      onclick={() => {
        onResetLine?.();
      }}
    >
      Xóa ô đang nhập
    </button>
  </div>
</div>
