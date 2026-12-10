import "./style.css";
import { callGas } from "./gasClient.js";

const state = {
  activeMode: "ORDER",
  date: getTodayISO(),
  items: [],
  vendors: [],
  costGroups: [],
  loading: true,
  statusText: "Đang tải dữ liệu ngày...",
  errorMsg: "",
  staffName: "",
  lastVendorKey: "",
  lastCostGroupCode: "",
  pickerKind: "",
  pickerTargetItemCode: "",
  pickerHighlightIndex: -1,
  sheetSearchKeyword: "",
  quickFilter: "ALL",
  itemGroupFilter: "ALL",
  searchQuery: "",
  statusFilter: "ALL",
  drafts: {},
  submitting: false,
};

const el = {
  dateSelect: document.getElementById("dateSelect"),
  todayBtn: document.getElementById("todayBtn"),
  tomorrowBtn: document.getElementById("tomorrowBtn"),
  refreshBtn: document.getElementById("refreshBtn"),
  receiveSetupBar: document.getElementById("receiveSetupBar"),
  orderStaffBar: document.getElementById("orderStaffBar"),
  orderStaffInput: document.getElementById("orderStaffInput"),
  clearOrderStaffBtn: document.getElementById("clearOrderStaffBtn"),
  clearReceiveStaffBtn: document.getElementById("clearReceiveStaffBtn"),
  statusPills: document.getElementById("statusPills"),
  quickFilterRow: document.getElementById("quickFilterRow"),
  tabOrder: document.getElementById("tabOrder"),
  tabReceive: document.getElementById("tabReceive"),
  tabSummary: document.getElementById("tabSummary"),
  viewEntries: document.getElementById("viewEntries"),
  viewSummary: document.getElementById("viewSummary"),
  staffNameInput: document.getElementById("staffNameInput"),
  vendorBackdrop: document.getElementById("vendorBackdrop"),
  vendorPickerPanel: document.getElementById("vendorPickerPanel"),
  vendorPickerTitle: document.getElementById("vendorPickerTitle"),
  vendorCloseBtn: document.getElementById("vendorCloseBtn"),
  vendorSheetSearchInput: document.getElementById("vendorSheetSearchInput"),
  vendorPickerList: document.getElementById("vendorPickerList"),
  bottomSearchBar: document.getElementById("bottomSearchBar"),
  searchInput: document.getElementById("searchInput"),
  clearSearchBtn: document.getElementById("clearSearchBtn"),
  itemGroupPickerBtn: document.getElementById("itemGroupPickerBtn"),
  itemGroupPickerLabel: document.getElementById("itemGroupPickerLabel"),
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
  modalOkBtn: document.getElementById("modalOkBtn"),
};

