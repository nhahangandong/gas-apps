import "./style.css";
import { callGas } from "./gasClient.js";

const STAFF_STORAGE_KEY = "kk_staff_name";

const state = {
  activeView: "count",
  inventory: null,
  loading: true,
  statusText: "Đang đồng bộ danh mục từ Google Sheets...",
  errorMsg: "",
  staffName: "",
  selectedPeriod: "",
  customPeriods: [],
  showNewPeriod: false,
  filtersCollapsed: false,
  deptFilter: "ALL",
  categoryFilter: "ALL",
  searchQuery: "",
  statusFilter: "ALL",
  drafts: {},
  submitting: false,
};

const el = {
  periodSelect: document.getElementById("periodSelect"),
  toggleNewPeriodBtn: document.getElementById("toggleNewPeriodBtn"),
  newPeriodBox: document.getElementById("newPeriodBox"),
  newPeriodInput: document.getElementById("newPeriodInput"),
  applyNewPeriodBtn: document.getElementById("applyNewPeriodBtn"),
  refreshBtn: document.getElementById("refreshBtn"),
  toggleFiltersBtn: document.getElementById("toggleFiltersBtn"),
  filtersPanel: document.getElementById("filtersPanel"),
  statusPills: document.getElementById("statusPills"),
  tabCount: document.getElementById("tabCount"),
  tabHistory: document.getElementById("tabHistory"),
  viewCount: document.getElementById("viewCount"),
  viewHistory: document.getElementById("viewHistory"),
  staffNameInput: document.getElementById("staffNameInput"),
  clearStaffBtn: document.getElementById("clearStaffBtn"),
  deptSelect: document.getElementById("deptSelect"),
  bottomSearchBar: document.getElementById("bottomSearchBar"),
  searchInput: document.getElementById("searchInput"),
  clearSearchBtn: document.getElementById("clearSearchBtn"),
  categorySelect: document.getElementById("categorySelect"),
  listContainer: document.getElementById("listContainer"),
  historyContainer: document.getElementById("historyContainer"),
  statPeriod: document.getElementById("statPeriod"),
  statCounted: document.getElementById("statCounted"),
  statUncounted: document.getElementById("statUncounted"),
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

let lastScrollY = window.scrollY || 0;
let autoCollapsedByScroll = false;
let ignoreScrollUntil = 0;

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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

function parseValidQty(rawVal) {
  const s = String(rawVal ?? "")
    .trim()
    .replace(",", ".");
  if (s === "") return null;
  const n = parseFloat(s);
  if (!isFinite(n) || n < 0) return null;
  return roundQty(n);
}

function normalizePeriodInput(raw) {
  const s = String(raw ?? "").trim();
  if (/^\d{4}-\d{2}$/.test(s)) {
    const m = parseInt(s.slice(5, 7), 10);
    return m >= 1 && m <= 12 ? s : "";
  }
  const my = s.match(/^(\d{1,2})[\/\-](\d{4})$/);
  if (my) {
    const m = parseInt(my[1], 10);
    return m >= 1 && m <= 12 ? `${my[2]}-${my[1].padStart(2, "0")}` : "";
  }
  return "";
}

function showModal(title, body, detail = "") {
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

function syncStaffClearButton() {
  if (!el.clearStaffBtn || !el.staffNameInput) return;
  el.clearStaffBtn.classList.toggle(
    "hidden",
    el.staffNameInput.value.length === 0,
  );
}

function isTypingElement(target) {
  if (!target || !(target instanceof Element)) return false;
  if (target.closest("input, textarea, select, [contenteditable='true']")) {
    return true;
  }
  return Boolean(target.isContentEditable);
}

function focusQuickSearch() {
  if (!el.searchInput) return;
  if (el.bottomSearchBar) {
    el.bottomSearchBar.classList.remove("hidden");
  }
  el.searchInput.scrollIntoView({ behavior: "smooth", block: "nearest" });
  el.searchInput.focus({ preventScroll: true });
  if (el.searchInput.value) {
    el.searchInput.select();
  }
}

function syncSearchPlaceholderHint() {
  if (!el.searchInput) return;
  const isDesktop = window.matchMedia("(min-width: 600px)").matches;
  el.searchInput.placeholder = isDesktop
    ? "Tìm tên hoặc mã mặt hàng... (Ctrl+K hoặc /)"
    : "Tìm tên hoặc mã mặt hàng...";
}

function getPeriodsList() {
  const set = new Set([
    ...(state.inventory && Array.isArray(state.inventory.periods)
      ? state.inventory.periods
      : []),
    ...state.customPeriods,
    ...(state.selectedPeriod ? [state.selectedPeriod] : []),
  ]);
  return Array.from(set).sort();
}

function getAllItems() {
  return state.inventory && Array.isArray(state.inventory.items)
    ? state.inventory.items
    : [];
}

function getItemBaseUnit(item) {
  if (!item) return "";
  const explicit = String(item.baseUnit || item.unit || "").trim();
  if (explicit) return explicit;
  const baseObj =
    Array.isArray(item.units) &&
    item.units.find((u) => u && (u.isBase || Number(u.factor) === 1));
  return baseObj ? String(baseObj.label || "").trim() : "";
}

function getItemUnits(item) {
  const baseUnit = getItemBaseUnit(item);
  if (Array.isArray(item.units) && item.units.length > 0) {
    return item.units;
  }
  return [{ label: baseUnit, factor: 1, isBase: true }];
}

function computeDraftCalc(item, draft) {
  const units = getItemUnits(item);
  const safeDraft = draft || { qty: "", mode: "add", unitIndex: 0 };
  const activeUnit = units[safeDraft.unitIndex] || units[0];
  const validQty = parseValidQty(safeDraft.qty);
  const hasDraft = validQty !== null;
  const factor =
    roundQty(activeUnit && activeUnit.factor) > 0
      ? roundQty(activeUnit.factor)
      : 1;
  const convertedQty = hasDraft ? roundQty(validQty * factor) : 0;
  const showConvert = hasDraft && (Number(factor) !== 1 || units.length > 1);

  return {
    units,
    activeUnit,
    validQty,
    hasDraft,
    factor,
    convertedQty,
    showConvert,
    baseUnit: getItemBaseUnit(item) || (activeUnit && activeUnit.label) || "",
  };
}

function getDeptItems() {
  const items = getAllItems();
  if (state.deptFilter === "ALL") return items;
  return items.filter(
    (i) =>
      String(i.department || "")
        .trim()
        .toLowerCase() === state.deptFilter.trim().toLowerCase(),
  );
}

function getAvailableCategoriesForDept() {
  return Array.from(
    new Set(
      getDeptItems()
        .map((i) => String(i.category || "").trim())
        .filter(Boolean),
    ),
  ).sort((a, b) => a.localeCompare(b, "vi"));
}

function syncCategoryFilterWithDept() {
  if (state.categoryFilter === "ALL") return;
  const availableCats = getAvailableCategoriesForDept();
  const matched = availableCats.find(
    (c) =>
      c.toLowerCase() ===
      String(state.categoryFilter || "")
        .trim()
        .toLowerCase(),
  );
  state.categoryFilter = matched || "ALL";
}

function getScopeItems() {
  const kw = state.searchQuery.trim().toLowerCase();
  const activeCat = String(state.categoryFilter || "")
    .trim()
    .toLowerCase();

  return getDeptItems().filter((item) => {
    const itemCat = String(item.category || "")
      .trim()
      .toLowerCase();
    const matchCat = state.categoryFilter === "ALL" || itemCat === activeCat;
    const matchKw =
      !kw ||
      String(item.name || "")
        .toLowerCase()
        .includes(kw) ||
      String(item.code || "")
        .toLowerCase()
        .includes(kw);
    return matchCat && matchKw;
  });
}

function getFilteredItems() {
  return getScopeItems().filter((item) => {
    if (state.statusFilter === "COUNTED") return Boolean(item.isCounted);
    if (state.statusFilter === "UNCOUNTED") return !item.isCounted;
    return true;
  });
}

function getPendingEntries() {
  const itemsByCode = new Map(getAllItems().map((i) => [i.code, i]));
  const entries = [];

  for (const [code, d] of Object.entries(state.drafts)) {
    const qty = parseValidQty(d.qty);
    if (qty === null) continue;
    const item = itemsByCode.get(code);
    const units = item ? getItemUnits(item) : [{ label: "", factor: 1 }];
    const activeUnit = units[d.unitIndex || 0] || units[0];
    const factor =
      roundQty(activeUnit.factor) > 0 ? roundQty(activeUnit.factor) : 1;
    const baseUnit =
      getItemBaseUnit(item) || (activeUnit && activeUnit.label) || "";
    const unitLabel = activeUnit.label || baseUnit || "";

    entries.push({
      code,
      name: (item && item.name) || code,
      qty,
      factor,
      unitLabel,
      baseUnit,
      department:
        (item && item.department) ||
        (state.deptFilter !== "ALL" ? state.deptFilter : ""),
      convertedQty: roundQty(qty * factor),
      mode: d.mode === "overwrite" ? "overwrite" : "add",
    });
  }

  return entries;
}

function openDraftsPreviewModal() {
  const pending = getPendingEntries();
  if (pending.length === 0) {
    showModal(
      "Danh sách nháp kiểm kê",
      `Chưa có mặt hàng nào được nhập số lượng cho kỳ ${state.selectedPeriod || "hiện tại"}.`,
    );
    return;
  }

  const lines = pending.map((e, idx) => {
    const unitPart = `${formatQty(e.qty)} ${e.unitLabel || e.baseUnit} (×${formatQty(e.factor)})`;
    const convPart =
      e.factor !== 1 && e.baseUnit
        ? ` → ${formatQty(e.convertedQty)} ${e.baseUnit}`
        : ` [${e.baseUnit || "-"}]`;
    const modePart = e.mode === "overwrite" ? " [Ghi đè]" : "";
    return `${idx + 1}. ${e.name} (${e.code}): ${unitPart}${convPart}${modePart}`;
  });

  showModal(
    `Món nháp kiểm kê (${pending.length} món)`,
    `Kỳ kiểm kê: ${state.selectedPeriod || "-"}`,
    lines.join("\n"),
  );
}

function updateStatusCountersAndFooter() {
  const scopeItems = getScopeItems();
  const totalAll = scopeItems.length;
  const totalCounted = scopeItems.filter((i) => i.isCounted).length;
  const totalUncounted = totalAll - totalCounted;

  el.statusPills.querySelectorAll("button[data-status]").forEach((btn) => {
    const st = btn.getAttribute("data-status");
    btn.classList.toggle("is-active", st === state.statusFilter);
    if (st === "ALL") btn.textContent = `Tất cả (${totalAll})`;
    if (st === "UNCOUNTED") btn.textContent = `Chưa đếm (${totalUncounted})`;
    if (st === "COUNTED") btn.textContent = `Đã đếm (${totalCounted})`;
  });

  const pending = getPendingEntries();
  el.draftCountText.textContent = String(pending.length);
  el.clearDraftsBtn.classList.toggle(
    "hidden",
    pending.length === 0 || state.submitting,
  );
  el.submitBtn.disabled = pending.length === 0 || state.submitting;
  el.submitBtn.textContent = state.submitting
    ? "Đang lưu..."
    : "Gửi Phiếu Kiểm Kê";

  const isCountView = state.activeView === "count";
  el.appFooter.classList.toggle("hidden", !isCountView);
  if (el.bottomSearchBar) {
    el.bottomSearchBar.classList.remove("hidden");
  }
}

function renderHeaderControls() {
  const periods = getPeriodsList();
  el.periodSelect.innerHTML = periods
    .map(
      (p) =>
        `<option value="${escapeHtml(p)}"${p === state.selectedPeriod ? " selected" : ""}>${escapeHtml(p)}</option>`,
    )
    .join("");

  el.newPeriodBox.classList.toggle("hidden", !state.showNewPeriod);
  el.filtersPanel.classList.toggle("hidden", state.filtersCollapsed);
  el.toggleFiltersBtn.textContent = state.filtersCollapsed
    ? "▼ Bộ lọc"
    : "▲ Thu gọn";
  el.clearSearchBtn.classList.toggle("hidden", !state.searchQuery);
  syncStaffClearButton();

  const isCountView = state.activeView === "count";
  el.tabCount.classList.toggle("is-active", isCountView);
  el.tabCount.setAttribute("aria-selected", String(isCountView));
  el.tabHistory.classList.toggle("is-active", !isCountView);
  el.tabHistory.setAttribute("aria-selected", String(!isCountView));
  el.viewCount.classList.toggle("hidden", !isCountView);
  el.viewHistory.classList.toggle("hidden", isCountView);

  const depts =
    state.inventory && Array.isArray(state.inventory.departments)
      ? state.inventory.departments
      : [];
  el.deptSelect.innerHTML =
    `<option value="ALL">Tất cả bộ phận</option>` +
    depts
      .map(
        (d) =>
          `<option value="${escapeHtml(d)}"${d === state.deptFilter ? " selected" : ""}>${escapeHtml(d)}</option>`,
      )
      .join("");

  syncCategoryFilterWithDept();
  const cats = getAvailableCategoriesForDept();
  el.categorySelect.innerHTML =
    `<option value="ALL">Tất cả nhóm</option>` +
    cats
      .map(
        (c) =>
          `<option value="${escapeHtml(c)}"${c === state.categoryFilter ? " selected" : ""}>${escapeHtml(c)}</option>`,
      )
      .join("");

  updateStatusCountersAndFooter();
}

function renderCountView() {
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
    document
      .getElementById("inlineRetryBtn")
      ?.addEventListener("click", () =>
        loadInventory(state.selectedPeriod, true),
      );
    return;
  }

  const items = getFilteredItems();
  if (items.length === 0) {
    el.listContainer.innerHTML = `<div class="state-box">Không tìm thấy mặt hàng phù hợp.</div>`;
    return;
  }

  el.listContainer.innerHTML = items
    .map((item) => {
      const draft = state.drafts[item.code] || {
        qty: "",
        mode: "add",
        unitIndex: 0,
      };
      const calc = computeDraftCalc(item, draft);
      const baseUnitLabel = calc.baseUnit || "-";

      const statusBadge = item.isCounted
        ? `<span class="counted-badge">Đã đếm: ${escapeHtml(formatQty(item.countedQty))} ${escapeHtml(baseUnitLabel)}</span>`
        : `<span class="uncounted-badge">Chưa đếm</span>`;

      const unitControl =
        calc.units.length > 1
          ? `<select class="unit-select" data-action="unit" data-code="${escapeHtml(item.code)}">
              ${calc.units
                .map(
                  (u, idx) =>
                    `<option value="${idx}"${idx === Number(draft.unitIndex || 0) ? " selected" : ""}>${escapeHtml(
                      u.label,
                    )}${Number(u.factor) !== 1 ? ` (×${escapeHtml(u.factor)})` : ""}</option>`,
                )
                .join("")}
            </select>`
          : `<div class="unit-hint">ĐVT chuẩn: <strong>${escapeHtml(baseUnitLabel)}</strong></div>`;

      const modeBar = item.isCounted
        ? `<div class="mode-bar">
            <span class="mode-label">Trùng mã trong kỳ:</span>
            <div class="mode-options">
              <label>
                <input type="radio" name="mode_${escapeHtml(item.code)}" value="add" ${
                  draft.mode !== "overwrite" ? "checked" : ""
                } data-action="mode" data-code="${escapeHtml(item.code)}" />
                <span>Cộng (+${escapeHtml(formatQty(item.countedQty))})</span>
              </label>
              <label style="color: var(--rose-text); font-weight: 600;">
                <input type="radio" name="mode_${escapeHtml(item.code)}" value="overwrite" ${
                  draft.mode === "overwrite" ? "checked" : ""
                } data-action="mode" data-code="${escapeHtml(item.code)}" />
                <span>Ghi đè</span>
              </label>
            </div>
          </div>`
        : "";

      return `
        <article class="item-card${calc.hasDraft ? " drafted" : ""}" data-card-code="${escapeHtml(item.code)}">
          <div class="item-main">
            <div class="item-meta">
              <div class="badges">
                <span class="code-badge">${escapeHtml(item.code)}</span>
                <span class="cat-text">${escapeHtml(item.category)}</span>
                ${statusBadge}
              </div>
              <div class="item-name">${escapeHtml(item.name)}</div>
              <div class="item-sub">${escapeHtml(item.department || "Chưa phân bộ phận")} • ĐVT chuẩn: <strong>${escapeHtml(baseUnitLabel)}</strong></div>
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
              <div class="convert-hint${calc.showConvert ? "" : " hidden"}" data-convert-code="${escapeHtml(item.code)}">
                ${calc.showConvert ? `Quy đổi: ${formatQty(calc.convertedQty)} ${escapeHtml(baseUnitLabel)}` : ""}
              </div>
            </div>
          </div>
          ${modeBar}
        </article>
      `;
    })
    .join("");
}

function renderHistoryView() {
  const scopeItems = getScopeItems();
  const countedItems = getFilteredItems().filter((i) => i.isCounted);
  const totalAll = scopeItems.length;
  const totalCounted = scopeItems.filter((i) => i.isCounted).length;

  el.statPeriod.textContent = state.selectedPeriod || "-";
  el.statCounted.textContent = String(totalCounted);
  el.statUncounted.textContent = String(Math.max(0, totalAll - totalCounted));

  if (state.loading) {
    el.historyContainer.innerHTML = `<div class="state-box">${escapeHtml(state.statusText)}</div>`;
    return;
  }

  if (countedItems.length === 0) {
    el.historyContainer.innerHTML = `<div class="state-box">Chưa có mặt hàng nào được ghi nhận trong kỳ này.</div>`;
    return;
  }

  el.historyContainer.innerHTML = countedItems
    .map((item) => {
      const baseUnitLabel = getItemBaseUnit(item);
      return `
        <div class="item-card history-row">
          <div class="item-meta">
            <div class="badges">
              <span class="code-badge">${escapeHtml(item.code)}</span>
              <span class="cat-text">${escapeHtml(item.category)}</span>
              <span class="item-sub">${escapeHtml(item.department || "")}</span>
            </div>
            <div class="item-name">${escapeHtml(item.name)}</div>
          </div>
          <div class="history-qty">
            ${escapeHtml(formatQty(item.countedQty))} <span>${escapeHtml(baseUnitLabel)}</span>
          </div>
        </div>
      `;
    })
    .join("");
}

function render() {
  renderHeaderControls();
  renderCountView();
  renderHistoryView();
}

function syncCardLiveState(code) {
  const card = el.listContainer.querySelector(
    `[data-card-code="${CSS.escape(code)}"]`,
  );
  if (!card) return;
  const item = getAllItems().find((i) => i.code === code);
  if (!item) return;

  const draft = state.drafts[code] || { qty: "", mode: "add", unitIndex: 0 };
  const calc = computeDraftCalc(item, draft);

  card.classList.toggle("drafted", calc.hasDraft);
  const convertEl = card.querySelector(
    `[data-convert-code="${CSS.escape(code)}"]`,
  );
  if (convertEl) {
    convertEl.textContent = calc.showConvert
      ? `Quy đổi: ${formatQty(calc.convertedQty)} ${calc.baseUnit}`
      : "";
    convertEl.classList.toggle("hidden", !calc.showConvert);
  }
}

async function loadInventory(targetPeriod, forceRefresh) {
  state.loading = true;
  state.errorMsg = "";
  state.statusText = forceRefresh
    ? "Đang làm mới dữ liệu từ Google Sheets..."
    : "Đang đồng bộ danh mục từ Google Sheets...";
  render();

  try {
    const periodArg = targetPeriod || state.selectedPeriod || "";
    const res = await callGas(
      "getInventoryData",
      [periodArg, Boolean(forceRefresh)],
      2,
      1200,
      (attempt) => {
        state.statusText = `Máy chủ đang bận, tự động thử lại lần ${attempt}...`;
        renderCountView();
      },
    );

    if (!res || res.ok === false) {
      state.errorMsg = (res && res.error) || "Dữ liệu trả về không hợp lệ.";
    } else {
      state.inventory = res;
      state.selectedPeriod = res.period || periodArg;
    }
  } catch (err) {
    state.errorMsg = err && err.message ? err.message : String(err);
  } finally {
    state.loading = false;
    render();
  }
}

function applyNewPeriod() {
  const norm = normalizePeriodInput(el.newPeriodInput.value);
  if (!norm) {
    showModal(
      "Định dạng kỳ chưa đúng",
      "Vui lòng nhập kỳ theo định dạng YYYY-MM (ví dụ: 2026-12 hoặc 12/2026).",
    );
    return;
  }
  if (!state.customPeriods.includes(norm)) {
    state.customPeriods.push(norm);
  }
  state.showNewPeriod = false;
  el.newPeriodInput.value = "";
  state.drafts = {};
  state.selectedPeriod = norm;
  loadInventory(norm, false);
}

async function handleSubmit() {
  const pending = getPendingEntries();
  if (pending.length === 0 || state.submitting) return;

  const cleanStaff = String(el.staffNameInput.value || "").trim();
  if (!cleanStaff) {
    autoCollapsedByScroll = false;
    ignoreScrollUntil = Date.now() + 350;
    state.filtersCollapsed = false;
    renderHeaderControls();
    el.staffNameInput.classList.add("input-error");
    el.staffNameInput.focus();
    showModal(
      "Thiếu thông tin",
      "Vui lòng nhập Tên người kiểm kê trước khi gửi phiếu.",
    );
    return;
  }

  el.staffNameInput.classList.remove("input-error");
  state.staffName = cleanStaff;
  try {
    localStorage.setItem(STAFF_STORAGE_KEY, cleanStaff);
  } catch (_e) {}

  state.submitting = true;
  updateStatusCountersAndFooter();

  const payload = {
    period: state.selectedPeriod,
    staffName: cleanStaff,
    areaNote: state.deptFilter !== "ALL" ? state.deptFilter : "",
    entries: pending,
  };

  try {
    const res = await callGas("submitInventoryBatch", [payload], 1, 1500);
    if (res && res.success) {
      const preview = pending
        .slice(0, 8)
        .map(
          (e) =>
            `• ${e.name}: ${formatQty(e.qty)} ${e.unitLabel} (×${formatQty(e.factor)}) → ${formatQty(e.convertedQty)} ${e.baseUnit} (${e.mode === "overwrite" ? "Ghi đè" : "Cộng thêm"})`,
        )
        .join("\n");
      const extra =
        pending.length > 8 ? `\n...và ${pending.length - 8} mặt hàng khác` : "";

      showModal(
        "Ghi nhận kiểm kê thành công",
        `Đã lưu ${pending.length} mặt hàng vào kỳ ${state.selectedPeriod}.`,
        `Người kiểm: ${cleanStaff}\n${preview}${extra}`,
      );

      state.drafts = {};
      await loadInventory(state.selectedPeriod, true);
    } else {
      showModal(
        "Lưu phiếu chưa thành công",
        (res && res.message) || "Vui lòng thử lại.",
      );
    }
  } catch (err) {
    showModal(
      "Lỗi kết nối máy chủ",
      err && err.message ? err.message : String(err),
    );
  } finally {
    state.submitting = false;
    updateStatusCountersAndFooter();
  }
}

function bindEvents() {
  window.addEventListener("resize", syncSearchPlaceholderHint, {
    passive: true,
  });
  syncSearchPlaceholderHint();

  window.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || state.submitting) return;
    if (el.modalBackdrop && !el.modalBackdrop.classList.contains("hidden")) {
      return;
    }

    const key = e.key.toLowerCase();
    const isModK = (e.ctrlKey || e.metaKey) && !e.altKey && key === "k";
    const isSlash =
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      e.key === "/" &&
      !isTypingElement(e.target);

    if (isModK || isSlash) {
      e.preventDefault();
      focusQuickSearch();
      return;
    }

    if (e.key === "Escape" && document.activeElement === el.searchInput) {
      if (state.searchQuery) {
        e.preventDefault();
        state.searchQuery = "";
        el.searchInput.value = "";
        el.clearSearchBtn.classList.add("hidden");
        updateStatusCountersAndFooter();
        renderCountView();
        renderHistoryView();
      } else {
        el.searchInput.blur();
      }
    }
  });

  window.addEventListener(
    "scroll",
    () => {
      const currentY =
        window.scrollY || document.scrollingElement?.scrollTop || 0;
      const delta = currentY - lastScrollY;
      lastScrollY = currentY;

      if (Date.now() < ignoreScrollUntil) return;

      if (
        currentY > 140 &&
        delta > 14 &&
        !state.filtersCollapsed &&
        !state.showNewPeriod
      ) {
        state.filtersCollapsed = true;
        autoCollapsedByScroll = true;
        renderHeaderControls();
      } else if (
        currentY < 30 &&
        autoCollapsedByScroll &&
        state.filtersCollapsed
      ) {
        state.filtersCollapsed = false;
        autoCollapsedByScroll = false;
        renderHeaderControls();
      }
    },
    { passive: true },
  );

  el.tabCount.addEventListener("click", () => {
    state.activeView = "count";
    render();
  });

  el.tabHistory.addEventListener("click", () => {
    state.activeView = "history";
    render();
  });

  el.periodSelect.addEventListener("change", () => {
    state.selectedPeriod = el.periodSelect.value;
    state.drafts = {};
    loadInventory(state.selectedPeriod, false);
  });

  el.toggleNewPeriodBtn.addEventListener("click", () => {
    state.showNewPeriod = !state.showNewPeriod;
    renderHeaderControls();
    if (state.showNewPeriod) el.newPeriodInput.focus();
  });

  el.applyNewPeriodBtn.addEventListener("click", applyNewPeriod);
  el.newPeriodInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") applyNewPeriod();
  });

  el.refreshBtn.addEventListener("click", () =>
    loadInventory(state.selectedPeriod, true),
  );

  el.toggleFiltersBtn.addEventListener("click", () => {
    autoCollapsedByScroll = false;
    ignoreScrollUntil = Date.now() + 350;
    state.filtersCollapsed = !state.filtersCollapsed;
    lastScrollY = window.scrollY || document.scrollingElement?.scrollTop || 0;
    renderHeaderControls();
  });

  el.staffNameInput.addEventListener("input", () => {
    state.staffName = el.staffNameInput.value;
    if (state.staffName.trim()) {
      el.staffNameInput.classList.remove("input-error");
    }
    syncStaffClearButton();
  });

  el.clearStaffBtn?.addEventListener("click", () => {
    state.staffName = "";
    el.staffNameInput.value = "";
    el.staffNameInput.classList.remove("input-error");
    syncStaffClearButton();
    el.staffNameInput.focus();
  });

  el.deptSelect.addEventListener("change", () => {
    state.deptFilter = el.deptSelect.value;
    state.categoryFilter = "ALL";
    render();
  });

  el.categorySelect.addEventListener("change", () => {
    state.categoryFilter = el.categorySelect.value;
    render();
  });

  el.searchInput.addEventListener("input", () => {
    state.searchQuery = el.searchInput.value;
    el.clearSearchBtn.classList.toggle("hidden", !state.searchQuery);
    updateStatusCountersAndFooter();
    renderCountView();
    renderHistoryView();
  });

  el.clearSearchBtn.addEventListener("click", () => {
    state.searchQuery = "";
    el.searchInput.value = "";
    el.clearSearchBtn.classList.add("hidden");
    updateStatusCountersAndFooter();
    renderCountView();
    renderHistoryView();
    el.searchInput.focus();
  });

  el.statusPills.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-status]");
    if (!btn) return;
    state.statusFilter = btn.getAttribute("data-status") || "ALL";
    render();
  });

  el.listContainer.addEventListener("input", (e) => {
    const target = e.target;
    if (!target || target.getAttribute("data-action") !== "qty") return;
    const code = target.getAttribute("data-code");
    if (!code) return;

    const cur = state.drafts[code] || { qty: "", mode: "add", unitIndex: 0 };
    const val = target.value;
    if (val.trim() === "" && cur.unitIndex === 0 && cur.mode === "add") {
      delete state.drafts[code];
    } else {
      state.drafts[code] = { ...cur, qty: val };
    }

    syncCardLiveState(code);
    updateStatusCountersAndFooter();
  });

  el.listContainer.addEventListener("change", (e) => {
    const target = e.target;
    if (!target) return;
    const action = target.getAttribute("data-action");
    const code = target.getAttribute("data-code");
    if (!action || !code) return;

    const cur = state.drafts[code] || { qty: "", mode: "add", unitIndex: 0 };
    if (action === "unit") {
      state.drafts[code] = {
        ...cur,
        unitIndex: parseInt(target.value, 10) || 0,
      };
      syncCardLiveState(code);
      updateStatusCountersAndFooter();
    } else if (action === "mode") {
      state.drafts[code] = {
        ...cur,
        mode: target.value === "overwrite" ? "overwrite" : "add",
      };
      updateStatusCountersAndFooter();
    }
  });

  el.previewDraftsBtn?.addEventListener("click", openDraftsPreviewModal);

  el.clearDraftsBtn.addEventListener("click", () => {
    state.drafts = {};
    render();
  });

  el.submitBtn.addEventListener("click", handleSubmit);
  el.modalOkBtn.addEventListener("click", hideModal);
  el.modalBackdrop.addEventListener("click", (e) => {
    if (e.target === el.modalBackdrop) hideModal();
  });
}

try {
  const savedStaff = localStorage.getItem(STAFF_STORAGE_KEY);
  if (savedStaff) {
    state.staffName = savedStaff;
    el.staffNameInput.value = savedStaff;
  }
} catch (_e) {}

bindEvents();
render();
loadInventory("", false);
