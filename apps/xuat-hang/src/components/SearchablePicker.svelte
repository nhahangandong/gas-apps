<script lang="ts">
  import { tick } from "svelte";

  export interface PickerOption {
    code: string;
    label: string;
    dept?: string;
    sub?: string;
  }

  interface Props {
    id: string;
    dropdownId: string;
    placeholder?: string;
    disabled?: boolean;
    selectedCode: string;
    query: string;
    options: PickerOption[];
    emptyText?: string;
    includeNullOption?: boolean;
    nullLabel?: string;
    nullSub?: string;
    focusSignal?: number;
    selectAllOnFocus?: boolean;
    forceCloseSignal?: number;
    onOpenChange?: (open: boolean) => void;
    onSelect: (opt: PickerOption | null) => void;
    onQueryChange: (value: string) => void;
    onCommitFocus?: (opt: PickerOption | null) => void;
  }

  let {
    id,
    dropdownId,
    placeholder = "",
    disabled = false,
    selectedCode,
    query,
    options,
    emptyText = "Không có dữ liệu phù hợp",
    includeNullOption = false,
    nullLabel = "(Trống)",
    nullSub = "",
    focusSignal = 0,
    selectAllOnFocus = false,
    forceCloseSignal = 0,
    onOpenChange,
    onSelect,
    onQueryChange,
    onCommitFocus,
  }: Props = $props();

  let open = $state(false);
  let activeIndex = $state(-1);
  let inputEl = $state<HTMLInputElement | null>(null);
  let lastFocusSignal = 0;
  let lastForceCloseSignal = 0;

  const totalCount = $derived(options.length + (includeNullOption ? 1 : 0));

  function setOpen(next: boolean) {
    open = next;
    if (!next) activeIndex = -1;
    onOpenChange?.(next);
  }

  function scrollActiveIntoView() {
    tick().then(() => {
      document
        .querySelector(`#${dropdownId} .dd-item.is-active`)
        ?.scrollIntoView({ block: "nearest" });
    });
  }

  function selectByIndex(idx: number): PickerOption | null {
    if (includeNullOption) {
      if (idx === 0) {
        onSelect(null);
        setOpen(false);
        return null;
      }
      const opt = options[idx - 1] || null;
      if (opt) onSelect(opt);
      setOpen(false);
      return opt;
    }
    const opt = options[idx] || null;
    if (opt) onSelect(opt);
    setOpen(false);
    return opt;
  }

  $effect(() => {
    if (focusSignal !== lastFocusSignal) {
      lastFocusSignal = focusSignal;
      if (focusSignal > 0 && !disabled) {
        inputEl?.focus();
        if (selectAllOnFocus) inputEl?.select?.();
        setOpen(true);
        activeIndex = totalCount > 0 ? 0 : -1;
      }
    }
  });

  $effect(() => {
    if (forceCloseSignal !== lastForceCloseSignal) {
      lastForceCloseSignal = forceCloseSignal;
      if (forceCloseSignal > 0) setOpen(false);
    }
  });
</script>

<div class="picker-box">
  <input
    {id}
    bind:this={inputEl}
    class="picker-input"
    type="text"
    {disabled}
    {placeholder}
    value={query}
    onfocus={() => {
      if (disabled) return;
      setOpen(true);
      activeIndex = totalCount > 0 ? 0 : -1;
    }}
    oninput={(e) => {
      onQueryChange(e.currentTarget.value);
      setOpen(true);
      activeIndex = totalCount > 0 ? 0 : -1;
    }}
    onkeydown={(e) => {
      if (e.key === "Tab" && open && !disabled && totalCount > 0) {
        e.preventDefault();
        activeIndex = e.shiftKey
          ? (activeIndex - 1 + totalCount) % totalCount
          : (activeIndex + 1) % totalCount;
        scrollActiveIntoView();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (!open) {
          setOpen(true);
          activeIndex = totalCount > 0 ? 0 : -1;
        } else {
          activeIndex = totalCount > 0 ? (activeIndex + 1) % totalCount : -1;
        }
        scrollActiveIntoView();
      } else if (e.key === "ArrowUp") {
        if (!open) return;
        e.preventDefault();
        activeIndex = totalCount > 0 ? (activeIndex - 1 + totalCount) % totalCount : -1;
        scrollActiveIntoView();
      } else if (e.key === "Enter" && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (!open || totalCount === 0) return;
        e.preventDefault();
        const picked = selectByIndex(activeIndex >= 0 ? activeIndex : 0);
        tick().then(() => onCommitFocus?.(picked));
      } else if (e.key === "Escape" && open) {
        e.preventDefault();
        setOpen(false);
      }
    }}
  />
  <button
    type="button"
    class="picker-clear"
    class:show={query.length > 0 && !disabled}
    title="Xóa chọn"
    onclick={() => {
      onSelect(null);
      setOpen(true);
      activeIndex = totalCount > 0 ? 0 : -1;
      inputEl?.focus();
    }}
  >×</button>
  <div id={dropdownId} class="dropdown" class:open={open && !disabled} role="listbox">
    {#if includeNullOption}
      <div
        class="dd-item"
        class:selected={!selectedCode}
        class:is-active={activeIndex === 0}
        role="option"
        aria-selected={!selectedCode}
        onclick={() => {
          onSelect(null);
          setOpen(false);
          tick().then(() => onCommitFocus?.(null));
        }}
      >
        <div class="dd-main">
          <span>{nullLabel}</span>
          <span class="dd-code">NULL</span>
        </div>
        {#if nullSub}
          <div class="dd-sub">{nullSub}</div>
        {/if}
      </div>
    {/if}
    {#if options.length === 0}
      <div class="dd-empty">{emptyText}</div>
    {:else}
      {#each options as opt, idx}
        {@const itemIdx = includeNullOption ? idx + 1 : idx}
        <div
          class="dd-item"
          class:selected={selectedCode === opt.code}
          class:is-active={activeIndex === itemIdx}
          role="option"
          aria-selected={selectedCode === opt.code}
          onclick={() => {
            onSelect(opt);
            setOpen(false);
            tick().then(() => onCommitFocus?.(opt));
          }}
        >
          <div class="dd-main">
            <span>{opt.label}</span>
            <span class="dd-code">{opt.code}</span>
          </div>
          {#if opt.sub}
            <div class="dd-sub">{opt.sub}</div>
          {/if}
        </div>
      {/each}
    {/if}
  </div>
</div>
