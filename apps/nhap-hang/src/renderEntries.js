import {
  escapeHtml,
  formatQty,
  formatMoney,
} from "@gas-apps/shared-core/format";
import { parseValidQty } from "@gas-apps/shared-core/dateAndNumber";
import {
  getItemUnits,
  getDefaultUnitIndex,
  getUnitFactor,
  calcConvertedQty,
  formatConversionHint,
} from "@gas-apps/shared-core/units";
import {
  state,
  roundQty,
  buildVendorShortTitle,
  getHeaderDefaultVendor,
  getCardSelectedVendor,
  getActiveVoucherCode,
  getActiveOrderVoucherCode,
  getDraftKey,
  getRemainingToReceiveBaseQty,
  shouldHideFillRemaining,
  getSuggestedReceiveUnitQty,
  getItemCategoryName,
  getItemWarehouseName,
  getItemOrderedNoteText,
  getCostGroupOptionsForItem,
  resolveItemCostGroup,
  getFilteredItems,
  getEffectiveLineTotal,
  getPendingEntries,
  hasDraftActivity,
} from "./state.js";

const ORDER_BATCH_SIZE = 40;

function renderCardVendorPickerBtn(item, draft) {
  if (state.vendors.length === 0) return "";
  const selected = getCardSelectedVendor(item, draft);
  const label = selected ? buildVendorShortTitle(selected) : "Chọn NCC...";

  return `
    <button
      type="button"
      class="card-vendor-btn${selected ? " has-vendor" : ""}"
      data-action="pick-vendor"
      data-code="${escapeHtml(item.code)}"
      aria-label="Chọn nhà cung cấp cho ${escapeHtml(item.name)}"
    >
      <span class="card-vendor-label">${escapeHtml(label)}</span>
      <span class="card-vendor-caret">▾</span>
    </button>
  `;
}

function renderCardCostGroupBtn(item, draft) {
  const options = getCostGroupOptionsForItem(item);
  if (options.length === 0) return "";

  const resolved = resolveItemCostGroup(item, draft);
  const selectedCode = String(
    (draft && draft.costGroupCode) || resolved.code || "",
  )
    .trim()
    .toUpperCase();
  const foundOpt = selectedCode
    ? options.find((o) => o.code === selectedCode)
    : null;
  const label = foundOpt ? foundOpt.name : selectedCode || "-- Nhóm chi phí --";

  return `
    <button
      type="button"
      class="card-cost-btn${selectedCode ? " has-cost" : ""}"
      data-action="pick-cost"
      data-code="${escapeHtml(item.code)}"
      aria-label="Chọn nhóm chi phí cho ${escapeHtml(item.name)}"
    >
      <span class="card-vendor-label">${escapeHtml(label)}</span>
      <span class="card-vendor-caret">▾</span>
    </button>
  `;
}

function renderCardExpenseCheckbox(item, draft) {
  const checked = Boolean(draft && draft.isExpense);
  const safeCode = String(item.code || "").replace(/[^a-zA-Z0-9_-]/g, "_");
  const inputId = `exp_${safeCode}`;

  return `
    <div
      class="card-expense-toggle${checked ? " is-checked" : ""}"
      data-expense-label-code="${escapeHtml(item.code)}"
    >
      <input
        id="${escapeHtml(inputId)}"
        type="checkbox"
        class="card-expense-checkbox"
        data-action="expense"
        data-code="${escapeHtml(item.code)}"
        ${checked ? "checked" : ""}
      />
      <label class="card-expense-text" for="${escapeHtml(inputId)}">Chi phí</label>
    </div>
  `;
}

function calcLiveAdjustDeltaBaseQty(item, draft) {
  if (!item) return 0;
  const ordered = roundQty(item.orderedBaseQty);
  if (ordered <= 0) return 0;

  const received = roundQty(
    item.receivedBaseQty !== undefined
      ? item.receivedBaseQty
      : item.receivedOnDateQty,
  );
  const units = getItemUnits(item);
  const activeUnit = units[(draft && draft.unitIndex) || 0] || units[0];
  const factor = getUnitFactor(activeUnit);
  const validQty = draft ? parseValidQty(draft.qty) : null;
  const addedReceived =
    validQty !== null ? calcConvertedQty(validQty, factor) : 0;
  const totalReceived = roundQty(received + addedReceived);

  return roundQty(totalReceived - ordered);
}

