<script>
  import {
    formatQty,
    formatMoney,
    parseValidQty,
    getItemUnits,
    getDefaultUnitIndex,
    getUnitFactor,
    calcConvertedQty,
    formatConversionHint,
    roundQty,
    buildVendorShortTitle,
    getItemCategoryName,
    getItemWarehouseName,
    getItemOrderedNoteText,
    hasDraftActivity
  } from "../lib/store.svelte.js";

  let { app, item, onOpenPicker, onFocusNext } = $props();

  let expanded = $state(false);

  const isReceive = $derived(app.state.activeMode === "RECEIVE");
  const draftKey = $derived(app.getDraftKeyForActive(item.code));
  const draft = $derived(
    app.state.drafts[draftKey] || {
      qty: "",
      unitIndex: getDefaultUnitIndex(item, app.state.activeMode),
      unitPrice: undefined,
      manualTotal: "",
      isTotalManual: false,
      note: "",
      costGroupCode: "",
      supplierKey: "",
      supplierCode: "",
      supplierName: "",
      isExpense: false,
      autoAdjust: false
    }
  );

  const units = $derived(getItemUnits(item));
  const activeUnit = $derived(units[draft.unitIndex] || units[0]);
  const validQty = $derived(parseValidQty(draft.qty));
  const hasDraft = $derived(hasDraftActivity(draft));
  const factor = $derived(getUnitFactor(activeUnit));
  const convertedQty = $derived(validQty !== null ? calcConvertedQty(validQty, factor) : 0);
  const showConvert = $derived(validQty !== null && factor !== 1);

  const hasTouchedPrice = $derived(draft.unitPrice !== undefined);
  const suggestedPriceText = $derived(!hasTouchedPrice && roundQty(item.lastUnitPrice) > 0 ? formatQty(item.lastUnitPrice) : "");
  const priceInputValue = $derived(hasTouchedPrice ? String(draft.unitPrice ?? "") : suggestedPriceText);
  const isSuggestedPrice = $derived(!hasTouchedPrice && suggestedPriceText !== "");

  const isManualTotal = $derived(Boolean(draft.isTotalManual));
  const computedLineTotal = $derived(isReceive && validQty !== null ? app.getEffectiveLineTotal(item, draft) : 0);
  const totalInputValue = $derived(
    isReceive ? (isManualTotal ? String(draft.manualTotal ?? "") : computedLineTotal > 0 ? String(roundQty(computedLineTotal)) : "") : ""
  );

  const ordered = $derived(roundQty(item.orderedBaseQty));
  const received = $derived(roundQty(item.receivedBaseQty));
  const remainingToReceive = $derived(app.getRemainingToReceiveBaseQty(item));
  const hideFill = $derived(app.shouldHideFillRemaining(item, draft));
  const suggestedUnitQty = $derived(isReceive && validQty === null && !hideFill ? app.getSuggestedReceiveUnitQty(item, activeUnit, draft) : 0);
  const adjustDelta = $derived(isReceive ? app.calcAutoAdjustBaseQty(item, draft) : 0);
  const showAdjustBtn = $derived(isReceive && ordered > 0 && (roundQty(adjustDelta) !== 0 || Boolean(draft.autoAdjust)));

  const selectedVendor = $derived(app.state.vendors.length > 0 ? app.getCardSelectedVendor(item, draft) : null);
  const costOptions = $derived(app.getCostGroupOptionsForItem(item));
  const resolvedCost = $derived(app.resolveItemCostGroup(item, draft));
  const selectedCostCode = $derived(String(draft.costGroupCode || resolvedCost.code || "").trim().toUpperCase());
  const selectedCostLabel = $derived(costOptions.find((o) => o.code === selectedCostCode)?.name || selectedCostCode || "-- Nhóm chi phí --");

  const compactMetaText = $derived.by(() => {
    const parts = [activeUnit?.label || item.baseUnit || ""];
    if (isReceive) {
      const priceNum = hasTouchedPrice ? parseFloat(draft.unitPrice) : parseFloat(item.lastUnitPrice);
      if (Number.isFinite(priceNum) && priceNum > 0) parts.push(`Giá: ${formatMoney(priceNum)}`);
      if (remainingToReceive > 0) parts.push(`Tồn: ${formatQty(remainingToReceive)}`);
      else if (ordered > 0) parts.push(`Báo: ${formatQty(ordered)}`);
      else if (received > 0) parts.push(`Đã nhận: ${formatQty(received)}`);
    } else {
      if (ordered > 0) parts.push(`Đã báo: ${formatQty(ordered)}`);
      const wh = getItemWarehouseName(item);
      if (wh) parts.push(wh);
    }
    return parts.filter(Boolean).join(" • ");
  });

  function ensureDraft(patch) {
    const cur = {
      qty: "",
      unitIndex: getDefaultUnitIndex(item, app.state.activeMode),
      unitPrice: undefined,
      manualTotal: "",
      isTotalManual: false,
      note: "",
      costGroupCode: "",
      supplierKey: "",
      supplierCode: "",
      supplierName: "",
      isExpense: false,
      autoAdjust: false,
      ...draft,
      ...patch
    };
    if (!hasDraftActivity(cur)) delete app.state.drafts[draftKey];
    else app.state.drafts[draftKey] = cur;
  }

  function onQtyInput(e) {
    const qty = e.currentTarget.value;
    const q = parseFloat(qty);
    let unitPrice = draft.unitPrice;
    let manualTotal = draft.manualTotal ?? "";
    if (draft.isTotalManual) {
      const mt = parseFloat(manualTotal);
      if (Number.isFinite(q) && q > 0 && Number.isFinite(mt) && mt >= 0) unitPrice = String(roundQty(mt / q));
    } else {
      const p = parseFloat(unitPrice !== undefined ? unitPrice : item.lastUnitPrice);
      manualTotal = Number.isFinite(q) && q > 0 && Number.isFinite(p) && p >= 0 ? String(roundQty(q * p)) : "";
    }
    ensureDraft({ qty, unitPrice, manualTotal });
  }

  function onPriceInput(e) {
    const unitPrice = e.currentTarget.value;
    const q = parseFloat(draft.qty);
    const p = parseFloat(unitPrice);
    const manualTotal = Number.isFinite(q) && q > 0 && Number.isFinite(p) && p >= 0 ? String(roundQty(q * p)) : "";
    ensureDraft({ unitPrice, isTotalManual: false, manualTotal });
  }

  function onTotalInput(e) {
    const rawTotal = e.currentTarget.value;
    const mt = parseFloat(rawTotal);
    const valid = String(rawTotal).trim() !== "" && Number.isFinite(mt) && mt >= 0;
    let unitPrice = draft.unitPrice;
    let manualTotal = rawTotal;
    if (valid) {
      const q = parseFloat(draft.qty);
      if (Number.isFinite(q) && q > 0) unitPrice = String(roundQty(mt / q));
    } else {
      const q = parseFloat(draft.qty);
      const p = parseFloat(unitPrice !== undefined ? unitPrice : item.lastUnitPrice);
      manualTotal = Number.isFinite(q) && q > 0 && Number.isFinite(p) && p >= 0 ? String(roundQty(q * p)) : "";
    }
    ensureDraft({ manualTotal, isTotalManual: valid, unitPrice });
  }

  function fillSuggested() {
    if (suggestedUnitQty <= 0) return;
    const hasManual = Boolean(draft.isTotalManual) && String(draft.manualTotal ?? "").trim() !== "" && Number.isFinite(parseFloat(draft.manualTotal));
    const numPrice = parseFloat(draft.unitPrice);
    ensureDraft({
      qty: String(roundQty(suggestedUnitQty)),
      unitPrice: hasManual ? String(roundQty(parseFloat(draft.manualTotal) / suggestedUnitQty)) : draft.unitPrice,
      manualTotal: hasManual ? draft.manualTotal : Number.isFinite(numPrice) && numPrice >= 0 ? String(roundQty(suggestedUnitQty * numPrice)) : (draft.manualTotal ?? "")
    });
  }

  function onQuickAdd(e) {
    e.stopPropagation();
    if (validQty !== null && validQty > 0) {
      ensureDraft({ qty: String(roundQty(validQty)) });
      return;
    }
    if (suggestedUnitQty > 0) {
      fillSuggested();
      return;
    }
    ensureDraft({ qty: "1" });
  }

  function onEntryKeydown(e) {
    if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      onFocusNext?.(e.currentTarget);
    }
  }