let isSubmittingLock = false;
let pickerOpen = false;
let lastPickerTriggerEl = null;
let rafViewportId = null;

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysISO(isoDate, deltaDays) {
  const parts = String(isoDate || getTodayISO())
    .split("-")
    .map(Number);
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

function normalizeDeptKey(rawDept) {
  const s = String(rawDept ?? "")
    .trim()
    .toUpperCase();
  if (!s) return "";
  if (s === "BE" || s === "BẾP" || s === "BEP" || s === "BỘ PHẬN BẾP")
    return "BE";
  if (s === "BA" || s === "BÀN" || s === "BAN" || s === "BỘ PHẬN BÀN")
    return "BA";
  if (
    s === "QL" ||
    s === "QUẢN LÝ" ||
    s === "QUAN LY" ||
    s === "BỘ PHẬN QUẢN LÝ"
  )
    return "QL";
  if (s === "ALL" || s === "TẤT CẢ" || s === "TAT CA") return "ALL";
  return s;
}

function roundQty(num) {
  const n = Number(num);
  return isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

function formatQty(val) {
  const n = roundQty(val);
  return Number.isInteger(n)
    ? String(n)
    : String(n)
        .replace(/(\.\d*?[1-9])0+$/, "$1")
        .replace(/\.0+$/, "");
}

function formatMoney(val) {
  const n = Math.round(Number(val) || 0);
  return n.toLocaleString("vi-VN");
}

function parseValidQty(rawVal) {
  const s = String(rawVal ?? "")
    .trim()
    .replace(",", ".");
  if (s === "") return null;
  const n = parseFloat(s);
  if (!isFinite(n) || n <= 0) return null;
  return roundQty(n);
}

function parseValidPrice(rawVal) {
  const s = String(rawVal ?? "")
    .trim()
    .replace(",", ".");
  if (s === "") return 0;
  const n = parseFloat(s);
  if (!isFinite(n) || n < 0) return 0;
  return roundQty(n);
}

function isModalOpen() {
  return Boolean(
    el.modalBackdrop && !el.modalBackdrop.classList.contains("hidden"),
  );
}

function scrollToTopSmooth() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showModal(title, body, detail = "") {
  closePickerSheet(false);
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
  setTimeout(() => {
    el.modalOkBtn?.focus();
  }, 20);
}

function hideModal() {
  el.modalBackdrop.classList.add("hidden");
}

function buildVendorKey(vendor, idx) {
  const code = String(vendor.code || "").trim();
  const name = String(vendor.name || "").trim();
  return code ? `${code}__${name}__${idx}` : `__${name}__${idx}`;
}

function findVendorByKey(key) {
  if (!key) return null;
  return state.vendors.find((v) => v._key === key) || null;
}

function findVendorByCodeOrName(code, name) {
  const cleanCode = String(code || "")
    .trim()
    .toLowerCase();
  const cleanName = String(name || "")
    .trim()
    .toLowerCase();
  if (!cleanCode && !cleanName) return null;
  return (
    state.vendors.find((v) => {
      const vCode = String(v.code || "")
        .trim()
        .toLowerCase();
      const vName = String(v.name || "")
        .trim()
        .toLowerCase();
      if (cleanCode && vCode === cleanCode) return true;
      if (cleanName && vName === cleanName) return true;
      return false;
    }) || null
  );
}

function buildVendorShortTitle(vendor) {
  const code = String(vendor.code || "").trim();
  const name = String(vendor.name || "").trim();
  return code ? `${code} - ${name}` : name;
}

function syncStaffInputs() {
  const hasVal = Boolean(String(state.staffName || "").trim());
  if (
    el.staffNameInput &&
    document.activeElement !== el.staffNameInput &&
    el.staffNameInput.value !== state.staffName
  ) {
    el.staffNameInput.value = state.staffName;
  }
  if (
    el.orderStaffInput &&
    document.activeElement !== el.orderStaffInput &&
    el.orderStaffInput.value !== state.staffName
  ) {
    el.orderStaffInput.value = state.staffName;
  }
  if (el.clearOrderStaffBtn) {
    el.clearOrderStaffBtn.classList.toggle("hidden", !hasVal);
  }
  if (el.clearReceiveStaffBtn) {
    el.clearReceiveStaffBtn.classList.toggle("hidden", !hasVal);
  }
}

function setStaffNameValue(val) {
  state.staffName = val;
  if (el.staffNameInput && el.staffNameInput.value !== val) {
    el.staffNameInput.value = val;
  }
  if (el.orderStaffInput && el.orderStaffInput.value !== val) {
    el.orderStaffInput.value = val;
  }
  if (String(val || "").trim()) {
    el.staffNameInput?.classList.remove("input-error");
    el.orderStaffInput?.classList.remove("input-error");
  }
  syncStaffInputs();
}

function getFilteredVendors() {
  const kw = foldVietnamese(state.sheetSearchKeyword);
  if (!kw) return state.vendors;
  return state.vendors.filter((v) => {
    const hay = foldVietnamese(
      `${v.code || ""} ${v.name || ""} ${v.group || ""} ${v.department || ""}`,
    );
    return hay.includes(kw);
  });
}

function getCardSelectedVendor(item, draft) {
  if (draft && draft.supplierKey) {
    const byKey = findVendorByKey(draft.supplierKey);
    if (byKey) return byKey;
  }
  if (draft && (draft.supplierCode || draft.supplierName)) {
    const byCode = findVendorByCodeOrName(
      draft.supplierCode,
      draft.supplierName,
    );
    if (byCode) return byCode;
  }
  if (
    item &&
    (item.defaultSupplierCode ||
      item.supplierCode ||
      item.defaultSupplierName ||
      item.supplierName)
  ) {
    const byItem = findVendorByCodeOrName(
      item.defaultSupplierCode || item.supplierCode,
      item.defaultSupplierName || item.supplierName,
    );
    if (byItem) return byItem;
  }
  if (state.lastVendorKey) {
    const byLast = findVendorByKey(state.lastVendorKey);
    if (byLast) return byLast;
  }
  return null;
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

function getSuggestedReceiveBaseQty(item) {
  const pending = roundQty(item && item.pendingOrderQty);
  if (pending > 0) return pending;
  const ordered = roundQty(item && item.orderedBaseQty);
  return ordered > 0 ? ordered : 0;
}

function getSuggestedReceiveUnitQty(item, activeUnit) {
  const baseSuggested = getSuggestedReceiveBaseQty(item);
  if (baseSuggested <= 0) return 0;
  const factor = Math.max(
    roundQty((activeUnit && activeUnit.factor) || 1),
    0.0001,
  );
  return roundQty(baseSuggested / factor);
}

function isItemDone(item, mode) {
  if (mode === "RECEIVE") {
    return (
      roundQty(item.receivedBaseQty) > 0 || roundQty(item.pendingOrderQty) > 0
    );
  }
  if (mode === "ORDER") return roundQty(item.orderedBaseQty) > 0;
  return (
    roundQty(item.orderedBaseQty) > 0 || roundQty(item.receivedBaseQty) > 0
  );
}

function getItemDeptKey(item) {
  return normalizeDeptKey(item.deptCode || item.department || "");
}

function getItemCategoryName(item) {
  return String(item.itemGroup || item.category || "").trim();
}

function getAvailableItemGroups() {
  const map = new Map();
  const sourceItems =
    state.activeMode === "RECEIVE"
      ? state.items.filter(
          (item) =>
            roundQty(item.orderedBaseQty) > 0 ||
            roundQty(item.pendingOrderQty) > 0 ||
            roundQty(item.receivedBaseQty) > 0,
        )
      : state.items;

  for (const item of sourceItems) {
    const grp = getItemCategoryName(item);
    if (!grp) continue;
    const key = grp.toLowerCase();
    if (!map.has(key)) {
      map.set(key, grp);
    }
  }

  return Array.from(map.values()).sort((a, b) => a.localeCompare(b, "vi"));
}

function syncItemGroupFilterButton() {
  if (!el.itemGroupPickerBtn || !el.itemGroupPickerLabel) return;
  const groups = getAvailableItemGroups();
  const current = String(state.itemGroupFilter ?? "ALL").trim();

  if (!current || current.toUpperCase() === "ALL") {
    state.itemGroupFilter = "ALL";
    el.itemGroupPickerLabel.textContent = "Tất cả nhóm hàng";
    el.itemGroupPickerBtn.classList.remove("is-filtered");
    return;
  }

  const matchedGroup =
    groups.find(
      (g) => String(g).trim().toLowerCase() === current.toLowerCase(),
    ) || current;

  state.itemGroupFilter = matchedGroup;
  el.itemGroupPickerLabel.textContent = matchedGroup;
  el.itemGroupPickerBtn.classList.add("is-filtered");
}

function getCostGroupOptionsForItem(item) {
  const itemDeptKey = item ? getItemDeptKey(item) : "";
  const list = Array.isArray(state.costGroups) ? state.costGroups : [];
  const filtered = itemDeptKey
    ? list.filter((cg) => {
        const cgDeptKey = normalizeDeptKey(cg.deptCode || cg.department || "");
        return !cgDeptKey || cgDeptKey === itemDeptKey;
      })
    : list;

  const source = filtered.length > 0 ? filtered : list;
  const seen = new Set();
  const options = [];

  for (const cg of source) {
    if (!cg || typeof cg !== "object") continue;
    const code = String(cg.code || "")
      .trim()
      .toUpperCase();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const name = String(cg.name || "").trim() || code;
    const deptLabel = String(cg.department || cg.deptCode || "").trim();
    options.push({ code, name, deptLabel });
  }

  return options.sort((a, b) =>
    String(a.name).localeCompare(String(b.name), "vi"),
  );
}

function findCostGroupByCode(code) {
  const cleanCode = String(code || "")
    .trim()
    .toUpperCase();
  if (!cleanCode) return null;
  const list = Array.isArray(state.costGroups) ? state.costGroups : [];
  const found = list.find(
    (cg) =>
      cg &&
      String(cg.code || "")
        .trim()
        .toUpperCase() === cleanCode,
  );
  if (found) {
    return {
      code: cleanCode,
      name: String(found.name || "").trim() || cleanCode,
    };
  }
  return { code: cleanCode, name: cleanCode };
}

function resolveItemCostGroup(item, draft) {
  const cardCode = String((draft && draft.costGroupCode) || "")
    .trim()
    .toUpperCase();
  if (cardCode) {
    return findCostGroupByCode(cardCode);
  }

  const itemCode = String(item.costGroupCode || "")
    .trim()
    .toUpperCase();
  if (itemCode) {
    return findCostGroupByCode(itemCode);
  }

  if (state.lastCostGroupCode) {
    return findCostGroupByCode(state.lastCostGroupCode);
  }

  return { code: "", name: "" };
}

function updatePickerKeyboardHighlight(nextIdx) {
  if (!el.vendorPickerList) return;
  const buttons = Array.from(
    el.vendorPickerList.querySelectorAll("button[data-pick-value]"),
  );
  if (buttons.length === 0) {
    state.pickerHighlightIndex = -1;
    return;
  }
  const normalized =
    ((nextIdx % buttons.length) + buttons.length) % buttons.length;
  state.pickerHighlightIndex = normalized;

  buttons.forEach((btn, idx) => {
    const active = idx === normalized;
    btn.classList.toggle("is-keyboard-active", active);
    if (active) {
      btn.scrollIntoView({ block: "nearest" });
    }
  });
}

function renderPickerList() {
  if (!el.vendorPickerList) return;
  const kw = foldVietnamese(state.sheetSearchKeyword);

  if (state.pickerKind === "item_group") {
    const allGroups = getAvailableItemGroups();
    const filteredGroups = kw
      ? allGroups.filter((g) => foldVietnamese(g).includes(kw))
      : allGroups;
    const activeVal = String(state.itemGroupFilter || "ALL");

    if (el.vendorPickerTitle) {
      el.vendorPickerTitle.textContent = "Lọc theo nhóm hàng hóa";
    }
    if (el.vendorSheetSearchInput) {
      el.vendorSheetSearchInput.placeholder = "Lọc nhanh nhóm hàng...";
    }

    const allRowHtml = !kw
      ? `<button
          type="button"
          class="vendor-option-card${activeVal === "ALL" ? " is-selected" : ""}"
          data-pick-value="ALL"
        >
          <div class="vendor-option-main">
            <div class="vendor-option-title">Tất cả nhóm hàng</div>
            <div class="vendor-option-sub">Hiển thị toàn bộ nhóm hàng hóa</div>
          </div>
          <div class="vendor-option-check">${activeVal === "ALL" ? "✓" : ""}</div>
        </button>`
      : "";

    if (filteredGroups.length === 0) {
      el.vendorPickerList.innerHTML =
        allRowHtml +
        `<div class="vendor-empty-box">Không tìm thấy nhóm hàng phù hợp.</div>`;
      state.pickerHighlightIndex = -1;
      return;
    }

    const rowsHtml = filteredGroups
      .map((grp) => {
        const isSelected = activeVal.toLowerCase() === grp.toLowerCase();
        return `
          <button
            type="button"
            class="vendor-option-card${isSelected ? " is-selected" : ""}"
            data-pick-value="${escapeHtml(grp)}"
          >
            <div class="vendor-option-main">
              <div class="vendor-option-title">${escapeHtml(grp)}</div>
              <div class="vendor-option-sub">Nhóm hàng hóa</div>
            </div>
            <div class="vendor-option-check">${isSelected ? "✓" : ""}</div>
          </button>
        `;
      })
      .join("");

    el.vendorPickerList.innerHTML = allRowHtml + rowsHtml;
    const selIdx = Array.from(
      el.vendorPickerList.querySelectorAll("button[data-pick-value]"),
    ).findIndex((b) => b.classList.contains("is-selected"));
    updatePickerKeyboardHighlight(selIdx >= 0 ? selIdx : 0);
    return;
  }

  if (state.pickerKind === "cost") {
    const code = state.pickerTargetItemCode;
    const item = code ? state.items.find((i) => i.code === code) : null;
    const draft = code ? state.drafts[getDraftKey(code, "RECEIVE")] : null;
    const resolved = item ? resolveItemCostGroup(item, draft) : { code: "" };
    const currentCode = String(
      (draft && draft.costGroupCode) || resolved.code || "",
    )
      .trim()
      .toUpperCase();

    if (el.vendorPickerTitle) {
      el.vendorPickerTitle.textContent = item
        ? `Nhóm chi phí: ${item.name}`
        : "Chọn nhóm chi phí";
    }
    if (el.vendorSheetSearchInput) {
      el.vendorSheetSearchInput.placeholder =
        "Lọc nhanh mã hoặc tên nhóm chi phí...";
    }

    const options = getCostGroupOptionsForItem(item);
    const filteredOptions = kw
      ? options.filter((o) =>
          foldVietnamese(`${o.code} ${o.name} ${o.deptLabel}`).includes(kw),
        )
      : options;

    const clearRowHtml = !kw
      ? `<button
          type="button"
          class="vendor-option-card${!currentCode ? " is-selected" : ""}"
          data-pick-value=""
        >
          <div class="vendor-option-main">
            <div class="vendor-option-title">-- Nhóm chi phí --</div>
            <div class="vendor-option-sub">Bỏ chọn nhóm chi phí cho dòng này</div>
          </div>
          <div class="vendor-option-check">${!currentCode ? "✓" : ""}</div>
        </button>`
      : "";

    if (filteredOptions.length === 0) {
      el.vendorPickerList.innerHTML =
        clearRowHtml +
        `<div class="vendor-empty-box">Không tìm thấy nhóm chi phí phù hợp.</div>`;
      state.pickerHighlightIndex = -1;
      return;
    }

    const rowsHtml = filteredOptions
      .map((opt) => {
        const isSelected = opt.code === currentCode;
        const subText = opt.deptLabel
          ? `${opt.code} • ${opt.deptLabel}`
          : opt.code;
        return `
          <button
            type="button"
            class="vendor-option-card${isSelected ? " is-selected" : ""}"
            data-pick-value="${escapeHtml(opt.code)}"
          >
            <div class="vendor-option-main">
              <div class="vendor-option-title">${escapeHtml(opt.name)}</div>
              <div class="vendor-option-sub">${escapeHtml(subText)}</div>
            </div>
            <div class="vendor-option-check">${isSelected ? "✓" : ""}</div>
          </button>
        `;
      })
      .join("");

    el.vendorPickerList.innerHTML = clearRowHtml + rowsHtml;
    const selIdx = Array.from(
      el.vendorPickerList.querySelectorAll("button[data-pick-value]"),
    ).findIndex((b) => b.classList.contains("is-selected"));
    updatePickerKeyboardHighlight(selIdx >= 0 ? selIdx : 0);
    return;
  }

  const list = getFilteredVendors();
  const code = state.pickerTargetItemCode;
  const draft = code ? state.drafts[getDraftKey(code, "RECEIVE")] : null;
  const item = code ? state.items.find((i) => i.code === code) : null;
  const currentVendor = code ? getCardSelectedVendor(item, draft) : null;

  if (el.vendorPickerTitle) {
    el.vendorPickerTitle.textContent = item
      ? `NCC: ${item.name}`
      : "Chọn nhà cung cấp cho món";
  }
  if (el.vendorSheetSearchInput) {
    el.vendorSheetSearchInput.placeholder =
      "Lọc nhanh tên, mã hoặc nhóm NCC...";
  }

  const clearRowHtml = !kw
    ? `<button
        type="button"
        class="vendor-option-card${!currentVendor ? " is-selected" : ""}"
        data-pick-value=""
      >
        <div class="vendor-option-main">
          <div class="vendor-option-title">Chưa chọn nhà cung cấp</div>
          <div class="vendor-option-sub">Bỏ chọn NCC cho dòng này</div>
        </div>
        <div class="vendor-option-check">${!currentVendor ? "✓" : ""}</div>
      </button>`
    : "";

  if (list.length === 0) {
    el.vendorPickerList.innerHTML =
      clearRowHtml +
      `<div class="vendor-empty-box">Không tìm thấy nhà cung cấp phù hợp.</div>`;
    state.pickerHighlightIndex = -1;
    return;
  }

  const rowsHtml = list
    .map((v) => {
      const isSelected = currentVendor && currentVendor._key === v._key;
      const title = buildVendorShortTitle(v);
      const subParts = [];
      if (v.group) subParts.push(v.group);
      if (v.department) subParts.push(v.department);
      const subText = subParts.join(" • ") || "Nhà cung cấp";

      return `
        <button
          type="button"
          class="vendor-option-card${isSelected ? " is-selected" : ""}"
          data-pick-value="${escapeHtml(v._key)}"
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

  el.vendorPickerList.innerHTML = clearRowHtml + rowsHtml;
  const selIdx = Array.from(
    el.vendorPickerList.querySelectorAll("button[data-pick-value]"),
  ).findIndex((b) => b.classList.contains("is-selected"));
  updatePickerKeyboardHighlight(selIdx >= 0 ? selIdx : 0);
}

function openPickerSheet(kind, targetItemCode = "", triggerEl = null) {
  if (kind === "vendor" || kind === "cost") {
    if (state.activeMode !== "RECEIVE" || !targetItemCode) return;
  }
  if (kind === "item_group" && state.activeMode === "SUMMARY") return;

  lastPickerTriggerEl =
    triggerEl ||
    (document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null);
  state.pickerKind = kind;
  state.pickerTargetItemCode = targetItemCode;
  state.pickerHighlightIndex = -1;
  pickerOpen = true;
  state.sheetSearchKeyword = "";
  if (el.vendorSheetSearchInput) {
    el.vendorSheetSearchInput.value = "";
  }
  renderPickerList();
  el.vendorBackdrop.classList.remove("hidden");
  el.vendorPickerPanel.classList.remove("hidden");
  setTimeout(() => {
    el.vendorSheetSearchInput?.focus();
  }, 20);
}

function closePickerSheet(restoreFocus = true) {
  pickerOpen = false;
  state.pickerKind = "";
  state.pickerTargetItemCode = "";
  state.pickerHighlightIndex = -1;
  state.sheetSearchKeyword = "";
  el.vendorBackdrop.classList.add("hidden");
  el.vendorPickerPanel.classList.add("hidden");
  if (
    restoreFocus &&
    lastPickerTriggerEl &&
    document.contains(lastPickerTriggerEl)
  ) {
    const target = lastPickerTriggerEl;
    lastPickerTriggerEl = null;
    setTimeout(() => target.focus(), 10);
  } else {
    lastPickerTriggerEl = null;
  }
}

function applyPickedValue(rawValue) {
  const kind = state.pickerKind;
  const code = state.pickerTargetItemCode;

  if (kind === "item_group") {
    const picked = String(rawValue ?? "").trim();
    state.itemGroupFilter =
      !picked || picked.toUpperCase() === "ALL" ? "ALL" : picked;
    closePickerSheet(true);
    renderHeaderControls();
    renderEntriesView();
    renderSummaryView();
    scrollToTopSmooth();
    return;
  }

  if (kind === "cost" && code) {
    const item = state.items.find((i) => i.code === code);
    const draftKey = getDraftKey(code, "RECEIVE");
    const cur = state.drafts[draftKey] || {
      qty: "",
      unitIndex: item ? getDefaultUnitIndex(item, "RECEIVE") : 0,
      unitPrice: undefined,
      note: "",
      costGroupCode: "",
      supplierKey: "",
      supplierCode: "",
      supplierName: "",
    };
    const chosenCost = String(rawValue || "")
      .trim()
      .toUpperCase();
    if (chosenCost) {
      state.lastCostGroupCode = chosenCost;
    }
    state.drafts[draftKey] = {
      ...cur,
      costGroupCode: chosenCost,
    };
    closePickerSheet(false);
    renderEntriesView();
    updateStatusCountersAndFooter();
    focusCardField(code, "qty");
    return;
  }

  if (kind === "vendor" && code) {
    const item = state.items.find((i) => i.code === code);
    const draftKey = getDraftKey(code, "RECEIVE");
    const cur = state.drafts[draftKey] || {
      qty: "",
      unitIndex: item ? getDefaultUnitIndex(item, "RECEIVE") : 0,
      unitPrice: undefined,
      note: "",
      costGroupCode: "",
      supplierKey: "",
      supplierCode: "",
      supplierName: "",
    };
    const found = rawValue ? findVendorByKey(rawValue) : null;
    state.lastVendorKey = found ? found._key : "";

    state.drafts[draftKey] = {
      ...cur,
      supplierKey: found ? found._key : "",
      supplierCode: found ? found.code : "",
      supplierName: found ? found.name : "",
    };
    closePickerSheet(false);
    renderEntriesView();
    updateStatusCountersAndFooter();
    focusCardField(code, "qty");
    return;
  }

  closePickerSheet(true);
}

function focusCardField(code, action) {
  if (!code || !el.listContainer) return;
  const selector = `[data-action="${CSS.escape(action)}"][data-code="${CSS.escape(code)}"]`;
  const target = el.listContainer.querySelector(selector);
  if (target && typeof target.focus === "function") {
    target.focus();
  }
}

function getScopeItems() {
  const kw = state.searchQuery.trim().toLowerCase();
  const groupFilter = String(state.itemGroupFilter || "ALL");

  return state.items.filter((item) => {
    if (groupFilter !== "ALL") {
      if (
        getItemCategoryName(item).toLowerCase() !== groupFilter.toLowerCase()
      ) {
        return false;
      }
    }

    if (!kw) return true;
    return (
      String(item.name || "")
        .toLowerCase()
        .includes(kw) ||
      String(item.code || "")
        .toLowerCase()
        .includes(kw) ||
      getItemCategoryName(item).toLowerCase().includes(kw)
    );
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
  const groupFilter = String(state.itemGroupFilter || "ALL");

  return state.items
    .filter((item) => {
      const ordered = roundQty(item.orderedBaseQty);
      const received = roundQty(item.receivedBaseQty);
      const pending = roundQty(item.pendingOrderQty);
      const hasActivity = ordered > 0 || received > 0 || pending > 0;
      if (!hasActivity) return false;

      if (groupFilter !== "ALL") {
        if (
          getItemCategoryName(item).toLowerCase() !== groupFilter.toLowerCase()
        ) {
          return false;
        }
      }

      if (!kw) return true;
      return (
        String(item.name || "")
          .toLowerCase()
          .includes(kw) ||
        String(item.code || "")
          .toLowerCase()
          .includes(kw) ||
        getItemCategoryName(item).toLowerCase().includes(kw)
      );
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

function getEffectivePriceText(item, draft) {
  if (draft && draft.unitPrice !== undefined) {
    return String(draft.unitPrice ?? "");
  }
  return getDefaultPriceText(item);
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
    const unitPrice =
      state.activeMode === "RECEIVE"
        ? parseValidPrice(getEffectivePriceText(item, draft))
        : 0;
    const lineTotal =
      state.activeMode === "RECEIVE" ? roundQty(qty * unitPrice) : 0;

    const deptName = String(item.department || "").trim();
    const deptCode = normalizeDeptKey(item.deptCode || deptName);
    const costResolved = resolveItemCostGroup(item, draft);
    const itemGroup = getItemCategoryName(item);
    const selectedVendor =
      state.activeMode === "RECEIVE"
        ? getCardSelectedVendor(item, draft)
        : null;
    const note = String(draft.note || "").trim();

    entries.push({
      code: item.code,
      name: item.name,
      department: deptName,
      deptCode,
      costGroupCode: costResolved.code,
      costGroupName: costResolved.name,
      supplierCode: selectedVendor ? selectedVendor.code : "",
      supplierName: selectedVendor ? selectedVendor.name : "",
      itemGroup,
      category: itemGroup,
      baseUnit: item.baseUnit || "",
      unitLabel: activeUnit.label || item.baseUnit || "",
      qty,
      factor,
      convertedQty: roundQty(qty * factor),
      unitPrice,
      lineTotal,
      note,
      mode: state.activeMode.toLowerCase(),
      orderDate: state.date,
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
      `Chưa có mặt hàng nào được nhập số lượng cho ngày ${state.date}.`,
    );
    return;
  }

  const lines = pending.map((e, idx) => {
    const unitPart = `${formatQty(e.qty)} ${e.unitLabel}`;
    const convPart =
      e.factor !== 1 && e.baseUnit
        ? ` → ${formatQty(e.convertedQty)} ${e.baseUnit}`
        : "";
    const totalPart = e.lineTotal > 0 ? ` | TT: ${formatQty(e.lineTotal)}` : "";
    const nccPart = e.supplierName ? ` | NCC: ${e.supplierName}` : "";
    const cpLabel = e.costGroupCode
      ? e.costGroupName && e.costGroupName !== e.costGroupCode
        ? `${e.costGroupName} (${e.costGroupCode})`
        : e.costGroupCode
      : "";
    const notePart = e.note ? ` | Ghi chú: ${e.note}` : "";
    return `${idx + 1}. ${e.name} (${e.code}): ${unitPart}${convPart}${totalPart}${nccPart}${cpLabel ? ` [${cpLabel}]` : ""}${notePart}`;
  });

  showModal(
    `Món nháp ${modeLabel} (${pending.length} món)`,
    `Ngày: ${state.date}`,
    lines.join("\n"),
  );
}

function isZaloWebView() {
  return /Zalo|ZaloWebView/i.test(navigator.userAgent || "");
}

function syncBottomSearchOffset() {
  if (!el.bottomSearchBar) return;
  const isSummary = state.activeMode === "SUMMARY";
  el.bottomSearchBar.classList.toggle("hidden", isSummary);
  if (isSummary) {
    document.documentElement.style.setProperty("--bottom-search-h", "0px");
    document.documentElement.style.setProperty("--bottom-offset", "0px");
    if (el.appFooter) {
      el.appFooter.style.transform = "translate3d(0, 0, 0)";
    }
    return;
  }

  let keyboardShift = 0;
  const vv = window.visualViewport;
  const activeEl = document.activeElement;
  const isEditing = Boolean(
    activeEl && activeEl.matches && activeEl.matches("input, select, textarea"),
  );

  if (!isZaloWebView() && vv && isEditing) {
    const layoutHeight =
      window.innerHeight || document.documentElement.clientHeight || vv.height;
    const visualBottomGap = Math.round(
      layoutHeight - (vv.height + vv.offsetTop),
    );
    if (visualBottomGap > 60) {
      keyboardShift = visualBottomGap;
    }
  }

  const footerHeight =
    el.appFooter && !el.appFooter.classList.contains("hidden")
      ? Math.round(el.appFooter.getBoundingClientRect().height)
      : 0;
  const searchBarHeight = Math.round(
    el.bottomSearchBar.getBoundingClientRect().height,
  );

  document.documentElement.style.setProperty("--footer-h", `${footerHeight}px`);
  document.documentElement.style.setProperty(
    "--bottom-search-h",
    `${searchBarHeight}px`,
  );
  document.documentElement.style.setProperty(
    "--bottom-offset",
    `${keyboardShift}px`,
  );

  if (el.appFooter && !el.appFooter.classList.contains("hidden")) {
    el.appFooter.style.transform = `translate3d(0, ${-keyboardShift}px, 0)`;
  }
  el.bottomSearchBar.style.transform = `translate3d(0, ${-keyboardShift}px, 0)`;
}

function scheduleViewportSync() {
  if (rafViewportId !== null) return;
  rafViewportId = window.requestAnimationFrame(() => {
    rafViewportId = null;
    syncBottomSearchOffset();
  });
}

function ensureFocusedCardVisible(target) {
  if (!target || !target.closest) return;
  if (window.innerWidth >= 900) return;
  const card = target.closest(".item-card");
  if (!card || typeof card.scrollIntoView !== "function") return;
  setTimeout(() => {
    try {
      card.scrollIntoView({ block: "center", behavior: "smooth" });
    } catch (_e) {}
  }, 180);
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
    const totalDone = scopeItems.filter((i) =>
      isItemDone(i, state.activeMode),
    ).length;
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
  el.clearDraftsBtn.classList.toggle(
    "hidden",
    pending.length === 0 || state.submitting,
  );
  el.submitBtn.disabled =
    pending.length === 0 || state.submitting || isSubmittingLock;
  el.submitBtn.textContent = state.submitting
    ? "Đang lưu..."
    : isReceive
      ? "Gửi Phiếu Nhận Hàng"
      : "Gửi Phiếu Báo Hàng";
  el.appFooter.classList.toggle("hidden", isSummary);
  syncBottomSearchOffset();
}

function renderHeaderControls() {
  if (el.dateSelect.value !== state.date) {
    el.dateSelect.value = state.date;
  }

  el.clearSearchBtn.classList.toggle("hidden", !state.searchQuery);
  syncStaffInputs();
  syncItemGroupFilterButton();

  const isOrder = state.activeMode === "ORDER";
  const isReceive = state.activeMode === "RECEIVE";
  const isSummary = state.activeMode === "SUMMARY";

  el.tabOrder.classList.toggle("is-active", isOrder);
  el.tabOrder.setAttribute("aria-selected", String(isOrder));
  el.tabReceive.classList.toggle("is-active", isReceive);
  el.tabReceive.setAttribute("aria-selected", String(isReceive));
  el.tabSummary.classList.toggle("is-active", isSummary);
  el.tabSummary.setAttribute("aria-selected", String(isSummary));

  el.receiveSetupBar?.classList.toggle("hidden", !isReceive);
  el.orderStaffBar?.classList.toggle("hidden", !isOrder);

  if (isSummary) {
    closePickerSheet(false);
  }

  el.viewEntries.classList.toggle("hidden", isSummary);
  el.viewSummary.classList.toggle("hidden", !isSummary);

  if (pickerOpen) {
    renderPickerList();
  }

  updateStatusCountersAndFooter();
}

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

function renderEntriesView() {
  if (state.loading) {
    el.listContainer.innerHTML = `<div class="state-box">${escapeHtml(state.statusText)}</div>`;
    scheduleViewportSync();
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
    scheduleViewportSync();
    return;
  }

  const items = getFilteredItems();
  if (items.length === 0) {
    el.listContainer.innerHTML = `<div class="state-box">Không tìm thấy mặt hàng phù hợp.</div>`;
    scheduleViewportSync();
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
        unitPrice: undefined,
        note: "",
        costGroupCode: "",
        supplierKey: "",
        supplierCode: "",
        supplierName: "",
      };
      const activeUnit = units[draft.unitIndex] || units[0];
      const validQty = parseValidQty(draft.qty);
      const hasDraft = validQty !== null;
      const factor = Math.max(roundQty(activeUnit.factor || 1), 0.0001);
      const convertedQty = hasDraft ? roundQty(validQty * factor) : 0;
      const showConvert = hasDraft && factor !== 1;

      const hasTouchedPrice = draft && draft.unitPrice !== undefined;
      const suggestedPriceText =
        !hasTouchedPrice && roundQty(item.lastUnitPrice) > 0
          ? formatQty(item.lastUnitPrice)
          : "";
      const priceInputValue = hasTouchedPrice
        ? String(draft.unitPrice ?? "")
        : suggestedPriceText;
      const isSuggestedPrice = !hasTouchedPrice && suggestedPriceText !== "";

      const priceVal = parseValidPrice(getEffectivePriceText(item, draft));
      const lineTotal =
        hasDraft && priceVal > 0 ? roundQty(validQty * priceVal) : 0;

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
                      u.label,
                    )}${!u.isBase ? ` (×${escapeHtml(formatQty(u.factor))})` : ""}</option>`,
                )
                .join("")}
            </select>`
          : `<div class="unit-hint">ĐVT: <strong>${escapeHtml(item.baseUnit)}</strong></div>`;

      const suggestedUnitQty =
        isReceive && !hasDraft
          ? getSuggestedReceiveUnitQty(item, activeUnit)
          : 0;
      const fillPendingBtn =
        isReceive && suggestedUnitQty > 0 && !hasDraft
          ? `<button type="button" class="fill-pending-btn" data-action="fill-suggested" data-code="${escapeHtml(item.code)}">Điền tồn (${escapeHtml(formatQty(suggestedUnitQty))})</button>`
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

      const totalHint =
        isReceive && lineTotal > 0
          ? `<div class="convert-hint" data-total-code="${escapeHtml(item.code)}">Thành tiền: ${escapeHtml(formatQty(lineTotal))}</div>`
          : `<div class="convert-hint hidden" data-total-code="${escapeHtml(item.code)}"></div>`;

      const cardVendorBtn = isReceive
        ? renderCardVendorPickerBtn(item, draft)
        : "";
      const cardCostBtn = isReceive ? renderCardCostGroupBtn(item, draft) : "";
      const notePlaceholder = isReceive
        ? "Diễn giải / ghi chú..."
        : "Ghi chú thêm cho món báo...";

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

      const hasPickers = Boolean(isReceive && (cardVendorBtn || cardCostBtn));

      return `
        <article class="item-card${hasDraft ? " drafted" : ""}" data-card-code="${escapeHtml(item.code)}">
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
                  !isReceive && item.department
                    ? `<div class="item-sub">${escapeHtml(item.department)}</div>`
                    : ""
                }
              </div>
              <div class="item-controls-col">
                ${
                  hasPickers
                    ? `<div class="item-sub-row">
                        ${cardVendorBtn}
                        ${cardCostBtn}
                      </div>`
                    : ""
                }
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

  scheduleViewportSync();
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
    scheduleViewportSync();
    return;
  }

  if (items.length === 0) {
    el.summaryContainer.innerHTML = `<div class="state-box">Không có mặt hàng phát sinh báo/nhận phù hợp với tìm kiếm.</div>`;
    scheduleViewportSync();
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

  scheduleViewportSync();
}

function render() {
  renderHeaderControls();
  renderEntriesView();
  renderSummaryView();
}

function syncCardLiveState(code) {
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
    note: "",
    costGroupCode: "",
  };
  const activeUnit = units[draft.unitIndex] || units[0];
  const validQty = parseValidQty(draft.qty);
  const hasDraft = validQty !== null;
  const factor = Math.max(roundQty(activeUnit.factor || 1), 0.0001);
  const convertedQty = hasDraft ? roundQty(validQty * factor) : 0;
  const showConvert = hasDraft && factor !== 1;
  const priceVal = parseValidPrice(getEffectivePriceText(item, draft));
  const lineTotal =
    state.activeMode === "RECEIVE" && hasDraft && priceVal > 0
      ? roundQty(validQty * priceVal)
      : 0;

  card.classList.toggle("drafted", hasDraft);
  const convertEl = card.querySelector(
    `[data-convert-code="${CSS.escape(code)}"]`,
  );
  if (convertEl) {
    convertEl.textContent = showConvert
      ? `Quy đổi: ${escapeHtml(formatQty(convertedQty))} ${item.baseUnit}`
      : "";
    convertEl.classList.toggle("hidden", !showConvert);
  }

  const totalEl = card.querySelector(`[data-total-code="${CSS.escape(code)}"]`);
  if (totalEl) {
    totalEl.textContent =
      lineTotal > 0 ? `Thành tiền: ${escapeHtml(formatQty(lineTotal))}` : "";
    totalEl.classList.toggle("hidden", lineTotal <= 0);
  }
}

function clearSuggestedPriceIfNeeded(target) {
  if (
    !target ||
    !target.matches ||
    !target.matches("input.price-input[data-suggested-price='1']")
  ) {
    return;
  }
  const code = target.getAttribute("data-code");
  if (!code) return;

  target.removeAttribute("data-suggested-price");
  target.value = "";

  const item = state.items.find((i) => i.code === code);
  const key = getDraftKey(code, state.activeMode);
  const cur = state.drafts[key] || {
    qty: "",
    unitIndex: item ? getDefaultUnitIndex(item, state.activeMode) : 0,
    unitPrice: "",
    note: "",
    costGroupCode: "",
    supplierKey: "",
    supplierCode: "",
    supplierName: "",
  };

  state.drafts[key] = { ...cur, unitPrice: "" };
  syncCardLiveState(code);
  updateStatusCountersAndFooter();
}

async function loadData(forceRefresh = false) {
  state.loading = true;
  state.errorMsg = "";
  state.statusText = forceRefresh
    ? "Đang làm mới dữ liệu..."
    : "Đang tải dữ liệu ngày...";
  render();

  try {
    const res = await callGas("getDailyOrderReceiveData", [
      state.date,
      Boolean(forceRefresh),
    ]);
    if (!res || res.ok === false) {
      state.errorMsg = (res && res.error) || "Dữ liệu trả về không hợp lệ.";
      state.items = [];
      state.vendors = [];
      state.costGroups = [];
    } else {
      state.date = res.date || state.date;
      state.items = Array.isArray(res.items) ? res.items : [];
      state.costGroups = Array.isArray(res.costGroups) ? res.costGroups : [];
      const rawVendors = Array.isArray(res.vendors) ? res.vendors : [];
      state.vendors = rawVendors.map((v, idx) => ({
        code: String(v.code || "").trim(),
        name: String(v.name || "").trim(),
        group: String(v.group || "").trim(),
        department: String(v.department || "").trim(),
        note: String(v.note || "").trim(),
        _key: buildVendorKey(v, idx),
      }));
      if (
        state.lastVendorKey &&
        !state.vendors.some((v) => v._key === state.lastVendorKey)
      ) {
        state.lastVendorKey = "";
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
  if (state.activeMode === "SUMMARY" || state.submitting || isSubmittingLock)
    return;

  const activeStaffInput =
    state.activeMode === "RECEIVE" ? el.staffNameInput : el.orderStaffInput;
  const cleanStaff = String(
    (activeStaffInput && activeStaffInput.value) || state.staffName || "",
  ).trim();
  if (!cleanStaff) {
    if (activeStaffInput) {
      activeStaffInput.classList.add("input-error");
      activeStaffInput.focus();
    }
    showModal(
      "Thiếu thông tin",
      "Vui lòng nhập Tên người thực hiện trước khi gửi phiếu.",
    );
    return;
  }

  const pending = getPendingEntries();
  if (pending.length === 0) return;

  if (state.activeMode === "RECEIVE" && state.vendors.length > 0) {
    const missingVendorEntry = pending.find(
      (e) => !e.supplierName && !e.supplierCode,
    );
    if (missingVendorEntry) {
      openPickerSheet("vendor", missingVendorEntry.code);
      showModal(
        "Thiếu nhà cung cấp",
        `Vui lòng chọn Nhà cung cấp cho món "${missingVendorEntry.name}" (${missingVendorEntry.code}).`,
      );
      return;
    }
  }

  isSubmittingLock = true;
  el.staffNameInput?.classList.remove("input-error");
  el.orderStaffInput?.classList.remove("input-error");
  setStaffNameValue(cleanStaff);
  try {
    localStorage.setItem("nh_staff_name", cleanStaff);
  } catch (_e) {}

  state.submitting = true;
  updateStatusCountersAndFooter();

  const distinctSuppliers = Array.from(
    new Set(
      pending
        .map((e) => String(e.supplierName || e.supplierCode || "").trim())
        .filter(Boolean),
    ),
  );
  const firstEntryWithVendor = pending.find(
    (e) => e.supplierName || e.supplierCode,
  );

  const payload = {
    date: state.date,
    mode: state.activeMode.toLowerCase(),
    staffName: cleanStaff,
    supplierCode:
      distinctSuppliers.length === 1 && firstEntryWithVendor
        ? firstEntryWithVendor.supplierCode
        : "",
    supplierName: distinctSuppliers.length === 1 ? distinctSuppliers[0] : "",
    departmentScope: "",
    costGroupCode: "",
    orderDate: state.date,
    entries: pending,
  };

  try {
    const res = await callGas("submitOrderReceiveBatch", [payload], 0);
    if (res && res.success !== false) {
      const preview = pending
        .slice(0, 8)
        .map((e) => {
          const totalPart =
            e.lineTotal > 0 ? ` (${formatQty(e.lineTotal)})` : "";
          const nccPart = e.supplierName ? ` [${e.supplierName}]` : "";
          const notePart = e.note ? ` — ${e.note}` : "";
          return `• ${e.name}: ${formatQty(e.convertedQty)} ${e.baseUnit}${totalPart}${nccPart}${notePart}`;
        })
        .join("\n");
      const extra =
        pending.length > 8 ? `\n...và ${pending.length - 8} mặt hàng khác` : "";
      const vendorSummary =
        state.activeMode === "RECEIVE" && distinctSuppliers.length > 0
          ? `\nNhà cung cấp: ${distinctSuppliers.join(", ")}`
          : "";

      showModal(
        "Lưu phiếu thành công",
        `Đã ghi ${res.savedCount || pending.length} dòng ngày ${state.date}.${vendorSummary}`,
        `Người thực hiện: ${cleanStaff}\n${preview}${extra}`,
      );

      state.items.forEach((i) => {
        delete state.drafts[getDraftKey(i.code, state.activeMode)];
      });
      await loadData(true);
    } else {
      showModal(
        "Gửi phiếu thất bại",
        (res && res.message) || "Không thể lưu dữ liệu.",
      );
    }
  } catch (err) {
    showModal(
      "Lỗi kết nối máy chủ",
      err && err.message ? err.message : String(err),
    );
  } finally {
    isSubmittingLock = false;
    state.submitting = false;
    updateStatusCountersAndFooter();
  }
}

function focusNextEntryInput(currentInput) {
  if (!el.listContainer || !currentInput) return;
  const inputs = Array.from(
    el.listContainer.querySelectorAll(
      'input[data-action="qty"], input[data-action="price"]',
    ),
  );
  const idx = inputs.indexOf(currentInput);
  if (idx >= 0 && idx + 1 < inputs.length) {
    inputs[idx + 1].focus();
    ensureFocusedCardVisible(inputs[idx + 1]);
  }
}

function bindEvents() {
  window.addEventListener("resize", scheduleViewportSync);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", scheduleViewportSync);
    window.visualViewport.addEventListener("scroll", scheduleViewportSync);
  }
  if (typeof ResizeObserver !== "undefined" && el.appFooter) {
    const footerObserver = new ResizeObserver(() => scheduleViewportSync());
    footerObserver.observe(el.appFooter);
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (pickerOpen) {
        e.preventDefault();
        closePickerSheet(true);
        return;
      }
      if (isModalOpen()) {
        e.preventDefault();
        hideModal();
        return;
      }
    }

    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      if (!pickerOpen && !isModalOpen() && !el.submitBtn.disabled) {
        e.preventDefault();
        handleSubmit();
      }
      return;
    }

    if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const active = document.activeElement;
      const isTyping =
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.tagName === "SELECT" ||
          active.isContentEditable);
      if (
        !isTyping &&
        !pickerOpen &&
        !isModalOpen() &&
        state.activeMode !== "SUMMARY" &&
        el.searchInput
      ) {
        e.preventDefault();
        el.searchInput.focus();
        el.searchInput.select();
      }
    }
  });

  document.addEventListener("focusin", (e) => {
    const target = e.target;
    if (target && target.matches("input, select, textarea")) {
      syncBottomSearchOffset();
      ensureFocusedCardVisible(target);
      setTimeout(syncBottomSearchOffset, 150);
      setTimeout(syncBottomSearchOffset, 350);
    }
  });

  document.addEventListener("focusout", () => {
    setTimeout(syncBottomSearchOffset, 120);
  });

  el.dateSelect.addEventListener("change", () => {
    if (!el.dateSelect.value) return;
    state.date = el.dateSelect.value;
    loadData(false);
    scrollToTopSmooth();
  });

  el.todayBtn.addEventListener("click", () => {
    state.date = getTodayISO();
    loadData(false);
    scrollToTopSmooth();
  });

  el.tomorrowBtn.addEventListener("click", () => {
    state.date = addDaysISO(getTodayISO(), 1);
    loadData(false);
    scrollToTopSmooth();
  });

  el.refreshBtn.addEventListener("click", () => loadData(true));

  el.tabOrder.addEventListener("click", () => {
    state.activeMode = "ORDER";
    state.statusFilter = "ALL";
    state.quickFilter = "ALL";
    render();
    scrollToTopSmooth();
  });

  el.tabReceive.addEventListener("click", () => {
    state.activeMode = "RECEIVE";
    state.statusFilter = "ALL";
    render();
    scrollToTopSmooth();
  });

  el.tabSummary.addEventListener("click", () => {
    state.activeMode = "SUMMARY";
    state.statusFilter = "ALL";
    state.quickFilter = "ALL";
    render();
    scrollToTopSmooth();
  });

  el.staffNameInput?.addEventListener("input", () => {
    setStaffNameValue(el.staffNameInput.value);
  });

  el.orderStaffInput?.addEventListener("input", () => {
    setStaffNameValue(el.orderStaffInput.value);
  });

  el.clearOrderStaffBtn?.addEventListener("click", () => {
    setStaffNameValue("");
    el.orderStaffInput?.focus();
  });

  el.clearReceiveStaffBtn?.addEventListener("click", () => {
    setStaffNameValue("");
    el.staffNameInput?.focus();
  });

  if (el.vendorSheetSearchInput) {
    el.vendorSheetSearchInput.addEventListener("input", () => {
      state.sheetSearchKeyword = el.vendorSheetSearchInput.value;
      renderPickerList();
    });

    el.vendorSheetSearchInput.addEventListener("keydown", (e) => {
      if (!pickerOpen) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        updatePickerKeyboardHighlight(state.pickerHighlightIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        updatePickerKeyboardHighlight(state.pickerHighlightIndex - 1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const buttons = el.vendorPickerList
          ? Array.from(
              el.vendorPickerList.querySelectorAll("button[data-pick-value]"),
            )
          : [];
        const pickedBtn =
          buttons[state.pickerHighlightIndex] || buttons[0] || null;
        if (pickedBtn) {
          applyPickedValue(pickedBtn.getAttribute("data-pick-value") ?? "");
        }
      }
    });
  }

  if (el.vendorPickerList) {
    el.vendorPickerList.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-pick-value]");
      if (!btn) return;
      applyPickedValue(btn.getAttribute("data-pick-value") ?? "");
    });
  }

  if (el.vendorCloseBtn) {
    el.vendorCloseBtn.addEventListener("click", () => closePickerSheet(true));
  }

  if (el.vendorBackdrop) {
    el.vendorBackdrop.addEventListener("click", () => closePickerSheet(true));
  }

  if (el.itemGroupPickerBtn) {
    el.itemGroupPickerBtn.addEventListener("click", () => {
      openPickerSheet("item_group", "", el.itemGroupPickerBtn);
    });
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
    scrollToTopSmooth();
  });

  if (el.quickFilterRow) {
    el.quickFilterRow.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-quick]");
      if (!btn) return;
      state.quickFilter = btn.getAttribute("data-quick") || "ALL";
      updateStatusCountersAndFooter();
      renderEntriesView();
      scrollToTopSmooth();
    });
  }

  el.listContainer.addEventListener("pointerdown", (e) => {
    clearSuggestedPriceIfNeeded(e.target);
  });

  el.listContainer.addEventListener("focusin", (e) => {
    clearSuggestedPriceIfNeeded(e.target);
  });

  el.listContainer.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    if (!target || !target.matches) return;
    if (
      target.matches('input[data-action="qty"], input[data-action="price"]')
    ) {
      e.preventDefault();
      focusNextEntryInput(target);
    }
  });

  el.listContainer.addEventListener("click", (e) => {
    const vendorBtn = e.target.closest("button[data-action='pick-vendor']");
    if (vendorBtn) {
      const code = vendorBtn.getAttribute("data-code");
      if (code) openPickerSheet("vendor", code, vendorBtn);
      return;
    }

    const costBtn = e.target.closest("button[data-action='pick-cost']");
    if (costBtn) {
      const code = costBtn.getAttribute("data-code");
      if (code) openPickerSheet("cost", code, costBtn);
      return;
    }

    const suggestBtn = e.target.closest("button[data-action='fill-suggested']");
    if (suggestBtn) {
      const code = suggestBtn.getAttribute("data-code");
      if (!code) return;
      const item = state.items.find((i) => i.code === code);
      if (!item) return;

      const units = getItemUnits(item);
      const key = getDraftKey(code, state.activeMode);
      const cur = state.drafts[key] || {};
      const unitIdx = Number.isInteger(cur.unitIndex)
        ? cur.unitIndex
        : getDefaultUnitIndex(item, "RECEIVE");
      const activeUnit = units[unitIdx] || units[0];
      const suggestedQty = getSuggestedReceiveUnitQty(item, activeUnit);
      if (suggestedQty <= 0) return;

      state.drafts[key] = {
        ...cur,
        qty: formatQty(suggestedQty),
        unitIndex: unitIdx,
        unitPrice: cur.unitPrice,
        note: cur.note ?? "",
        costGroupCode: cur.costGroupCode ?? "",
        supplierKey: cur.supplierKey ?? "",
        supplierCode: cur.supplierCode ?? "",
        supplierName: cur.supplierName ?? "",
      };

      renderEntriesView();
      updateStatusCountersAndFooter();
      if (window.innerWidth >= 900) {
        focusCardField(code, "price");
      }
      return;
    }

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
      unitPrice: cur.unitPrice,
      note: cur.note ?? "",
      costGroupCode: cur.costGroupCode ?? "",
      supplierKey: cur.supplierKey ?? "",
      supplierCode: cur.supplierCode ?? "",
      supplierName: cur.supplierName ?? "",
    };

    renderEntriesView();
    updateStatusCountersAndFooter();
  });

  el.listContainer.addEventListener("input", (e) => {
    const target = e.target;
    if (!target) return;
    const action = target.getAttribute("data-action");
    if (action !== "qty" && action !== "price" && action !== "note") return;
    const code = target.getAttribute("data-code");
    if (!code) return;

    const item = state.items.find((i) => i.code === code);
    const key = getDraftKey(code, state.activeMode);
    const cur = state.drafts[key] || {
      qty: "",
      unitIndex: item ? getDefaultUnitIndex(item, state.activeMode) : 0,
      unitPrice: undefined,
      note: "",
      costGroupCode: "",
      supplierKey: "",
      supplierCode: "",
      supplierName: "",
    };

    if (action === "qty") {
      const val = target.value;
      const hasNote = Boolean(String(cur.note || "").trim());
      if (val.trim() === "" && !hasNote) {
        delete state.drafts[key];
      } else {
        state.drafts[key] = { ...cur, qty: val };
      }
    } else if (action === "price") {
      target.removeAttribute("data-suggested-price");
      state.drafts[key] = { ...cur, unitPrice: target.value };
    } else if (action === "note") {
      state.drafts[key] = { ...cur, note: target.value };
    }

    syncCardLiveState(code);
    updateStatusCountersAndFooter();
  });

  el.listContainer.addEventListener("change", (e) => {
    const target = e.target;
    if (!target) return;
    const action = target.getAttribute("data-action");
    if (action !== "unit") return;
    const code = target.getAttribute("data-code");
    if (!code) return;

    const item = state.items.find((i) => i.code === code);
    const key = getDraftKey(code, state.activeMode);
    const cur = state.drafts[key] || {
      qty: "",
      unitIndex: item ? getDefaultUnitIndex(item, state.activeMode) : 0,
      unitPrice: undefined,
      note: "",
      costGroupCode: "",
      supplierKey: "",
      supplierCode: "",
      supplierName: "",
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
    setStaffNameValue(savedStaff);
  }
} catch (_e) {}

bindEvents();
render();
loadData(false);