function renderAdjustOrderBtn(item, draft, adjustDelta) {
  const ordered = roundQty(item.orderedBaseQty);
  const isActive = Boolean(draft && draft.autoAdjust);
  const showAdjustBtn =
    ordered > 0 && (roundQty(adjustDelta) !== 0 || isActive);
  if (!showAdjustBtn) return "";

  const deltaText = `${adjustDelta > 0 ? "+" : ""}${formatQty(adjustDelta)}`;
  const btnLabel = isActive
    ? `✓ Đã cân (${deltaText})`
    : `Cân báo (${deltaText})`;

  return `
    <button
      type="button"
      class="adjust-order-btn${isActive ? " is-active" : ""}"
      data-action="toggle-adjust"
      data-code="${escapeHtml(item.code)}"
      aria-pressed="${isActive ? "true" : "false"}"
      aria-label="Cân bằng số báo cho ${escapeHtml(item.name)}"
    >${escapeHtml(btnLabel)}</button>
  `;
}

function findCostCodeLabelOnly(code) {
  const clean = String(code || "")
    .trim()
    .toUpperCase();
  if (!clean) return { code: "", name: "" };
  const found = (state.costGroups || []).find(
    (c) =>
      String(c.code || "")
        .trim()
        .toUpperCase() === clean,
  );
  return {
    code: clean,
    name: found ? String(found.name || clean).trim() : clean,
  };
}

export function renderOrderComposerAndLines(el) {
  const isOrder = state.activeMode === "ORDER";
  el.orderComposerCard?.classList.toggle("hidden", !isOrder);
  if (!isOrder) return;

  const isDesktop = window.innerWidth >= 900;
  const showCards = !isDesktop || Boolean(state.showOrderCardsOnDesktop);
  if (el.toggleOrderCardsBtn) {
    el.toggleOrderCardsBtn.classList.toggle("hidden", !isDesktop);
    el.toggleOrderCardsBtn.textContent = showCards
      ? "Ẩn danh sách mặt hàng"
      : "Hiện danh sách mặt hàng";
  }

  const orderVoucher = getActiveOrderVoucherCode();
  if (el.orderVoucherPreview) {
    el.orderVoucherPreview.textContent = orderVoucher
      ? `Phiếu báo: ${orderVoucher}`
      : "";
  }

  const comp = state.orderComposer || {};
  const selectedItem = comp.itemCode
    ? state.items.find((i) => i.code === comp.itemCode)
    : null;

  if (el.orderComposerItemPickerLabel) {
    el.orderComposerItemPickerLabel.textContent = selectedItem
      ? `${selectedItem.code} - ${selectedItem.name}`
      : "-- Tìm & chọn mặt hàng cần báo --";
  }
  el.orderComposerItemPickerBtn?.classList.toggle(
    "has-vendor",
    Boolean(selectedItem),
  );

  if (el.orderComposerUnitSelect) {
    if (selectedItem) {
      const units = getItemUnits(selectedItem);
      const safeIdx =
        Number.isInteger(comp.unitIndex) &&
        comp.unitIndex >= 0 &&
        comp.unitIndex < units.length
          ? comp.unitIndex
          : getDefaultUnitIndex(selectedItem, "ORDER");
      el.orderComposerUnitSelect.disabled = false;
      el.orderComposerUnitSelect.innerHTML = units
        .map(
          (u, idx) =>
            `<option value="${idx}"${idx === safeIdx ? " selected" : ""}>${escapeHtml(
              u.label,
            )}${!u.isBase ? ` (×${escapeHtml(formatQty(u.factor))})` : ""}</option>`,
        )
        .join("");
    } else {
      el.orderComposerUnitSelect.disabled = true;
      el.orderComposerUnitSelect.innerHTML = `<option value="">ĐVT</option>`;
    }
  }

  if (
    el.orderComposerQtyInput &&
    document.activeElement !== el.orderComposerQtyInput &&
    el.orderComposerQtyInput.value !== String(comp.qty ?? "")
  ) {
    el.orderComposerQtyInput.value = String(comp.qty ?? "");
  }

  if (
    el.orderComposerNoteInput &&
    document.activeElement !== el.orderComposerNoteInput &&
    el.orderComposerNoteInput.value !== String(comp.note ?? "")
  ) {
    el.orderComposerNoteInput.value = String(comp.note ?? "");
  }

  const pendingEntries = getPendingEntries();
  if (el.orderLineCount) {
    el.orderLineCount.textContent = String(pendingEntries.length);
  }

  if (!el.orderLinesContainer) return;

  if (pendingEntries.length === 0) {
    el.orderLinesContainer.innerHTML = `<div class="voucher-lines-empty">Chưa có dòng báo hàng nào. Chọn mặt hàng ở trên hoặc nhập trực tiếp trên danh sách bên dưới.</div>`;
    return;
  }

  el.orderLinesContainer.innerHTML = pendingEntries
    .map((entry) => {
      const metaParts = [
        `${formatQty(entry.qty)} ${entry.unitLabel || entry.baseUnit || ""}`,
      ];
      if (entry.warehouse) {
        metaParts.push(entry.warehouse);
      }
      if (entry.note) {
        metaParts.push(entry.note);
      }

      return `
        <div class="voucher-line-row">
          <div class="voucher-line-main">
            <div class="voucher-line-top">
              <span class="code-badge">${escapeHtml(entry.code)}</span>
              <span class="badge-info">Báo hàng</span>
              <span class="voucher-line-name">${escapeHtml(entry.name)}</span>
            </div>
            <div class="voucher-line-sub">${escapeHtml(metaParts.join(" • "))}</div>
          </div>
          <button
            type="button"
            class="voucher-line-remove"
            data-remove-line-code="${escapeHtml(entry.code)}"
            data-remove-line-mode="order"
            title="Xóa dòng báo hàng"
            aria-label="Xóa dòng ${escapeHtml(entry.name)}"
          >✕</button>
        </div>
      `;
    })
    .join("");
}

