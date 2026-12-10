import {
  state,
  roundQty,
  formatQty,
  formatMoney,
  getItemCategoryName,
  getSummaryItems,
} from "./state.js";

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderSummaryView(el, { onScheduleViewport = null } = {}) {
  const items = getSummaryItems();
  let orderItemsCount = 0;
  let receiveItemsCount = 0;
  let totalReceiveValue = 0;

  items.forEach((i) => {
    const ordered = roundQty(i.orderedBaseQty);
    const received = roundQty(i.receivedBaseQty);
    const recVal = Number(i.receivedValue) || 0;
    if (ordered > 0) orderItemsCount += 1;
    if (received > 0) receiveItemsCount += 1;
    totalReceiveValue += recVal;
  });

  if (el.statDate) el.statDate.textContent = state.date || "-";
  if (el.statOrderCount)
    el.statOrderCount.textContent = `${orderItemsCount} món`;
  if (el.statReceiveCount)
    el.statReceiveCount.textContent = `${receiveItemsCount} món`;
  if (el.statReceiveValue) {
    el.statReceiveValue.textContent = `${formatMoney(totalReceiveValue)} đ`;
  }

  if (!el.summaryContainer) return;

  if (state.loading) {
    el.summaryContainer.innerHTML = `<div class="state-box">${escapeHtml(state.statusText)}</div>`;
    onScheduleViewport?.();
    return;
  }

  if (items.length === 0) {
    el.summaryContainer.innerHTML = `<div class="state-box">Không có mặt hàng phát sinh báo/nhận phù hợp với tìm kiếm.</div>`;
    onScheduleViewport?.();
    return;
  }

  el.summaryContainer.innerHTML = items
    .map((item) => {
      const ordered = roundQty(item.orderedBaseQty);
      const received = roundQty(item.receivedBaseQty);
      const pending = roundQty(item.pendingOrderQty);
      const recVal = Number(item.receivedValue) || 0;
      const lastPrice = Number(item.lastUnitPrice) || 0;
      const diff = roundQty(received - ordered);
      const diffClass =
        diff < 0 ? "text-danger" : diff > 0 ? "text-primary" : "text-muted";
      const statusBadge =
        received > 0 && diff >= 0
          ? `<span class="badge-done">Đã nhận đủ</span>`
          : received > 0
            ? `<span class="badge-warn">Nhận một phần</span>`
            : pending > 0
              ? `<span class="badge-warn">Chờ nhận</span>`
              : ordered > 0
                ? `<span class="badge-warn">Chưa nhận</span>`
                : `<span class="badge-muted">Có tồn báo</span>`;

      const valueRow =
        recVal > 0 || lastPrice > 0
          ? `<div class="summary-value-line">
              <span>${lastPrice > 0 ? `Đơn giá gần nhất: ${escapeHtml(formatMoney(lastPrice))} đ` : ""}</span>
              <strong>${recVal > 0 ? `GT nhận: ${escapeHtml(formatMoney(recVal))} đ` : ""}</strong>
            </div>`
          : "";

      return `
        <div class="item-card history-row">
          <div class="badges">
            <span class="code-badge">${escapeHtml(item.code)}</span>
            <span class="cat-text">${escapeHtml(getItemCategoryName(item))}</span>
            ${statusBadge}
          </div>
          <div class="item-name">${escapeHtml(item.name)}</div>
          <div class="summary-row-grid">
            <div class="summary-cell">
              <span>Báo ngày</span>
              <strong>${escapeHtml(formatQty(ordered))} ${escapeHtml(item.baseUnit)}</strong>
            </div>
            <div class="summary-cell">
              <span>Nhận tương ứng</span>
              <strong>${escapeHtml(formatQty(received))} ${escapeHtml(item.baseUnit)}</strong>
            </div>
            <div class="summary-cell">
              <span>Chênh lệch</span>
              <strong class="${diffClass}">${diff > 0 ? "+" : ""}${escapeHtml(formatQty(diff))} ${escapeHtml(item.baseUnit)}</strong>
            </div>
          </div>
          ${valueRow}
        </div>
      `;
    })
    .join("");

  onScheduleViewport?.();
}