</script>

<article class="item-card is-compact-mobile" class:drafted={hasDraft} class:is-expense={isReceive && draft.isExpense} data-card-code={item.code}>
  <div class="compact-mobile-view">
    <div class="compact-card-row-1">
      <div class="compact-title-wrap" onclick={() => (expanded = !expanded)}>
        <span class="code-badge">{item.code}</span>
        <span class="compact-item-name">{item.name}</span>
        {#if isReceive && draft.isExpense}<span class="badge-warn">CP</span>{/if}
      </div>
      <div class="compact-quick-actions">
        <input
          type="number"
          step="any"
          min="0"
          inputmode="decimal"
          placeholder="SL"
          class="compact-qty-input"
          data-entry-input="1"
          value={draft.qty}
          oninput={onQtyInput}
          onkeydown={onEntryKeydown}
        />
        <button
          type="button"
          class="compact-add-btn"
          class:is-drafted={hasDraft}
          title={hasDraft ? "Đã có trong phiếu" : "Thêm nhanh"}
          onclick={onQuickAdd}
        >
          {hasDraft ? "✓" : "+"}
        </button>
      </div>
    </div>

    <div class="compact-card-row-2" onclick={() => (expanded = !expanded)}>
      <span class="compact-meta-text">{compactMetaText}</span>
      <span class="compact-expand-hint">{expanded ? "Thu ▲" : "Sửa ▾"}</span>
    </div>

    {#if expanded}
      <div class="compact-detail-drawer">
        <div class="badges">
          <span class="cat-text">{getItemCategoryName(item)}</span>
          {#if isReceive}
            {#if received > 0 && hideFill}<span class="badge-done">Đã nhận đủ</span>
            {:else if received > 0}<span class="badge-done">Đã có phiếu nhận</span>
            {:else if ordered > 0 || remainingToReceive > 0}<span class="badge-warn">Chờ nhận</span>{/if}
            {#if ordered > 0}<span class="badge-info">Báo: {formatQty(ordered)} {item.baseUnit}</span>{/if}
            {#if remainingToReceive > 0 && !draft.autoAdjust}<span class="badge-warn">Tồn: {formatQty(remainingToReceive)} {item.baseUnit}</span>{/if}
          {:else}
            {#if ordered > 0}<span class="badge-done">Đã báo</span>{:else}<span class="badge-warn">Chưa báo</span>{/if}
          {/if}
        </div>

        {#if units.length > 1}
          <select class="unit-select" value={String(draft.unitIndex ?? 0)} onchange={(e) => ensureDraft({ unitIndex: parseInt(e.currentTarget.value, 10) || 0 })}>
            {#each units as u, idx}
              <option value={String(idx)}>{u.label}{!u.isBase ? ` (×${formatQty(u.factor)})` : ""}</option>
            {/each}
          </select>
        {/if}

        {#if isReceive}
          <div class="compact-detail-grid">
            <input
              type="number"
              step="any"
              min="0"
              inputmode="decimal"
              placeholder="Đơn giá"
              class="qty-input price-input"
              data-suggested-price={isSuggestedPrice ? "1" : undefined}
              value={priceInputValue}
              onpointerdown={() => { if (isSuggestedPrice) ensureDraft({ unitPrice: "" }); }}
              onfocusin={() => { if (isSuggestedPrice) ensureDraft({ unitPrice: "" }); }}
              oninput={onPriceInput}
            />
            <input
              type="number"
              step="any"
              min="0"
              inputmode="decimal"
              placeholder="Thành tiền"
              class="qty-input total-input"
              class:is-manual-total={isManualTotal}
              value={totalInputValue}
              oninput={onTotalInput}
            />
          </div>

          <div class="item-sub-row">
            {#if app.state.vendors.length > 0}
              <button type="button" class="card-vendor-btn" class:has-vendor={Boolean(selectedVendor)} onclick={(e) => onOpenPicker("vendor", item.code, e.currentTarget)}>
                <span class="card-vendor-label">{selectedVendor ? buildVendorShortTitle(selectedVendor) : "Chọn NCC..."}</span>
                <span class="card-vendor-caret">▾</span>
              </button>
            {/if}
            {#if costOptions.length > 0}
              <button type="button" class="card-cost-btn" class:has-cost={Boolean(selectedCostCode)} onclick={(e) => onOpenPicker("cost", item.code, e.currentTarget)}>
                <span class="card-vendor-label">{selectedCostLabel}</span>
                <span class="card-vendor-caret">▾</span>
              </button>
            {/if}
            <div class="card-expense-toggle" class:is-checked={Boolean(draft.isExpense)}>
              <input
                id={`exp_m_${item.code.replace(/[^a-zA-Z0-9_-]/g, "_")}`}
                type="checkbox"
                class="card-expense-checkbox"
                checked={Boolean(draft.isExpense)}
                onchange={(e) => ensureDraft({ isExpense: e.currentTarget.checked })}
              />
              <label class="card-expense-text" for={`exp_m_${item.code.replace(/[^a-zA-Z0-9_-]/g, "_")}`}>Chi phí</label>
            </div>
          </div>
        {/if}

        <input
          type="text"
          class="card-note-input"
          placeholder={isReceive ? "Diễn giải / ghi chú..." : "Ghi chú thêm cho món báo..."}
          value={draft.note ?? ""}
          oninput={(e) => ensureDraft({ note: e.currentTarget.value })}
        />

        {#if isReceive && suggestedUnitQty > 0 && validQty === null}
          <button type="button" class="fill-pending-btn" onclick={fillSuggested}>Điền tồn ({formatQty(suggestedUnitQty)})</button>
        {/if}
        {#if isReceive && showAdjustBtn}
          <button type="button" class="adjust-order-btn" class:is-active={Boolean(draft.autoAdjust)} aria-pressed={draft.autoAdjust ? "true" : "false"} onclick={() => ensureDraft({ autoAdjust: !draft.autoAdjust })}>
            {draft.autoAdjust ? `✓ Đã cân (${adjustDelta > 0 ? "+" : ""}${formatQty(adjustDelta)})` : `Cân báo (${adjustDelta > 0 ? "+" : ""}${formatQty(adjustDelta)})`}
          </button>
        {/if}
      </div>
    {/if}
  </div>

  <div class="item-main desktop-card-view">
    <div class="item-meta" class:is-order-meta={!isReceive}>
      <div class="item-info-col">
        <div class="badges">
          <span class="code-badge">{item.code}</span>
          <span class="cat-text">{getItemCategoryName(item)}</span>
          {#if isReceive}
            {#if received > 0 && hideFill}<span class="badge-done">Đã nhận đủ</span>
            {:else if received > 0}<span class="badge-done">Đã có phiếu nhận</span>
            {:else if ordered > 0 || remainingToReceive > 0}<span class="badge-warn">Chờ nhận</span>{/if}
            {#if ordered > 0}<span class="badge-info">Báo ngày: {formatQty(ordered)} {item.baseUnit}</span>{/if}
            {#if remainingToReceive > 0 && !draft.autoAdjust}<span class="badge-warn">Tồn báo chưa nhận: {formatQty(remainingToReceive)} {item.baseUnit}</span>{/if}
            {#if received > 0}<span class="badge-done">Đã nhận: {formatQty(received)} {item.baseUnit}</span>{/if}
          {:else}
            {#if ordered > 0}<span class="badge-done">Đã báo</span>{:else}<span class="badge-warn">Chưa báo</span>{/if}
            {#if ordered > 0}<span class="badge-info">Báo ngày: {formatQty(ordered)} {item.baseUnit}</span>{/if}
          {/if}
        </div>
        <div class="item-name">{item.name}</div>
        {#if !isReceive && getItemWarehouseName(item)}
          <div class="item-sub">{getItemWarehouseName(item)}</div>
        {/if}
      </div>

      <div class="item-controls-col">
        {#if isReceive && (app.state.vendors.length > 0 || costOptions.length > 0)}
          <div class="item-sub-row">
            {#if app.state.vendors.length > 0}
              <button type="button" class="card-vendor-btn" class:has-vendor={Boolean(selectedVendor)} onclick={(e) => onOpenPicker("vendor", item.code, e.currentTarget)}>
                <span class="card-vendor-label">{selectedVendor ? buildVendorShortTitle(selectedVendor) : "Chọn NCC..."}</span>
                <span class="card-vendor-caret">▾</span>
              </button>
            {/if}
            {#if costOptions.length > 0}
              <button type="button" class="card-cost-btn" class:has-cost={Boolean(selectedCostCode)} onclick={(e) => onOpenPicker("cost", item.code, e.currentTarget)}>
                <span class="card-vendor-label">{selectedCostLabel}</span>
                <span class="card-vendor-caret">▾</span>
              </button>
            {/if}
            <div class="card-expense-toggle" class:is-checked={Boolean(draft.isExpense)}>
              <input
                id={`exp_${item.code.replace(/[^a-zA-Z0-9_-]/g, "_")}`}
                type="checkbox"
                class="card-expense-checkbox"
                checked={Boolean(draft.isExpense)}
                onchange={(e) => ensureDraft({ isExpense: e.currentTarget.checked })}
              />
              <label class="card-expense-text" for={`exp_${item.code.replace(/[^a-zA-Z0-9_-]/g, "_")}`}>Chi phí</label>
            </div>
          </div>
        {/if}

        {#if !isReceive && getItemOrderedNoteText(item)}
          <div class="ordered-note-hint">Đã báo: <span>{getItemOrderedNoteText(item)}</span></div>
        {/if}

        <div class="item-note-row">
          <input
            type="text"
            class="card-note-input"
            placeholder={isReceive ? (draft.isExpense ? "Tên dịch vụ (ĐVT), VD: Sửa bếp (Lần)..." : "Diễn giải / ghi chú...") : "Ghi chú thêm cho món báo..."}
            value={draft.note ?? ""}
            oninput={(e) => ensureDraft({ note: e.currentTarget.value })}
          />
        </div>
      </div>
    </div>

    <div class="qty-box">
      <input
        type="number"
        step="any"
        min="0"
        inputmode="decimal"
        placeholder="0"
        class="qty-input"
        data-entry-input="1"
        value={draft.qty}
        oninput={onQtyInput}
        onkeydown={onEntryKeydown}
      />
      {#if units.length > 1}
        <select class="unit-select" value={String(draft.unitIndex ?? 0)} onchange={(e) => ensureDraft({ unitIndex: parseInt(e.currentTarget.value, 10) || 0 })}>
          {#each units as u, idx}
            <option value={String(idx)}>{u.label}{!u.isBase ? ` (×${formatQty(u.factor)})` : ""}</option>
          {/each}
        </select>
      {:else}
        <div class="unit-hint">ĐVT: <strong>{item.baseUnit}</strong></div>
      {/if}

      {#if isReceive}
        <input
          type="number"
          step="any"
          min="0"
          inputmode="decimal"
          placeholder="Đơn giá"
          class="qty-input price-input"
          data-entry-input="1"
          data-suggested-price={isSuggestedPrice ? "1" : undefined}
          value={priceInputValue}
          onpointerdown={() => { if (isSuggestedPrice) ensureDraft({ unitPrice: "" }); }}
          onfocusin={() => { if (isSuggestedPrice) ensureDraft({ unitPrice: "" }); }}
          oninput={onPriceInput}
          onkeydown={onEntryKeydown}
        />
        <input
          type="number"
          step="any"
          min="0"
          inputmode="decimal"
          placeholder="Thành tiền"
          class="qty-input total-input"
          class:is-manual-total={isManualTotal}
          data-entry-input="1"
          value={totalInputValue}
          oninput={onTotalInput}
          onkeydown={onEntryKeydown}
        />
        {#if suggestedUnitQty > 0 && validQty === null}
          <button type="button" class="fill-pending-btn" onclick={fillSuggested}>Điền tồn ({formatQty(suggestedUnitQty)})</button>
        {/if}
        {#if showAdjustBtn}
          <button type="button" class="adjust-order-btn" class:is-active={Boolean(draft.autoAdjust)} aria-pressed={draft.autoAdjust ? "true" : "false"} onclick={() => ensureDraft({ autoAdjust: !draft.autoAdjust })}>
            {draft.autoAdjust ? `✓ Đã cân (${adjustDelta > 0 ? "+" : ""}${formatQty(adjustDelta)})` : `Cân báo (${adjustDelta > 0 ? "+" : ""}${formatQty(adjustDelta)})`}
          </button>
        {/if}
      {/if}

      <div class="convert-hint" class:hidden={!showConvert}>
        {showConvert ? formatConversionHint(convertedQty, item.baseUnit) : ""}
      </div>
    </div>
  </div>
</article>