export function renderVoucherComposerAndLines(el) {
  const isReceive = state.activeMode === "RECEIVE";
  el.receiveSetupBar?.classList.toggle("hidden", !isReceive);
  el.orderStaffBar?.classList.toggle("hidden", isReceive);
  el.receiveComposerCard?.classList.toggle("hidden", !isReceive);

  renderOrderComposerAndLines(el);

  if (!isReceive) return;

  const isDesktop = window.innerWidth >= 900;
  const showCards = !isDesktop || Boolean(state.showReceiveCardsOnDesktop);
  if (el.toggleReceiveCardsBtn) {
    el.toggleReceiveCardsBtn.classList.toggle("hidden", !isDesktop);
    el.toggleReceiveCardsBtn.textContent = showCards
      ? "Ẩn danh sách gợi ý"
      : "Hiện danh sách gợi ý";
  }

  const voucherCode = getActiveVoucherCode();
  if (
    el.voucherCodeInput &&
    document.activeElement !== el.voucherCodeInput &&
    el.voucherCodeInput.value !== voucherCode
  ) {
    el.voucherCodeInput.value = voucherCode;
  }

  if (el.composerVoucherPreview) {
    el.composerVoucherPreview.textContent = voucherCode
      ? `Phiếu: ${voucherCode}`
      : "";
  }

  const headerVendor = getHeaderDefaultVendor();
  if (el.headerVendorPickerLabel) {
    el.headerVendorPickerLabel.textContent = headerVendor
      ? buildVendorShortTitle(headerVendor)
      : "Tất cả / Chọn từng dòng";
  }
  el.headerVendorPickerBtn?.classList.toggle(
    "has-vendor",
    Boolean(headerVendor),
  );

  const comp = state.composer || {};
  const selectedItem = comp.itemCode
    ? state.items.find((i) => i.code === comp.itemCode)
    : null;

  if (el.composerItemPickerLabel) {
    el.composerItemPickerLabel.textContent = selectedItem
      ? `${selectedItem.code} - ${selectedItem.name}`
      : "-- Tìm & chọn mặt hàng để thêm --";
  }
  el.composerItemPickerBtn?.classList.toggle(
    "has-vendor",
    Boolean(selectedItem),
  );

  if (el.composerUnitSelect) {
    if (selectedItem) {
      const units = getItemUnits(selectedItem);
      const safeIdx =
        Number.isInteger(comp.unitIndex) &&
        comp.unitIndex >= 0 &&
        comp.unitIndex < units.length
          ? comp.unitIndex
          : getDefaultUnitIndex(selectedItem, "RECEIVE");
      el.composerUnitSelect.disabled = false;
      el.composerUnitSelect.innerHTML = units
        .map(
          (u, idx) =>
            `<option value="${idx}"${idx === safeIdx ? " selected" : ""}>${escapeHtml(
              u.label,
            )}${!u.isBase ? ` (×${escapeHtml(formatQty(u.factor))})` : ""}</option>`,
        )
        .join("");
    } else {
      el.composerUnitSelect.disabled = true;
      el.composerUnitSelect.innerHTML = `<option value="">ĐVT</option>`;
    }
  }

  const resolvedCost = selectedItem
    ? resolveItemCostGroup(selectedItem, { costGroupCode: comp.costGroupCode })
    : findCostCodeLabelOnly(comp.costGroupCode);

  if (el.composerCostPickerLabel) {
    el.composerCostPickerLabel.textContent = resolvedCost.name || "Mặc định";
  }
  el.composerCostPickerBtn?.classList.toggle(
    "has-cost",
    Boolean(resolvedCost.code),
  );

  if (
    el.composerQtyInput &&
    document.activeElement !== el.composerQtyInput &&
    el.composerQtyInput.value !== String(comp.qty ?? "")
  ) {
    el.composerQtyInput.value = String(comp.qty ?? "");
  }

  const compQty = parseFloat(comp.qty);
  const effectiveCompPrice =
    comp.unitPrice !== undefined && String(comp.unitPrice ?? "").trim() !== ""
      ? String(comp.unitPrice ?? "")
      : selectedItem && roundQty(selectedItem.lastUnitPrice) > 0
        ? String(roundQty(selectedItem.lastUnitPrice))
        : "";

  if (
    el.composerPriceInput &&
    document.activeElement !== el.composerPriceInput &&
    el.composerPriceInput.value !== effectiveCompPrice
  ) {
    el.composerPriceInput.value = effectiveCompPrice;
  }

  const compPriceNum = parseFloat(effectiveCompPrice);
  const compManualTotalNum = parseFloat(comp.manualTotal);
  const hasCompManualTotal =
    Boolean(comp.isTotalManual) &&
    String(comp.manualTotal ?? "").trim() !== "" &&
    Number.isFinite(compManualTotalNum) &&
    compManualTotalNum >= 0;
  const computedCompTotal = hasCompManualTotal
    ? roundQty(compManualTotalNum)
    : Number.isFinite(compQty) &&
        compQty > 0 &&
        Number.isFinite(compPriceNum) &&
        compPriceNum >= 0
      ? roundQty(compQty * compPriceNum)
      : 0;

  if (
    el.composerTotalInput &&
    document.activeElement !== el.composerTotalInput
  ) {
    const nextTotalText = hasCompManualTotal
      ? String(comp.manualTotal ?? "")
      : computedCompTotal > 0
        ? String(computedCompTotal)
        : "";
    if (el.composerTotalInput.value !== nextTotalText) {
      el.composerTotalInput.value = nextTotalText;
    }
  }
  el.composerTotalInput?.classList.toggle(
    "is-manual-total",
    Boolean(hasCompManualTotal),
  );

  if (
    el.composerNoteInput &&
    document.activeElement !== el.composerNoteInput &&
    el.composerNoteInput.value !== String(comp.note ?? "")
  ) {
    el.composerNoteInput.value = String(comp.note ?? "");
  }

  if (
    el.composerExpenseCheck &&
    el.composerExpenseCheck.checked !== Boolean(comp.isExpense)
  ) {
    el.composerExpenseCheck.checked = Boolean(comp.isExpense);
  }

  const pendingEntries = getPendingEntries();
  if (el.voucherLineCount) {
    el.voucherLineCount.textContent = String(pendingEntries.length);
  }

  const totalAmount = pendingEntries.reduce(
    (sum, entry) => sum + (Number(entry.lineTotal) || 0),
    0,
  );
  if (el.voucherGrandTotal) {
    el.voucherGrandTotal.textContent = formatMoney(totalAmount);
  }

  if (!el.voucherLinesContainer) return;

  if (pendingEntries.length === 0) {
    el.voucherLinesContainer.innerHTML = `<div class="voucher-lines-empty">Chưa có dòng nào trong phiếu. Chọn mặt hàng ở trên và nhấn + Thêm vào phiếu.</div>`;
    return;
  }

  el.voucherLinesContainer.innerHTML = pendingEntries
    .map((entry) => {
      const isAdjust = entry.mode === "adjust";
      const badgeClass = isAdjust
        ? "badge-info"
        : entry.isExpense
          ? "badge-warn"
          : "badge-done";
      const typeLabel = isAdjust
        ? "Cân báo"
        : entry.isExpense
          ? "Chi phí"
          : "Nhận hàng";
      const qtyPrefix = isAdjust && entry.qty > 0 ? "+" : "";
      const metaParts = [
        `${qtyPrefix}${formatQty(entry.qty)} ${entry.unitLabel || entry.baseUnit || ""}`,
      ];
      if (!isAdjust && entry.unitPrice > 0) {
        metaParts.push(`ĐG: ${formatMoney(entry.unitPrice)}`);
      }
      if (!isAdjust && entry.lineTotal > 0) {
        metaParts.push(`TT: ${formatMoney(entry.lineTotal)}`);
      }
      if (entry.supplierName) {
        metaParts.push(`NCC: ${entry.supplierName}`);
      }
      if (entry.costGroupName) {
        metaParts.push(`CP: ${entry.costGroupName}`);
      }
      if (entry.note) {
        metaParts.push(entry.note);
      }

      return `
        <div class="voucher-line-row">
          <div class="voucher-line-main">
            <div class="voucher-line-top">
              <span class="code-badge">${escapeHtml(entry.code)}</span>
              <span class="${badgeClass}">${escapeHtml(typeLabel)}</span>
              <span class="voucher-line-name">${escapeHtml(entry.name)}</span>
            </div>
            <div class="voucher-line-sub">${escapeHtml(metaParts.join(" • "))}</div>
          </div>
          <button
            type="button"
            class="voucher-line-remove"
            data-remove-line-code="${escapeHtml(entry.code)}"
            data-remove-line-mode="${escapeHtml(entry.mode || "receive")}"
            title="Xóa dòng khỏi phiếu"
            aria-label="Xóa dòng ${escapeHtml(entry.name)}"
          >✕</button>
        </div>
      `;
    })
    .join("");
}

