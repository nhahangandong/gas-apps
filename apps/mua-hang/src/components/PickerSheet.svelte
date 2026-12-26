<script>
  import { foldVietnamese, buildVendorShortTitle, getItemCategoryName } from "../lib/store.svelte.js";

  let { app, open = false, onClose, onApplyPicked } = $props();
  let searchEl = $state(null);
  let listEl = $state(null);

  const kw = $derived(foldVietnamese(app.state.sheetSearchKeyword));
  const kind = $derived(app.state.pickerKind);
  const code = $derived(app.state.pickerTargetItemCode);
  const targetItem = $derived(code ? app.state.items.find((i) => i.code === code) || null : null);

  $effect(() => {
    if (open) {
      const t = setTimeout(() => searchEl?.focus(), 20);
      return () => clearTimeout(t);
    }
  });

  const pickerConfig = $derived.by(() => {
    if (kind === "composer_item" || kind === "order_item") {
      const isOrder = kind === "order_item";
      const activeCode = String((isOrder ? app.state.orderComposer?.itemCode : app.state.composer?.itemCode) || "").trim();
      const rows = (kw
        ? app.state.items.filter((i) => foldVietnamese(`${i.code} ${i.name} ${getItemCategoryName(i)}`).includes(kw))
        : app.state.items
      ).map((it) => ({
        value: it.code,
        title: it.name,
        sub: [it.code, getItemCategoryName(it), it.baseUnit ? `ĐVT: ${it.baseUnit}` : ""].filter(Boolean).join(" • "),
        selected: activeCode === it.code
      }));
      return {
        title: isOrder ? "Chọn mặt hàng thêm vào báo hàng" : "Chọn mặt hàng thêm vào phiếu",
        placeholder: "Tìm mã hoặc tên mặt hàng... (Tab vào mục đầu • Enter chọn)",
        clearRow: null,
        rows
      };
    }

    if (kind === "composer_cost" || kind === "cost") {
      const draft = code ? app.state.drafts[app.getDraftKeyForActive(code)] : null;
      const resolved = targetItem ? app.resolveItemCostGroup(targetItem, draft) : { code: "" };
      const currentCode = String((kind === "composer_cost" ? app.state.composer?.costGroupCode : draft?.costGroupCode) || resolved.code || "").trim().toUpperCase();
      const options = app.getCostGroupOptionsForItem(targetItem);
      const rows = (kw ? options.filter((o) => foldVietnamese(`${o.code} ${o.name} ${o.deptLabel || ""} ${o.sourceTag || ""}`).includes(kw)) : options)
        .map((o) => ({
          value: o.code,
          title: o.name,
          sub: [o.code, o.deptLabel, o.sourceTag].filter(Boolean).join(" • "),
          selected: o.code === currentCode
        }));
      return {
        title: targetItem ? `Nhóm chi phí: ${targetItem.name}` : "Chọn nhóm chi phí",
        placeholder: "Lọc nhanh mã hoặc tên nhóm chi phí...",
        clearRow: !kw ? { value: "", title: "Mặc định theo mặt hàng / nhóm", sub: "Bỏ chọn / dùng mặc định", selected: !currentCode } : null,
        rows
      };
    }

    if (kind === "item_group") {
      const activeVal = String(app.state.itemGroupFilter || "ALL");
      const rows = (kw ? app.availableItemGroups.filter((g) => foldVietnamese(g).includes(kw)) : app.availableItemGroups)
        .map((g) => ({ value: g, title: g, sub: "Nhóm hàng hóa", selected: activeVal.toLowerCase() === g.toLowerCase() }));
      return {
        title: "Lọc theo nhóm hàng hóa",
        placeholder: "Lọc nhanh nhóm hàng...",
        clearRow: !kw ? { value: "ALL", title: "Tất cả nhóm hàng", sub: "Hiển thị toàn bộ nhóm hàng hóa", selected: activeVal === "ALL" } : null,
        rows
      };
    }

    const isHeaderVendor = kind === "header_vendor";
    const draft = code ? app.state.drafts[app.getDraftKeyForActive(code)] : null;
    const currentVendor = isHeaderVendor
      ? app.getHeaderDefaultVendor()
      : targetItem ? app.getCardSelectedVendor(targetItem, draft) : null;
    const rows = app.filteredVendors.map((v) => ({
      value: v._key,
      title: buildVendorShortTitle(v),
      sub: [v.group, v.warehouse || v.department].filter(Boolean).join(" • ") || "Nhà cung cấp",
      selected: Boolean(currentVendor && currentVendor._key === v._key)
    }));
    return {
      title: isHeaderVendor ? "Chọn nhà cung cấp mặc định cho phiếu" : targetItem ? `NCC: ${targetItem.name}` : "Chọn nhà cung cấp cho món",
      placeholder: "Lọc nhanh tên, mã hoặc nhóm NCC...",
      clearRow: !kw
        ? {
            value: "",
            title: isHeaderVendor ? "Tất cả / Chọn từng dòng" : "Chưa chọn nhà cung cấp",
            sub: isHeaderVendor ? "Không ép NCC mặc định toàn phiếu" : "Bỏ chọn NCC cho dòng này",
            selected: !currentVendor
          }
        : null,
      rows
    };
  });

  function focusOptionAt(idx) {
    const el = listEl?.querySelector(`[data-picker-idx="${idx}"]`);
    if (el) {
      el.focus();
      el.scrollIntoView({ block: "nearest" });
    }
  }

  function clearKeyword() {
    app.state.sheetSearchKeyword = "";
    app.state.pickerHighlightIndex = 0;
    searchEl?.focus();
  }

  function onSearchKeydown(e) {
    if (!open) return;
    const total = pickerConfig.rows.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = total ? (app.state.pickerHighlightIndex + 1) % total : -1;
      app.state.pickerHighlightIndex = next;
      if (next >= 0) focusOptionAt(next);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = total ? ((app.state.pickerHighlightIndex - 1) % total + total) % total : -1;
      app.state.pickerHighlightIndex = prev;
      if (prev >= 0) focusOptionAt(prev);
    } else if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && window.innerWidth >= 900) {
      if (total > 0) {
        e.preventDefault();
        e.stopPropagation();
        app.state.pickerHighlightIndex = 0;
        focusOptionAt(0);
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const picked = pickerConfig.rows[app.state.pickerHighlightIndex] || pickerConfig.rows[0];
      if (picked) onApplyPicked(picked.value);
    }
  }

  function onOptionKeydown(e, idx, value) {
    const total = pickerConfig.rows.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = total ? (idx + 1) % total : 0;
      app.state.pickerHighlightIndex = next;
      focusOptionAt(next);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (idx === 0) {
        app.state.pickerHighlightIndex = 0;
        searchEl?.focus();
      } else {
        const prev = (idx - 1 + total) % total;
        app.state.pickerHighlightIndex = prev;
        focusOptionAt(prev);
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      onApplyPicked(value);
    }
  }
