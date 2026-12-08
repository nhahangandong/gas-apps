import "./style.css";
import { callGas } from "./gasClient.js";

const state = {
  activeMode: "ORDER",
  date: getTodayISO(),
  items: [],
  vendors: [],
  departments: [],
  loading: true,
  statusText: "Đang tải dữ liệu ngày...",
  errorMsg: "",
  staffName: "",
  supplierKey: "",
  supplierKeyword: "",
  filtersCollapsed: false,
  deptFilter: "ALL",
  categoryFilter: "ALL",
  quickFilter: "ALL",
  searchQuery: "",
  statusFilter: "ALL",
  drafts: {},
  submitting: false
};

const el = {
  dateSelect: document.getElementById("dateSelect"),
  todayBtn: document.getElementById("todayBtn"),
  tomorrowBtn: document.getElementById("tomorrowBtn"),
  refreshBtn: document.getElementById("refreshBtn"),
  toggleFiltersBtn: document.getElementById("toggleFiltersBtn"),
  filtersPanel: document.getElementById("filtersPanel"),
  statusPills: document.getElementById("statusPills"),
  quickFilterRow: document.getElementById("quickFilterRow"),
  tabOrder: document.getElementById("tabOrder"),
  tabReceive: document.getElementById("tabReceive"),
  tabSummary: document.getElementById("tabSummary"),
  viewEntries: document.getElementById("viewEntries"),
  viewSummary: document.getElementById("viewSummary"),
  staffNameInput: document.getElementById("staffNameInput"),
  clearStaffBtn: document.getElementById("clearStaffBtn"),
  deptSelect: document.getElementById("deptSelect"),
  categorySelect: document.getElementById("categorySelect"),
  supplierRow: document.getElementById("supplierRow"),
  vendorComboWrap: document.getElementById("vendorComboWrap"),
  supplierComboInput: document.getElementById("supplierComboInput"),
  clearSupplierBtn: document.getElementById("clearSupplierBtn"),
  vendorToggleBtn: document.getElementById("vendorToggleBtn"),
  vendorBackdrop: document.getElementById("vendorBackdrop"),
  vendorPickerPanel: document.getElementById("vendorPickerPanel"),
  vendorCloseBtn: document.getElementById("vendorCloseBtn"),
  vendorPickerList: document.getElementById("vendorPickerList"),
  searchInput: document.getElementById("searchInput"),
  clearSearchBtn: document.getElementById("clearSearchBtn"),
  listContainer: document.getElementById("listContainer"),
  summaryContainer: document.getElementById("summaryContainer"),
  statDate: document.getElementById("statDate"),
  statOrderCount: document.getElementById("statOrderCount"),
  statReceiveCount: document.getElementById("statReceiveCount"),
  statReceiveValue: document.getElementById("statReceiveValue"),
  appFooter: document.getElementById("appFooter"),
  previewDraftsBtn: document.getElementById("previewDraftsBtn"),
  draftCountText: document.getElementById("draftCountText"),
  clearDraftsBtn: document.getElementById("clearDraftsBtn"),
  submitBtn: document.getElementById("submitBtn"),
  modalBackdrop: document.getElementById("modalBackdrop"),
  modalTitle: document.getElementById("modalTitle"),
  modalBody: document.getElementById("modalBody"),
  modalDetail: document.getElementById("modalDetail"),
  modalOkBtn: document.getElementById("modalOkBtn")
};

