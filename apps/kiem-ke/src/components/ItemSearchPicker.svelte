<script lang="ts">
  import { tick } from "svelte";
  import type { InventoryItem } from "../lib/gasClient";
  import { formatQty, getItemBaseUnit } from "../lib/inventoryRules";

  interface Props {
    items: InventoryItem[];
    selectedCode: string;
    query: string;
    placeholder?: string;
    disabled?: boolean;
    inputEl?: HTMLInputElement | null;
    onQueryChange: (value: string) => void;
    onSelect: (item: InventoryItem) => void;
    onCommitFocus: (item: InventoryItem) => void;
  }

  let {
    items,
    selectedCode,
    query,
    placeholder = "Tìm mã hoặc tên mặt hàng... (Tab/Shift+Tab, Enter)",
    disabled = false,
    inputEl = $bindable(null),
    onQueryChange,
    onSelect,
    onCommitFocus,
  }: Props = $props();

  let open = $state(false);
  let activeIndex = $state(-1);
  let listEl = $state<HTMLDivElement | null>(null);

  const matches = $derived.by(() => {
    const kw = query.trim().toLowerCase();
    const base = kw
      ? items.filter(
          (i) =>
            i.code.toLowerCase().includes(kw) ||
            i.name.toLowerCase().includes(kw) ||
            i.category.toLowerCase().includes(kw),
        )
      : items;
    return base.slice(0, 60);
  });

  function scrollActiveIntoView() {
    tick().then(() => {
      listEl
        ?.querySelector<HTMLElement>(".picker-item.is-active")
        ?.scrollIntoView({ block: "nearest" });
    });
  }

  function stepIndex(delta: number) {
    if (matches.length === 0) {
      activeIndex = -1;
      return;
    }
    if (activeIndex < 0) {
      activeIndex = delta > 0 ? 0 : matches.length - 1;
    } else {
      activeIndex = (activeIndex + delta + matches.length) % matches.length;
    }
    scrollActiveIntoView();
  }

  function commitItem(item: InventoryItem) {
    onSelect(item);
    open = false;
    activeIndex = -1;
    tick().then(() => onCommitFocus(item));
  }

  function handleKeydown(e: KeyboardEvent) {
    if (disabled) return;

    if (e.key === "Tab") {
      if (matches.length === 0) return;
      e.preventDefault();
      if (!open) {
        open = true;
        activeIndex = e.shiftKey ? matches.length - 1 : 0;
        scrollActiveIntoView();
        return;
      }
      stepIndex(e.shiftKey ? -1 : 1);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        open = true;
        activeIndex = matches.length > 0 ? 0 : -1;
        scrollActiveIntoView();
        return;
      }
      stepIndex(1);
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        open = true;
        activeIndex = matches.length > 0 ? matches.length - 1 : -1;
        scrollActiveIntoView();
        return;
      }
      stepIndex(-1);
      return;
    }

    if (e.key === "Enter" && !e.altKey && !e.ctrlKey && !e.metaKey) {
      if (matches.length === 0) return;
      e.preventDefault();
      const idx = activeIndex >= 0 && activeIndex < matches.length ? activeIndex : 0;
      commitItem(matches[idx]);
      return;
    }

    if (e.key === "Escape" && open) {
      e.preventDefault();
      open = false;
      activeIndex = -1;
    }
  }
</script>

<div
  class="picker-wrap"
  onfocusout={(e) => {
    const next = e.relatedTarget as Node | null;
    if (!next || !(e.currentTarget as HTMLElement).contains(next)) {
      open = false;
      activeIndex = -1;
    }
  }}
>
  <div class="search-wrap">
    <input
      bind:this={inputEl}
      type="text"
      class="control-input has-clear"
      {placeholder}
      {disabled}
      value={query}
      role="combobox"
      aria-expanded={open}
      aria-autocomplete="list"
      onfocus={() => {
        if (disabled) return;
        open = true;
        activeIndex = matches.length > 0 ? 0 : -1;
        scrollActiveIntoView();
      }}
      oninput={(e) => {
        onQueryChange(e.currentTarget.value);
        open = true;
        activeIndex = matches.length > 0 ? 0 : -1;
      }}
      onkeydown={handleKeydown}
    />
    {#if query.length > 0}
      <button
        type="button"
        class="clear-search-btn"
        aria-label="Xóa tìm kiếm"
        onclick={() => {
          onQueryChange("");
          open = true;
          activeIndex = matches.length > 0 ? 0 : -1;
          inputEl?.focus();
        }}
      >
        ✕
      </button>
    {/if}
  </div>

  {#if open && !disabled}
    <div bind:this={listEl} class="picker-dropdown" role="listbox">
      {#if matches.length === 0}
        <div class="picker-empty">Không có mặt hàng phù hợp.</div>
      {:else}
        {#each matches as item, idx (item.code)}
          {@const baseUnit = getItemBaseUnit(item) || "-"}
          <button
            type="button"
            class="picker-item"
            class:is-active={idx === activeIndex}
            class:is-selected={item.code === selectedCode}
            role="option"
            aria-selected={item.code === selectedCode}
            onmouseenter={() => {
              activeIndex = idx;
            }}
            onmousedown={(e) => {
              e.preventDefault();
              commitItem(item);
            }}
          >
            <div class="picker-item-top">
              <span class="code-badge">{item.code}</span>
              <span class="cat-text">{item.category}</span>
              {#if item.isCounted}
                <span class="counted-badge">
                  Đã đếm: {formatQty(item.countedQty)} {baseUnit}
                </span>
              {:else}
                <span class="uncounted-badge">Chưa đếm</span>
              {/if}
            </div>
            <div class="picker-item-name">{item.name}</div>
          </button>
        {/each}
      {/if}
    </div>
  {/if}
</div>

<style>
  .picker-wrap {
    position: relative;
    width: 100%;
    min-width: 0;
  }

  .picker-dropdown {
    position: absolute;
    left: 0;
    right: 0;
    top: calc(100% + 4px);
    z-index: 40;
    max-height: 280px;
    overflow-y: auto;
    background: var(--surface);
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    box-shadow: 0 10px 24px rgba(15, 23, 42, 0.16);
    padding: 4px;
  }

  .picker-empty {
    padding: 12px;
    text-align: center;
    color: var(--muted);
    font-size: 12px;
  }

  .picker-item {
    display: block;
    width: 100%;
    text-align: left;
    background: transparent;
    border: none;
    border-radius: 6px;
    padding: 7px 9px;
    cursor: pointer;
    color: var(--text);
  }

  .picker-item.is-active {
    background: #ecfdf5;
    outline: 1px solid var(--accent);
  }

  .picker-item.is-selected .picker-item-name {
    color: var(--primary);
  }

  .picker-item-top {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .picker-item-name {
    margin-top: 2px;
    font-size: 13px;
    font-weight: 600;
    color: var(--text);
  }
</style>