</script>

{#if open}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="vendor-backdrop" onclick={() => onClose(true)}></div>
  <section class="vendor-picker-panel" role="dialog" aria-modal="true" aria-label="Danh sách lựa chọn">
    <div class="vendor-picker-handle"></div>
    <div class="vendor-picker-header">
      <span class="vendor-picker-title">{pickerConfig.title}</span>
      <button type="button" class="vendor-picker-close" aria-label="Đóng danh sách" onclick={() => onClose(true)}>✕</button>
    </div>
    <div class="vendor-picker-search-wrap">
      <div class="input-wrap picker-search-input-wrap">
        <input
          bind:this={searchEl}
          type="text"
          class="control-input has-clear picker-search-input"
          placeholder={pickerConfig.placeholder}
          autocomplete="off"
          value={app.state.sheetSearchKeyword}
          oninput={(e) => {
            app.state.sheetSearchKeyword = e.currentTarget.value;
            app.state.pickerHighlightIndex = 0;
          }}
          onkeydown={onSearchKeydown}
        />
        {#if app.state.sheetSearchKeyword}
          <button
            type="button"
            class="clear-search-btn"
            tabindex="-1"
            aria-label="Xóa từ khóa tìm kiếm"
            onclick={clearKeyword}
          >✕</button>
        {/if}
      </div>
    </div>
    <div class="vendor-picker-list" bind:this={listEl}>
      {#if pickerConfig.clearRow}
        <button type="button" class="vendor-option-card" class:is-selected={pickerConfig.clearRow.selected} onclick={() => onApplyPicked(pickerConfig.clearRow.value)}>
          <div class="vendor-option-main">
            <div class="vendor-option-title">{pickerConfig.clearRow.title}</div>
            <div class="vendor-option-sub">{pickerConfig.clearRow.sub}</div>
          </div>
          <div class="vendor-option-check">{pickerConfig.clearRow.selected ? "✓" : ""}</div>
        </button>
      {/if}
      {#if pickerConfig.rows.length === 0}
        <div class="vendor-empty-box">Không tìm thấy kết quả phù hợp.</div>
      {:else}
        {#each pickerConfig.rows as row, idx (row.value + "::" + idx)}
          <button
            type="button"
            data-picker-idx={idx}
            class="vendor-option-card"
            class:is-selected={row.selected}
            class:is-keyboard-active={idx === app.state.pickerHighlightIndex}
            onfocus={() => (app.state.pickerHighlightIndex = idx)}
            onkeydown={(e) => onOptionKeydown(e, idx, row.value)}
            onclick={() => onApplyPicked(row.value)}
          >
            <div class="vendor-option-main">
              <div class="vendor-option-title">{row.title}</div>
              <div class="vendor-option-sub">{row.sub}</div>
            </div>
            <div class="vendor-option-check">{row.selected ? "✓" : ""}</div>
          </button>
        {/each}
      {/if}
    </div>
  </section>
{/if}