export function renderEntriesView(
  el,
  { onRetry = null, onScheduleViewport = null } = {},
) {
  renderVoucherComposerAndLines(el);

  if (!el.listContainer) return;

  const isReceive = state.activeMode === "RECEIVE";
  const isOrder = state.activeMode === "ORDER";
  const isDesktop = window.innerWidth >= 900;
  const hideReceiveCardsOnDesktop =
    isReceive && isDesktop && !Boolean(state.showReceiveCardsOnDesktop);
  const hideOrderCardsOnDesktop =
    isOrder && isDesktop && state.showOrderCardsOnDesktop === false;
  const hideCards = hideReceiveCardsOnDesktop || hideOrderCardsOnDesktop;

  el.listContainer.classList.toggle("hidden", hideCards);
  if (hideCards) {
    onScheduleViewport?.();
    return;
  }

  if (state.loading) {
    el.listContainer.innerHTML = `<div class="state-box">${escapeHtml(state.statusText)}</div>`;
    onScheduleViewport?.();
    return;
  }

  if (state.errorMsg) {
    el.listContainer.innerHTML = `
      <div class="error-box">
        <div><strong>Lỗi tải dữ liệu:</strong></div>
        <div style="margin-top:4px;">${escapeHtml(state.errorMsg)}</div>
        <button type="button" id="inlineRetryBtn" class="retry-btn">Thử tải lại</button>
      </div>
    `;
    const retryBtn = document.getElementById("inlineRetryBtn");
    if (retryBtn && typeof onRetry === "function") {
      retryBtn.addEventListener("click", () => onRetry(true));
    }
    onScheduleViewport?.();
    return;
  }

  const allItems = getFilteredItems();
  if (allItems.length === 0) {
    el.listContainer.innerHTML = `<div class="state-box">Không tìm thấy mặt hàng phù hợp.</div>`;
    onScheduleViewport?.();
    return;
  }

  const hasSearchOrFilter =
    Boolean(String(state.searchQuery || "").trim()) ||
    String(state.itemGroupFilter || "ALL") !== "ALL" ||
    String(state.statusFilter || "ALL") !== "ALL";

  const currentLimit =
    Number.isInteger(state.orderRenderLimit) && state.orderRenderLimit > 0
      ? state.orderRenderLimit
      : ORDER_BATCH_SIZE;
  const visibleLimit = hasSearchOrFilter
    ? Math.max(currentLimit, 120)
    : currentLimit;
  const items = allItems.slice(0, visibleLimit);
  const remainingCount = Math.max(0, allItems.length - items.length);

  const cardsHtml = items
    .map((item) => {
      const units = getItemUnits(item);
      const draftKey = getDraftKey(item.code, state.activeMode);
      const draft = state.drafts[draftKey] || {
        qty: "",
        unitIndex: getDefaultUnitIndex(item, state.activeMode),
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
      };
      const activeUnit = units[draft.unitIndex] || units[0];
      const validQty = parseValidQty(draft.qty);
      const hasDraft = hasDraftActivity(draft);
      const factor = getUnitFactor(activeUnit);
      const convertedQty =
        validQty !== null ? calcConvertedQty(validQty, factor) : 0;
      const showConvert = validQty !== null && factor !== 1;

      const hasTouchedPrice = draft && draft.unitPrice !== undefined;
      const suggestedPriceText =
        !hasTouchedPrice && roundQty(item.lastUnitPrice) > 0
          ? formatQty(item.lastUnitPrice)
          : "";
      const priceInputValue = hasTouchedPrice
        ? String(draft.unitPrice ?? "")
        : suggestedPriceText;
      const isSuggestedPrice = !hasTouchedPrice && suggestedPriceText !== "";

      const isManualTotal = Boolean(draft && draft.isTotalManual);
      const computedLineTotal =
        isReceive && validQty !== null ? getEffectiveLineTotal(item, draft) : 0;
      const totalInputValue = isReceive
        ? isManualTotal
          ? String(draft.manualTotal ?? "")
          : computedLineTotal > 0
            ? String(roundQty(computedLineTotal))
            : ""
        : "";

      const ordered = roundQty(item.orderedBaseQty);
      const orderedNoteText = !isReceive ? getItemOrderedNoteText(item) : "";
      const received = roundQty(item.receivedBaseQty);
      const remainingToReceive = getRemainingToReceiveBaseQty(item);
      const hideFill = shouldHideFillRemaining(item, draft);
      const hasOrderActivity = ordered > 0 || remainingToReceive > 0;
      const warehouseName = getItemWarehouseName(item);

      const statusBadge = isReceive
        ? received > 0 && hideFill
          ? `<span class="badge-done">Đã nhận đủ</span>`
          : received > 0
            ? `<span class="badge-done">Đã có phiếu nhận</span>`
            : hasOrderActivity
              ? `<span class="badge-warn">Chờ nhận</span>`
              : ""
        : ordered > 0
          ? `<span class="badge-done">Đã báo</span>`
          : `<span class="badge-warn">Chưa báo</span>`;

      const orderedBadge =
        ordered > 0
          ? `<span class="badge-info">Báo ngày: ${escapeHtml(formatQty(ordered))} ${escapeHtml(item.baseUnit)}</span>`
          : "";
      const pendingBadge =
        isReceive && remainingToReceive > 0 && !draft.autoAdjust
          ? `<span class="badge-warn">Tồn báo chưa nhận: ${escapeHtml(formatQty(remainingToReceive))} ${escapeHtml(item.baseUnit)}</span>`
          : "";
      const receivedBadge =
        isReceive && received > 0
          ? `<span class="badge-done">Đã nhận: ${escapeHtml(formatQty(received))} ${escapeHtml(item.baseUnit)}</span>`
          : "";

      const unitControl =
        units.length > 1
          ? `<select class="unit-select" data-action="unit" data-code="${escapeHtml(item.code)}">
              ${units
                .map(
                  (u, idx) =>
                    `<option value="${idx}"${idx === Number(draft.unitIndex || 0) ? " selected" : ""}>${escapeHtml(
                      u.label,
                    )}${!u.isBase ? ` (×${escapeHtml(formatQty(u.factor))})` : ""}</option>`,
                )
                .join("")}
            </select>`
          : `<div class="unit-hint">ĐVT: <strong>${escapeHtml(item.baseUnit)}</strong></div>`;

      const suggestedUnitQty =
        isReceive && validQty === null && !hideFill
          ? getSuggestedReceiveUnitQty(item, activeUnit, draft)
          : 0;
      const fillPendingBtn =
        isReceive && !hideFill && suggestedUnitQty > 0 && validQty === null
          ? `<button type="button" class="fill-pending-btn" data-action="fill-suggested" data-code="${escapeHtml(item.code)}">Điền tồn (${escapeHtml(formatQty(suggestedUnitQty))})</button>`
          : "";

      const adjustDelta = isReceive
        ? calcLiveAdjustDeltaBaseQty(item, draft)
        : 0;
      const adjustOrderBtn = isReceive
        ? renderAdjustOrderBtn(item, draft, adjustDelta)
        : "";

      const priceControl = isReceive
        ? `<input
            type="number"
            step="any"
            min="0"
            inputmode="decimal"
            placeholder="Đơn giá"
            class="qty-input price-input"
            data-action="price"
            data-code="${escapeHtml(item.code)}"${isSuggestedPrice ? ' data-suggested-price="1"' : ""}
            value="${escapeHtml(priceInputValue)}"
          />`
        : "";

      const totalControl = isReceive
        ? `<input
            type="number"
            step="any"
            min="0"
            inputmode="decimal"
            placeholder="Thành tiền"
            class="qty-input total-input${isManualTotal ? " is-manual-total" : ""}"
            data-action="total"
            data-code="${escapeHtml(item.code)}"
            value="${escapeHtml(totalInputValue)}"
          />`
        : "";

      const cardVendorBtn = isReceive
        ? renderCardVendorPickerBtn(item, draft)
        : "";
      const cardCostBtn = isReceive ? renderCardCostGroupBtn(item, draft) : "";
      const cardExpenseToggle = isReceive
        ? renderCardExpenseCheckbox(item, draft)
        : "";
      const notePlaceholder = isReceive
        ? draft.isExpense
          ? "Tên dịch vụ (ĐVT), VD: Sửa bếp (Lần)..."
          : "Diễn giải / ghi chú..."
        : "Ghi chú thêm cho món báo...";

      const orderedNoteHtml =
        !isReceive && orderedNoteText
          ? `<div class="ordered-note-hint">Đã báo: <span>${escapeHtml(orderedNoteText)}</span></div>`
          : "";

      const noteInputHtml = `
        <div class="item-note-row">
          <input
            type="text"
            class="card-note-input"
            data-action="note"
            data-code="${escapeHtml(item.code)}"
            placeholder="${escapeHtml(notePlaceholder)}"
            value="${escapeHtml(draft.note ?? "")}"
          />
        </div>
      `;

      const hasSubRow = Boolean(
        isReceive && (cardVendorBtn || cardCostBtn || cardExpenseToggle),
      );

      return `
        <article class="item-card${hasDraft ? " drafted" : ""}${isReceive && draft.isExpense ? " is-expense" : ""}" data-card-code="${escapeHtml(item.code)}">
          <div class="item-main">
            <div class="item-meta${isReceive ? "" : " is-order-meta"}">
              <div class="item-info-col">
                <div class="badges">
                  <span class="code-badge">${escapeHtml(item.code)}</span>
                  <span class="cat-text">${escapeHtml(getItemCategoryName(item))}</span>
                  ${statusBadge}
                  ${orderedBadge}
                  ${pendingBadge}
                  ${receivedBadge}
                </div>
                <div class="item-name">${escapeHtml(item.name)}</div>
                ${
                  !isReceive && warehouseName
                    ? `<div class="item-sub">${escapeHtml(warehouseName)}</div>`
                    : ""
                }
              </div>
              <div class="item-controls-col">
                ${
                  hasSubRow
                    ? `<div class="item-sub-row">
                        ${cardVendorBtn}
                        ${cardCostBtn}
                        ${cardExpenseToggle}
                      </div>`
                    : ""
                }
                ${orderedNoteHtml}
                ${noteInputHtml}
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
                data-action="qty"
                data-code="${escapeHtml(item.code)}"
                value="${escapeHtml(draft.qty)}"
              />
              ${unitControl}
              ${priceControl}
              ${totalControl}
              ${fillPendingBtn}
              ${adjustOrderBtn}
              <div class="convert-hint${showConvert ? "" : " hidden"}" data-convert-code="${escapeHtml(item.code)}">
                ${showConvert ? escapeHtml(formatConversionHint(convertedQty, item.baseUnit)) : ""}
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  const loadMoreHtml =
    remainingCount > 0
      ? `<div class="load-more-wrap" style="padding:12px;text-align:center;">
          <button
            type="button"
            id="loadMoreOrderItemsBtn"
            class="mini-btn"
            data-action="load-more-items"
          >Hiện thêm ${escapeHtml(String(Math.min(remainingCount, ORDER_BATCH_SIZE)))} mặt hàng (còn ${escapeHtml(String(remainingCount))})</button>
        </div>`
      : "";

  el.listContainer.innerHTML = cardsHtml + loadMoreHtml;

  const loadMoreBtn = document.getElementById("loadMoreOrderItemsBtn");
  if (loadMoreBtn) {
    loadMoreBtn.addEventListener("click", () => {
      state.orderRenderLimit = visibleLimit + ORDER_BATCH_SIZE;
      renderEntriesView(el, {
        onRetry,
        onScheduleViewport,
      });
    });
  }

  onScheduleViewport?.();
}

export function syncCardLiveState(el, code) {
  renderVoucherComposerAndLines(el);
  if (!el.listContainer) return;
  const card = el.listContainer.querySelector(
    `[data-card-code="${CSS.escape(code)}"]`,
  );
  if (!card) return;
  const item = state.items.find((i) => i.code === code);
  if (!item) return;

  const units = getItemUnits(item);
  const draft = state.drafts[getDraftKey(code, state.activeMode)] || {
    qty: "",
    unitIndex: getDefaultUnitIndex(item, state.activeMode),
    unitPrice: undefined,
    manualTotal: "",
    isTotalManual: false,
    note: "",
    costGroupCode: "",
    isExpense: false,
    autoAdjust: false,
  };
  const activeUnit = units[draft.unitIndex] || units[0];
  const validQty = parseValidQty(draft.qty);
  const hasDraft = hasDraftActivity(draft);
  const factor = getUnitFactor(activeUnit);
  const convertedQty =
    validQty !== null ? calcConvertedQty(validQty, factor) : 0;
  const showConvert = validQty !== null && factor !== 1;

  card.classList.toggle("drafted", hasDraft);
  card.classList.toggle(
    "is-expense",
    state.activeMode === "RECEIVE" && Boolean(draft.isExpense),
  );

  const expenseLabel = card.querySelector(
    `[data-expense-label-code="${CSS.escape(code)}"]`,
  );
  if (expenseLabel) {
    expenseLabel.classList.toggle("is-checked", Boolean(draft.isExpense));
  }
  const expenseInput = card.querySelector(
    `input[data-action="expense"][data-code="${CSS.escape(code)}"]`,
  );
  if (expenseInput && expenseInput.checked !== Boolean(draft.isExpense)) {
    expenseInput.checked = Boolean(draft.isExpense);
  }

  const noteInput = card.querySelector(
    `input[data-action="note"][data-code="${CSS.escape(code)}"]`,
  );
  if (noteInput && state.activeMode === "RECEIVE") {
    noteInput.placeholder = draft.isExpense
      ? "Tên dịch vụ (ĐVT), VD: Sửa bếp (Lần)..."
      : "Diễn giải / ghi chú...";
  }

  const activeEl = document.activeElement;
  if (state.activeMode === "RECEIVE") {
    const priceInput = card.querySelector(
      `input[data-action="price"][data-code="${CSS.escape(code)}"]`,
    );
    if (
      priceInput &&
      activeEl !== priceInput &&
      draft.unitPrice !== undefined
    ) {
      const nextPriceStr = String(draft.unitPrice ?? "");
      if (priceInput.value !== nextPriceStr) {
        priceInput.value = nextPriceStr;
      }
    }

    const totalInput = card.querySelector(
      `input[data-action="total"][data-code="${CSS.escape(code)}"]`,
    );
    if (totalInput) {
      const isManualTotal = Boolean(draft.isTotalManual);
      totalInput.classList.toggle("is-manual-total", isManualTotal);
      if (activeEl !== totalInput) {
        const computedLineTotal =
          validQty !== null ? getEffectiveLineTotal(item, draft) : 0;
        const nextTotalStr = isManualTotal
          ? String(draft.manualTotal ?? "")
          : computedLineTotal > 0
            ? String(roundQty(computedLineTotal))
            : "";
        if (totalInput.value !== nextTotalStr) {
          totalInput.value = nextTotalStr;
        }
      }
    }
  }

  const convertEl = card.querySelector(
    `[data-convert-code="${CSS.escape(code)}"]`,
  );
  if (convertEl) {
    convertEl.textContent = showConvert
      ? formatConversionHint(convertedQty, item.baseUnit)
      : "";
    convertEl.classList.toggle("hidden", !showConvert);
  }

  if (state.activeMode === "RECEIVE") {
    const qtyBox = card.querySelector(".qty-box");
    const adjustDelta = calcLiveAdjustDeltaBaseQty(item, draft);
    const nextBtnHtml = renderAdjustOrderBtn(item, draft, adjustDelta);
    const existingBtn = card.querySelector(
      'button[data-action="toggle-adjust"]',
    );

    if (nextBtnHtml) {
      if (existingBtn) {
        existingBtn.outerHTML = nextBtnHtml;
      } else if (qtyBox) {
        const convertHintEl = qtyBox.querySelector(
          `[data-convert-code="${CSS.escape(code)}"]`,
        );
        if (convertHintEl) {
          convertHintEl.insertAdjacentHTML("beforebegin", nextBtnHtml);
        } else {
          qtyBox.insertAdjacentHTML("beforeend", nextBtnHtml);
        }
      }
    } else if (existingBtn) {
      existingBtn.remove();
    }
  }
}