let lastScrollY = window.scrollY || 0;
let autoCollapsedByScroll = false;
let ignoreScrollUntil = 0;
let isSubmittingLock = false;
let vendorPickerOpen = false;

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysISO(isoDate, deltaDays) {
  const parts = String(isoDate || getTodayISO()).split("-").map(Number);
  const dt = new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1);
  dt.setDate(dt.getDate() + deltaDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function foldVietnamese(str) {
  return String(str ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function roundQty(num) {
  const n = Number(num);
  return isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

function formatQty(val) {
  const n = roundQty(val);
  return Number.isInteger(n)
    ? String(n)
    : String(n).replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
}

function formatMoney(val) {
  const n = Math.round(Number(val) || 0);
  return n.toLocaleString("vi-VN");
}

function parseValidQty(rawVal) {
  const s = String(rawVal ?? "").trim().replace(",", ".");
  if (s === "") return null;
  const n = parseFloat(s);
  if (!isFinite(n) || n <= 0) return null;
  return roundQty(n);
}

function parseValidPrice(rawVal) {
  const s = String(rawVal ?? "").trim().replace(",", ".");
  if (s === "") return 0;
  const n = parseFloat(s);
  if (!isFinite(n) || n < 0) return 0;
  return roundQty(n);
}

function showModal(title, body, detail = "") {
  closeVendorPicker();
  el.modalTitle.textContent = title;
  el.modalBody.textContent = body;
  if (detail) {
    el.modalDetail.textContent = detail;
    el.modalDetail.classList.remove("hidden");
  } else {
    el.modalDetail.textContent = "";
    el.modalDetail.classList.add("hidden");
  }
  el.modalBackdrop.classList.remove("hidden");
}

function hideModal() {
  el.modalBackdrop.classList.add("hidden");
}

function buildVendorKey(vendor, idx) {
  const code = String(vendor.code || "").trim();
  const name = String(vendor.name || "").trim();
  return code ? `${code}__${name}__${idx}` : `__${name}__${idx}`;
}

function buildVendorLabel(vendor) {
  const code = String(vendor.code || "").trim();
  const name = String(vendor.name || "").trim();
  const group = String(vendor.group || "").trim();
  if (code && group) return `${code} - ${name} (${group})`;
  if (code) return `${code} - ${name}`;
  return name;
}

function buildVendorShortTitle(vendor) {
  const code = String(vendor.code || "").trim();
  const name = String(vendor.name || "").trim();
  return code ? `${code} - ${name}` : name;
}

function getSelectedVendor() {
  if (!state.supplierKey) return null;
  return state.vendors.find((v) => v._key === state.supplierKey) || null;
}

function syncStaffClearButton() {
  if (!el.clearStaffBtn || !el.staffNameInput) return;
  el.clearStaffBtn.classList.toggle("hidden", el.staffNameInput.value.length === 0);
}

function syncSupplierComboUI() {
  if (!el.supplierComboInput || !el.clearSupplierBtn) return;
  const selected = getSelectedVendor();
  const expectedText = selected ? buildVendorShortTitle(selected) : state.supplierKeyword;

  if (document.activeElement !== el.supplierComboInput && el.supplierComboInput.value !== expectedText) {
    el.supplierComboInput.value = expectedText;
  }

  const hasValue = Boolean(selected || String(el.supplierComboInput.value || "").trim());
  el.clearSupplierBtn.classList.toggle("hidden", !hasValue);
}

function getFilteredVendors() {
  const kw = foldVietnamese(state.supplierKeyword);
  if (!kw) return state.vendors;
  return state.vendors.filter((v) => {
    const hay = foldVietnamese(`${v.code || ""} ${v.name || ""} ${v.group || ""} ${v.department || ""}`);
    return hay.includes(kw);
  });
}

function renderVendorPickerList() {
  if (!el.vendorPickerList) return;
  const list = getFilteredVendors();
  const selected = getSelectedVendor();

  const allRowHtml = !state.supplierKeyword.trim()
    ? `<button
        type="button"
        class="vendor-option-card${!selected ? " is-selected" : ""}"
        data-vendor-key=""
      >
        <div class="vendor-option-main">
          <div class="vendor-option-title">Tất cả nhà cung cấp</div>
          <div class="vendor-option-sub">Bỏ lọc theo người bán</div>
        </div>
        <div class="vendor-option-check">${!selected ? "✓" : ""}</div>
      </button>`
    : "";

  if (list.length === 0) {
    el.vendorPickerList.innerHTML =
      allRowHtml +
      `<div class="vendor-empty-box">Không tìm thấy nhà cung cấp khớp với "${escapeHtml(state.supplierKeyword)}".</div>`;
    return;
  }

  const rowsHtml = list
    .map((v) => {
      const isSelected = selected && selected._key === v._key;
      const title = buildVendorShortTitle(v);
      const subParts = [];
      if (v.group) subParts.push(v.group);
      if (v.department) subParts.push(v.department);
      const subText = subParts.join(" • ") || "Nhà cung cấp";

      return `
        <button
          type="button"
          class="vendor-option-card${isSelected ? " is-selected" : ""}"
          data-vendor-key="${escapeHtml(v._key)}"
        >
          <div class="vendor-option-main">
            <div class="vendor-option-title">${escapeHtml(title)}</div>
            <div class="vendor-option-sub">${escapeHtml(subText)}</div>
          </div>
          <div class="vendor-option-check">${isSelected ? "✓" : ""}</div>
        </button>
      `;
    })
    .join("");

  el.vendorPickerList.innerHTML = allRowHtml + rowsHtml;
}

function openVendorPicker() {
  if (state.activeMode !== "RECEIVE") return;
  vendorPickerOpen = true;
  if (el.vendorToggleBtn) {
    el.vendorToggleBtn.setAttribute("aria-expanded", "true");
  }
  renderVendorPickerList();
  el.vendorBackdrop.classList.remove("hidden");
  el.vendorPickerPanel.classList.remove("hidden");
}

function closeVendorPicker() {
  vendorPickerOpen = false;
  if (el.vendorToggleBtn) {
    el.vendorToggleBtn.setAttribute("aria-expanded", "false");
  }
  el.vendorBackdrop.classList.add("hidden");
  el.vendorPickerPanel.classList.add("hidden");
}

function selectVendorByKey(key) {
  state.supplierKey = key || "";
  const found = getSelectedVendor();
  state.supplierKeyword = found ? buildVendorShortTitle(found) : "";
  if (el.supplierComboInput) {
    el.supplierComboInput.value = found ? buildVendorShortTitle(found) : "";
    el.supplierComboInput.classList.remove("input-error");
  }
  syncSupplierComboUI();
  closeVendorPicker();
}

function getDraftKey(code, mode) {
  return `${state.date}::${mode}::${code}`;
}

function getItemUnits(item) {
  if (Array.isArray(item.units) && item.units.length > 0) {
    return item.units;
  }
  return [{ label: item.baseUnit || "", factor: 1, isBase: true }];
}

function getDefaultUnitIndex(item, mode) {
  const units = getItemUnits(item);
  if (mode === "RECEIVE") {
    const idx = units.findIndex((u) => u.isDefault);
    return idx >= 0 ? idx : 0;
  }
  const baseIdx = units.findIndex((u) => u.isBase);
  return baseIdx >= 0 ? baseIdx : 0;
}

function getDefaultPriceText(item) {
  const p = roundQty(item.lastUnitPrice || 0);
  return p > 0 ? formatQty(p) : "";
}

function isItemDone(item, mode) {
  if (mode === "RECEIVE") {
    return roundQty(item.receivedBaseQty) > 0 || roundQty(item.pendingOrderQty) > 0;
  }
  if (mode === "ORDER") return roundQty(item.orderedBaseQty) > 0;
  return roundQty(item.orderedBaseQty) > 0 || roundQty(item.receivedBaseQty) > 0;
}

function getDeptItems() {
  if (state.deptFilter === "ALL") return state.items;
  return state.items.filter(
    (i) => String(i.department || "").toLowerCase() === state.deptFilter.toLowerCase()
  );
}

function getScopeItems() {
  const kw = state.searchQuery.trim().toLowerCase();

  return getDeptItems().filter((item) => {
    const matchCat = state.categoryFilter === "ALL" || item.category === state.categoryFilter;
    const matchKw =
      !kw ||
      String(item.name || "").toLowerCase().includes(kw) ||
      String(item.code || "").toLowerCase().includes(kw);
    return matchCat && matchKw;
  });
}

function getFilteredItems() {
  const isReceive = state.activeMode === "RECEIVE";
  const isOrder = state.activeMode === "ORDER";

  const filtered = getScopeItems().filter((item) => {
    const done = isItemDone(item, state.activeMode);
    const draft = state.drafts[getDraftKey(item.code, state.activeMode)];
    const hasDraft = Boolean(draft && parseValidQty(draft.qty) !== null);

    const matchStatus =
      isReceive ||
      state.statusFilter === "ALL" ||
      (state.statusFilter === "DONE" && done) ||
      (state.statusFilter === "PENDING" && (isOrder ? hasDraft : !done));

    if (!matchStatus) return false;

    if (isReceive) {
      const pending = roundQty(item.pendingOrderQty);
      const ordered = roundQty(item.orderedBaseQty);
      if (state.quickFilter === "HAS_ORDER") {
        return pending > 0 || ordered > 0;
      }
      if (state.quickFilter === "PENDING_ONLY") {
        return pending > 0;
      }
    }

    return true;
  });

  if (!isReceive) return filtered;

  return filtered
    .map((item, idx) => {
      const pending = roundQty(item.pendingOrderQty);
      const ordered = roundQty(item.orderedBaseQty);
      const priority = pending > 0 ? 0 : ordered > 0 ? 1 : 2;
      return { item, idx, priority };
    })
    .sort((a, b) => a.priority - b.priority || a.idx - b.idx)
    .map((entry) => entry.item);
}

function getBaseSummaryItems() {
  const kw = state.searchQuery.trim().toLowerCase();

  return getDeptItems()
    .filter((item) => {
      const ordered = roundQty(item.orderedBaseQty);
      const received = roundQty(item.receivedBaseQty);
      const pending = roundQty(item.pendingOrderQty);
      const hasActivity = ordered > 0 || received > 0 || pending > 0;
      if (!hasActivity) return false;

      const matchKw =
        !kw ||
        String(item.name || "").toLowerCase().includes(kw) ||
        String(item.code || "").toLowerCase().includes(kw);
      const matchCat = state.categoryFilter === "ALL" || item.category === state.categoryFilter;

      return matchKw && matchCat;
    })
    .map((item, idx) => {
      const ordered = roundQty(item.orderedBaseQty);
      const received = roundQty(item.receivedBaseQty);
      const diff = roundQty(received - ordered);
      const priority = diff < 0 ? 0 : ordered > 0 || received > 0 ? 1 : 2;
      return { item, idx, priority };
    })
    .sort((a, b) => a.priority - b.priority || a.idx - b.idx)
    .map((entry) => entry.item);
}

function isSummaryItemShort(item) {
  const ordered = roundQty(item.orderedBaseQty);
  const received = roundQty(item.receivedBaseQty);
  const pending = roundQty(item.pendingOrderQty);
  return roundQty(received - ordered) < 0 || pending > 0;
}

function isSummaryItemFulfilled(item) {
  const ordered = roundQty(item.orderedBaseQty);
  const received = roundQty(item.receivedBaseQty);
  return received > 0 && roundQty(received - ordered) >= 0;
}

function getSummaryItems() {
  const base = getBaseSummaryItems();
  if (state.statusFilter === "PENDING") {
    return base.filter(isSummaryItemShort);
  }
  if (state.statusFilter === "DONE") {
    return base.filter(isSummaryItemFulfilled);
  }
  return base;
}

function getPendingEntries() {
  if (state.activeMode === "SUMMARY") return [];
  const entries = [];

  for (const item of state.items) {
    const draft = state.drafts[getDraftKey(item.code, state.activeMode)];
    if (!draft) continue;
    const qty = parseValidQty(draft.qty);
    if (qty === null) continue;

    const units = getItemUnits(item);
    const activeUnit = units[draft.unitIndex || 0] || units[0];
    const factor = Math.max(roundQty(activeUnit.factor || 1), 0.0001);
    const unitPrice = state.activeMode === "RECEIVE" ? parseValidPrice(draft.unitPrice) : 0;
    const lineTotal = state.activeMode === "RECEIVE" ? roundQty(qty * unitPrice) : 0;

    entries.push({
      code: item.code,
      name: item.name,
      department: item.department || (state.deptFilter !== "ALL" ? state.deptFilter : ""),
      baseUnit: item.baseUnit || "",
      unitLabel: activeUnit.label || item.baseUnit || "",
      qty,
      factor,
      convertedQty: roundQty(qty * factor),
      unitPrice,
      lineTotal,
      mode: state.activeMode.toLowerCase(),
      orderDate: state.date
    });
  }

  return entries;
}

function openDraftsPreviewModal() {
  const pending = getPendingEntries();
  const modeLabel = state.activeMode === "RECEIVE" ? "Nhận Hàng" : "Báo Hàng";
  if (pending.length === 0) {
    showModal(
      `Danh sách nháp (${modeLabel})`,
      `Chưa có mặt hàng nào được nhập số lượng cho ngày ${state.date}.`
    );
    return;
  }

  const lines = pending.map((e, idx) => {
    const unitPart = `${formatQty(e.qty)} ${e.unitLabel}`;
    const convPart =
      e.factor !== 1 && e.baseUnit ? ` → ${formatQty(e.convertedQty)} ${e.baseUnit}` : "";
    const totalPart = e.lineTotal > 0 ? ` | TT: ${formatQty(e.lineTotal)}` : "";
    return `${idx + 1}. ${e.name} (${e.code}): ${unitPart}${convPart}${totalPart}`;
  });

  showModal(
    `Món nháp ${modeLabel} (${pending.length} món)`,
    `Ngày: ${state.date}`,
    lines.join("\n")
  );
}

function updateStatusCountersAndFooter() {
  const isOrder = state.activeMode === "ORDER";
  const isReceive = state.activeMode === "RECEIVE";
  const isSummary = state.activeMode === "SUMMARY";

  if (el.statusPills) {
    el.statusPills.classList.toggle("hidden", isReceive);
  }

  if (isSummary) {
    const summaryBase = getBaseSummaryItems();
    const totalActive = summaryBase.length;
    const totalShort = summaryBase.filter(isSummaryItemShort).length;
    const totalFulfilled = summaryBase.filter(isSummaryItemFulfilled).length;

    el.statusPills.querySelectorAll("button[data-status]").forEach((btn) => {
      const st = btn.getAttribute("data-status");
      btn.classList.toggle("is-active", st === state.statusFilter);
      if (st === "ALL") btn.textContent = `Phát sinh (${totalActive})`;
      if (st === "PENDING") btn.textContent = `Thiếu / Chờ (${totalShort})`;
      if (st === "DONE") btn.textContent = `Đã đủ (${totalFulfilled})`;
    });
  } else {
    const scopeItems = getScopeItems();
    const totalAll = scopeItems.length;
    const totalDone = scopeItems.filter((i) => isItemDone(i, state.activeMode)).length;
    const totalPending = totalAll - totalDone;
    const totalDrafting = scopeItems.filter((i) => {
      const draft = state.drafts[getDraftKey(i.code, state.activeMode)];
      return draft && parseValidQty(draft.qty) !== null;
    }).length;

    el.statusPills.querySelectorAll("button[data-status]").forEach((btn) => {
      const st = btn.getAttribute("data-status");
      btn.classList.toggle("is-active", st === state.statusFilter);
      if (isOrder) {
        if (st === "ALL") btn.textContent = `Tất cả (${totalAll})`;
        if (st === "PENDING") btn.textContent = `Đang nhập (${totalDrafting})`;
        if (st === "DONE") btn.textContent = `Đã báo (${totalDone})`;
      } else {
        if (st === "ALL") btn.textContent = `Tất cả (${totalAll})`;
        if (st === "PENDING") btn.textContent = `Chưa ghi (${totalPending})`;
        if (st === "DONE") btn.textContent = `Đã ghi (${totalDone})`;
      }
    });
  }

  if (el.quickFilterRow) {
    el.quickFilterRow.classList.toggle("hidden", !isReceive);
    el.quickFilterRow.querySelectorAll("button[data-quick]").forEach((btn) => {
      const q = btn.getAttribute("data-quick");
      btn.classList.toggle("is-active", q === state.quickFilter);
    });
  }

  const pending = getPendingEntries();
  el.draftCountText.textContent = String(pending.length);
  el.clearDraftsBtn.classList.toggle("hidden", pending.length === 0 || state.submitting);
  el.submitBtn.disabled = pending.length === 0 || state.submitting || isSubmittingLock;
  el.submitBtn.textContent = state.submitting
    ? "Đang lưu..."
    : isReceive
      ? "Gửi Phiếu Nhận Hàng"
      : "Gửi Phiếu Báo Hàng";
  el.appFooter.classList.toggle("hidden", isSummary);
}

function renderHeaderControls() {
  if (el.dateSelect.value !== state.date) {
    el.dateSelect.value = state.date;
  }

  el.filtersPanel.classList.toggle("hidden", state.filtersCollapsed);
  el.toggleFiltersBtn.textContent = state.filtersCollapsed ? "▼ Bộ lọc" : "▲ Thu gọn";
  el.clearSearchBtn.classList.toggle("hidden", !state.searchQuery);
  syncStaffClearButton();

  const isOrder = state.activeMode === "ORDER";
  const isReceive = state.activeMode === "RECEIVE";
  const isSummary = state.activeMode === "SUMMARY";

  el.tabOrder.classList.toggle("is-active", isOrder);
  el.tabOrder.setAttribute("aria-selected", String(isOrder));
  el.tabReceive.classList.toggle("is-active", isReceive);
  el.tabReceive.setAttribute("aria-selected", String(isReceive));
  el.tabSummary.classList.toggle("is-active", isSummary);
  el.tabSummary.setAttribute("aria-selected", String(isSummary));

  el.supplierRow.classList.toggle("hidden", !isReceive);
  if (!isReceive) {
    closeVendorPicker();
  }
  syncSupplierComboUI();

  el.viewEntries.classList.toggle("hidden", isSummary);
  el.viewSummary.classList.toggle("hidden", !isSummary);

  const depts = new Set(state.departments);
  state.items.forEach((i) => {
    if (i.department) depts.add(i.department);
  });
  el.deptSelect.innerHTML =
    `<option value="ALL">Tất cả bộ phận</option>` +
    Array.from(depts)
      .sort((a, b) => a.localeCompare(b, "vi"))
      .map(
        (d) =>
          `<option value="${escapeHtml(d)}"${d === state.deptFilter ? " selected" : ""}>${escapeHtml(d)}</option>`
      )
      .join("");

  const cats = Array.from(
    new Set(getDeptItems().map((i) => String(i.category || "").trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "vi"));
  el.categorySelect.innerHTML =
    `<option value="ALL">Tất cả nhóm</option>` +
    cats
      .map(
        (c) =>
          `<option value="${escapeHtml(c)}"${c === state.categoryFilter ? " selected" : ""}>${escapeHtml(c)}</option>`
      )
      .join("");

  if (vendorPickerOpen) {
    renderVendorPickerList();
  }

  updateStatusCountersAndFooter();
}

function renderEntriesView() {
  if (state.loading) {
    el.listContainer.innerHTML = `<div class="state-box">${escapeHtml(state.statusText)}</div>`;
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
    if (retryBtn) retryBtn.addEventListener("click", () => loadData(true));
    return;
  }

  const items = getFilteredItems();
  if (items.length === 0) {
    el.listContainer.innerHTML = `<div class="state-box">Không tìm thấy mặt hàng phù hợp.</div>`;
    return;
  }

  const isReceive = state.activeMode === "RECEIVE";

  el.listContainer.innerHTML = items
    .map((item) => {
      const units = getItemUnits(item);
      const draftKey = getDraftKey(item.code, state.activeMode);
      const draft = state.drafts[draftKey] || {
        qty: "",
        unitIndex: getDefaultUnitIndex(item, state.activeMode),
        unitPrice: getDefaultPriceText(item)
      };
      const activeUnit = units[draft.unitIndex] || units[0];
      const validQty = parseValidQty(draft.qty);
      const hasDraft = validQty !== null;
      const factor = Math.max(roundQty(activeUnit.factor || 1), 0.0001);
      const convertedQty = hasDraft ? roundQty(validQty * factor) : 0;
      const showConvert = hasDraft && factor !== 1;
      const priceVal = parseValidPrice(draft.unitPrice);
      const lineTotal = hasDraft && priceVal > 0 ? roundQty(validQty * priceVal) : 0;

      const ordered = roundQty(item.orderedBaseQty);
      const received = roundQty(item.receivedBaseQty);
      const pendingOrder = roundQty(item.pendingOrderQty);
      const hasOrderActivity = ordered > 0 || pendingOrder > 0;

      const statusBadge = isReceive
        ? received > 0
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
        isReceive && pendingOrder > 0
          ? `<span class="badge-warn">Tồn báo chưa nhận: ${escapeHtml(formatQty(pendingOrder))} ${escapeHtml(item.baseUnit)}</span>`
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
                      u.label
                    )}${!u.isBase ? ` (×${escapeHtml(formatQty(u.factor))})` : ""}</option>`
                )
                .join("")}
            </select>`
          : `<div class="unit-hint">ĐVT: <strong>${escapeHtml(item.baseUnit)}</strong></div>`;

      const fillPendingBtn =
        isReceive && pendingOrder > 0 && !hasDraft
          ? `<button type="button" class="fill-pending-btn" data-action="fill-pending" data-code="${escapeHtml(item.code)}">Điền tồn (${escapeHtml(formatQty(pendingOrder))})</button>`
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
            data-code="${escapeHtml(item.code)}"
            value="${escapeHtml(draft.unitPrice ?? "")}"
          />`
        : "";

      const totalHint =
        isReceive && lineTotal > 0
          ? `<div class="convert-hint" data-total-code="${escapeHtml(item.code)}">Thành tiền: ${escapeHtml(formatQty(lineTotal))}</div>`
          : `<div class="convert-hint hidden" data-total-code="${escapeHtml(item.code)}"></div>`;

      return `
        <article class="item-card${hasDraft ? " drafted" : ""}" data-card-code="${escapeHtml(item.code)}">
          <div class="item-main">
            <div class="item-meta">
              <div class="badges">
                <span class="code-badge">${escapeHtml(item.code)}</span>
                <span class="cat-text">${escapeHtml(item.category)}</span>
                ${statusBadge}
                ${orderedBadge}
                ${pendingBadge}
                ${receivedBadge}
              </div>
              <div class="item-name">${escapeHtml(item.name)}</div>
              <div class="item-sub">${escapeHtml(item.department || "Chưa phân bộ phận")}</div>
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
              ${fillPendingBtn}
              <div class="convert-hint${showConvert ? "" : " hidden"}" data-convert-code="${escapeHtml(item.code)}">
                ${showConvert ? `Quy đổi: ${escapeHtml(formatQty(convertedQty))} ${escapeHtml(item.baseUnit)}` : ""}
              </div>
              ${totalHint}
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderSummaryView() {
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

  el.statDate.textContent = state.date || "-";
  el.statOrderCount.textContent = `${orderItemsCount} món`;
  el.statReceiveCount.textContent = `${receiveItemsCount} món`;
  if (el.statReceiveValue) {
    el.statReceiveValue.textContent = `${formatMoney(totalReceiveValue)} đ`;
  }

  if (state.loading) {
    el.summaryContainer.innerHTML = `<div class="state-box">${escapeHtml(state.statusText)}</div>`;
    return;
  }

  if (items.length === 0) {
    el.summaryContainer.innerHTML = `<div class="state-box">Không có mặt hàng phát sinh báo/nhận phù hợp với bộ lọc.</div>`;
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
      const diffClass = diff < 0 ? "text-danger" : diff > 0 ? "text-primary" : "text-muted";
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
            <span class="cat-text">${escapeHtml(item.category)}</span>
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
}

function render() {
  renderHeaderControls();
  renderEntriesView();
  renderSummaryView();
}

function syncCardLiveState(code) {
  const card = el.listContainer.querySelector(`[data-card-code="${CSS.escape(code)}"]`);
  if (!card) return;
  const item = state.items.find((i) => i.code === code);
  if (!item) return;

  const units = getItemUnits(item);
  const draft = state.drafts[getDraftKey(code, state.activeMode)] || {
    qty: "",
    unitIndex: getDefaultUnitIndex(item, state.activeMode),
    unitPrice: getDefaultPriceText(item)
  };
  const activeUnit = units[draft.unitIndex] || units[0];
  const validQty = parseValidQty(draft.qty);
  const hasDraft = validQty !== null;
  const factor = Math.max(roundQty(activeUnit.factor || 1), 0.0001);
  const convertedQty = hasDraft ? roundQty(validQty * factor) : 0;
  const showConvert = hasDraft && factor !== 1;
  const priceVal = parseValidPrice(draft.unitPrice);
  const lineTotal = state.activeMode === "RECEIVE" && hasDraft && priceVal > 0
    ? roundQty(validQty * priceVal)
    : 0;

  card.classList.toggle("drafted", hasDraft);
  const convertEl = card.querySelector(`[data-convert-code="${CSS.escape(code)}"]`);
  if (convertEl) {
    convertEl.textContent = showConvert ? `Quy đổi: ${formatQty(convertedQty)} ${item.baseUnit}` : "";
    convertEl.classList.toggle("hidden", !showConvert);
  }

  const totalEl = card.querySelector(`[data-total-code="${CSS.escape(code)}"]`);
  if (totalEl) {
    totalEl.textContent = lineTotal > 0 ? `Thành tiền: ${formatQty(lineTotal)}` : "";
    totalEl.classList.toggle("hidden", lineTotal <= 0);
  }
}

async function loadData(forceRefresh = false) {
  state.loading = true;
  state.errorMsg = "";
  state.statusText = forceRefresh
    ? "Đang làm mới dữ liệu..."
    : "Đang tải dữ liệu ngày...";
  render();

  try {
    const res = await callGas("getDailyOrderReceiveData", [state.date, Boolean(forceRefresh)]);
    if (!res || res.ok === false) {
      state.errorMsg = (res && res.error) || "Dữ liệu trả về không hợp lệ.";
      state.items = [];
      state.vendors = [];
    } else {
      state.date = res.date || state.date;
      state.items = Array.isArray(res.items) ? res.items : [];
      state.departments = Array.isArray(res.departments) ? res.departments : [];
      const rawVendors = Array.isArray(res.vendors) ? res.vendors : [];
      state.vendors = rawVendors.map((v, idx) => ({
        code: String(v.code || "").trim(),
        name: String(v.name || "").trim(),
        group: String(v.group || "").trim(),
        department: String(v.department || "").trim(),
        note: String(v.note || "").trim(),
        _key: buildVendorKey(v, idx)
      }));
      if (state.supplierKey && !state.vendors.some((v) => v._key === state.supplierKey)) {
        state.supplierKey = "";
        state.supplierKeyword = "";
      }
    }
  } catch (err) {
    state.errorMsg = err && err.message ? err.message : String(err);
  } finally {
    state.loading = false;
    render();
  }
}

async function handleSubmit() {
  if (state.activeMode === "SUMMARY" || state.submitting || isSubmittingLock) return;

  const cleanStaff = String(el.staffNameInput.value || "").trim();
  if (!cleanStaff) {
    autoCollapsedByScroll = false;
    ignoreScrollUntil = Date.now() + 350;
    state.filtersCollapsed = false;
    renderHeaderControls();
    el.staffNameInput.classList.add("input-error");
    el.staffNameInput.focus();
    showModal("Thiếu thông tin", "Vui lòng nhập Tên người thực hiện trước khi gửi phiếu.");
    return;
  }

  const selectedVendor = getSelectedVendor();
  if (state.activeMode === "RECEIVE" && state.vendors.length > 0 && !selectedVendor) {
    renderHeaderControls();
    el.supplierComboInput.classList.add("input-error");
    el.supplierComboInput.focus();
    showModal("Thiếu nhà cung cấp", "Vui lòng chọn Người bán / Nhà cung cấp từ danh sách trước khi gửi phiếu Nhận Hàng.");
    return;
  }

  const pending = getPendingEntries();
  if (pending.length === 0) return;

  isSubmittingLock = true;
  el.staffNameInput.classList.remove("input-error");
  el.supplierComboInput.classList.remove("input-error");
  state.staffName = cleanStaff;
  try {
    localStorage.setItem("nh_staff_name", cleanStaff);
  } catch (_e) {}

  state.submitting = true;
  updateStatusCountersAndFooter();

  const payload = {
    date: state.date,
    mode: state.activeMode.toLowerCase(),
    staffName: cleanStaff,
    supplierCode: selectedVendor ? selectedVendor.code : "",
    supplierName: selectedVendor ? selectedVendor.name : "",
    departmentScope: state.deptFilter !== "ALL" ? state.deptFilter : "",
    orderDate: state.date,
    entries: pending
  };

  try {
    const res = await callGas("submitOrderReceiveBatch", [payload], 0);
    if (res && res.success !== false) {
      const preview = pending
        .slice(0, 8)
        .map((e) => {
          const totalPart = e.lineTotal > 0 ? ` (${formatQty(e.lineTotal)})` : "";
          return `• ${e.name}: ${formatQty(e.convertedQty)} ${e.baseUnit}${totalPart}`;
        })
        .join("\n");
      const extra = pending.length > 8 ? `\n...và ${pending.length - 8} mặt hàng khác` : "";
      const vendorNote =
        state.activeMode === "RECEIVE" && selectedVendor
          ? `\nNhà cung cấp: ${buildVendorLabel(selectedVendor)}`
          : "";

      showModal(
        "Lưu phiếu thành công",
        `Đã ghi ${res.savedCount || pending.length} dòng ngày ${state.date}.${vendorNote}`,
        `Người thực hiện: ${cleanStaff}\n${preview}${extra}`
      );

      state.items.forEach((i) => {
        delete state.drafts[getDraftKey(i.code, state.activeMode)];
      });
      await loadData(true);
    } else {
      showModal("Gửi phiếu thất bại", (res && res.message) || "Không thể lưu dữ liệu.");
    }
  } catch (err) {
    showModal("Lỗi kết nối máy chủ", err && err.message ? err.message : String(err));
  } finally {
    isSubmittingLock = false;
    state.submitting = false;
    updateStatusCountersAndFooter();
  }
}

function bindEvents() {
  window.addEventListener(
    "scroll",
    () => {
      if (vendorPickerOpen) closeVendorPicker();
      const currentY = window.scrollY || document.scrollingElement?.scrollTop || 0;
      const delta = currentY - lastScrollY;
      lastScrollY = currentY;

      if (Date.now() < ignoreScrollUntil) return;

      if (currentY > 140 && delta > 14 && !state.filtersCollapsed) {
        state.filtersCollapsed = true;
        autoCollapsedByScroll = true;
        renderHeaderControls();
      } else if (currentY < 30 && autoCollapsedByScroll && state.filtersCollapsed) {
        state.filtersCollapsed = false;
        autoCollapsedByScroll = false;
        renderHeaderControls();
      }
    },
    { passive: true }
  );

  el.dateSelect.addEventListener("change", () => {
    if (!el.dateSelect.value) return;
    state.date = el.dateSelect.value;
    loadData(false);
  });

  el.todayBtn.addEventListener("click", () => {
    state.date = getTodayISO();
    loadData(false);
  });

  el.tomorrowBtn.addEventListener("click", () => {
    state.date = addDaysISO(getTodayISO(), 1);
    loadData(false);
  });

  el.refreshBtn.addEventListener("click", () => loadData(true));

  el.toggleFiltersBtn.addEventListener("click", () => {
    autoCollapsedByScroll = false;
    ignoreScrollUntil = Date.now() + 350;
    state.filtersCollapsed = !state.filtersCollapsed;
    lastScrollY = window.scrollY || document.scrollingElement?.scrollTop || 0;
    renderHeaderControls();
  });

  el.tabOrder.addEventListener("click", () => {
    state.activeMode = "ORDER";
    state.statusFilter = "ALL";
    state.quickFilter = "ALL";
    render();
  });

  el.tabReceive.addEventListener("click", () => {
    state.activeMode = "RECEIVE";
    state.statusFilter = "ALL";
    render();
  });

  el.tabSummary.addEventListener("click", () => {
    state.activeMode = "SUMMARY";
    state.statusFilter = "ALL";
    state.quickFilter = "ALL";
    render();
  });

  el.staffNameInput.addEventListener("input", () => {
    state.staffName = el.staffNameInput.value;
    if (state.staffName.trim()) {
      el.staffNameInput.classList.remove("input-error");
    }
    syncStaffClearButton();
  });

  if (el.clearStaffBtn) {
    el.clearStaffBtn.addEventListener("click", () => {
      state.staffName = "";
      el.staffNameInput.value = "";
      el.staffNameInput.classList.remove("input-error");
      syncStaffClearButton();
      el.staffNameInput.focus();
    });
  }

  el.deptSelect.addEventListener("change", () => {
    state.deptFilter = el.deptSelect.value;
    state.categoryFilter = "ALL";
    render();
  });

  el.categorySelect.addEventListener("change", () => {
    state.categoryFilter = el.categorySelect.value;
    render();
  });

  if (el.supplierComboInput) {
    el.supplierComboInput.addEventListener("focus", () => {
      openVendorPicker();
    });

    el.supplierComboInput.addEventListener("input", () => {
      const val = el.supplierComboInput.value;
      state.supplierKeyword = val;
      const selected = getSelectedVendor();
      if (!selected || buildVendorShortTitle(selected) !== val.trim()) {
        state.supplierKey = "";
      }
      el.supplierComboInput.classList.remove("input-error");
      syncSupplierComboUI();
      if (!vendorPickerOpen) {
        openVendorPicker();
      } else {
        renderVendorPickerList();
      }
    });
  }

  if (el.vendorToggleBtn) {
    el.vendorToggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (vendorPickerOpen) {
        closeVendorPicker();
      } else {
        state.supplierKeyword = "";
        if (!getSelectedVendor() && el.supplierComboInput) {
          el.supplierComboInput.value = "";
        }
        syncSupplierComboUI();
        openVendorPicker();
      }
    });
  }

  if (el.clearSupplierBtn) {
    el.clearSupplierBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      selectVendorByKey("");
      if (el.supplierComboInput) {
        el.supplierComboInput.focus();
      }
    });
  }

  if (el.vendorPickerList) {
    el.vendorPickerList.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-vendor-key]");
      if (!btn) return;
      selectVendorByKey(btn.getAttribute("data-vendor-key") || "");
    });
  }

  if (el.vendorCloseBtn) {
    el.vendorCloseBtn.addEventListener("click", closeVendorPicker);
  }

  if (el.vendorBackdrop) {
    el.vendorBackdrop.addEventListener("click", closeVendorPicker);
  }

  el.searchInput.addEventListener("input", () => {
    state.searchQuery = el.searchInput.value;
    el.clearSearchBtn.classList.toggle("hidden", !state.searchQuery);
    updateStatusCountersAndFooter();
    renderEntriesView();
    renderSummaryView();
  });

  el.clearSearchBtn.addEventListener("click", () => {
    state.searchQuery = "";
    el.searchInput.value = "";
    el.clearSearchBtn.classList.add("hidden");
    updateStatusCountersAndFooter();
    renderEntriesView();
    renderSummaryView();
    el.searchInput.focus();
  });

  el.statusPills.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-status]");
    if (!btn) return;
    state.statusFilter = btn.getAttribute("data-status") || "ALL";
    render();
  });

  if (el.quickFilterRow) {
    el.quickFilterRow.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-quick]");
      if (!btn) return;
      state.quickFilter = btn.getAttribute("data-quick") || "ALL";
      updateStatusCountersAndFooter();
      renderEntriesView();
    });
  }

  el.listContainer.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action='fill-pending']");
    if (!btn) return;
    const code = btn.getAttribute("data-code");
    if (!code) return;
    const item = state.items.find((i) => i.code === code);
    if (!item) return;

    const pendingBase = roundQty(item.pendingOrderQty);
    if (pendingBase <= 0) return;

    const units = getItemUnits(item);
    const baseIdx = units.findIndex((u) => u.isBase);
    const unitIndex = baseIdx >= 0 ? baseIdx : 0;
    const key = getDraftKey(code, state.activeMode);
    const cur = state.drafts[key] || {};

    state.drafts[key] = {
      ...cur,
      qty: formatQty(pendingBase),
      unitIndex,
      unitPrice: cur.unitPrice ?? getDefaultPriceText(item)
    };

    renderEntriesView();
    updateStatusCountersAndFooter();
  });

  el.listContainer.addEventListener("input", (e) => {
    const target = e.target;
    if (!target) return;
    const action = target.getAttribute("data-action");
    if (action !== "qty" && action !== "price") return;
    const code = target.getAttribute("data-code");
    if (!code) return;

    const item = state.items.find((i) => i.code === code);
    const key = getDraftKey(code, state.activeMode);
    const cur = state.drafts[key] || {
      qty: "",
      unitIndex: item ? getDefaultUnitIndex(item, state.activeMode) : 0,
      unitPrice: item ? getDefaultPriceText(item) : ""
    };

    if (action === "qty") {
      const val = target.value;
      if (val.trim() === "") {
        delete state.drafts[key];
      } else {
        state.drafts[key] = { ...cur, qty: val };
      }
    } else if (action === "price") {
      state.drafts[key] = { ...cur, unitPrice: target.value };
    }

    syncCardLiveState(code);
    updateStatusCountersAndFooter();
  });

  el.listContainer.addEventListener("change", (e) => {
    const target = e.target;
    if (!target || target.getAttribute("data-action") !== "unit") return;
    const code = target.getAttribute("data-code");
    if (!code) return;

    const item = state.items.find((i) => i.code === code);
    const key = getDraftKey(code, state.activeMode);
    const cur = state.drafts[key] || {
      qty: "",
      unitIndex: item ? getDefaultUnitIndex(item, state.activeMode) : 0,
      unitPrice: item ? getDefaultPriceText(item) : ""
    };
    state.drafts[key] = { ...cur, unitIndex: parseInt(target.value, 10) || 0 };
    syncCardLiveState(code);
    updateStatusCountersAndFooter();
  });

  if (el.previewDraftsBtn) {
    el.previewDraftsBtn.addEventListener("click", openDraftsPreviewModal);
  }

  el.clearDraftsBtn.addEventListener("click", () => {
    state.items.forEach((i) => {
      delete state.drafts[getDraftKey(i.code, state.activeMode)];
    });
    render();
  });

  el.submitBtn.addEventListener("click", handleSubmit);
  el.modalOkBtn.addEventListener("click", hideModal);
  el.modalBackdrop.addEventListener("click", (e) => {
    if (e.target === el.modalBackdrop) hideModal();
  });
}

try {
  const savedStaff = localStorage.getItem("nh_staff_name");
  if (savedStaff) {
    state.staffName = savedStaff;
    el.staffNameInput.value = savedStaff;
  }
} catch (_e) {}

bindEvents();
render();
loadData(false);
