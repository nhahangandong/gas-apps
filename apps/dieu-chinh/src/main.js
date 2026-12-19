import "./style.css";

const STORAGE_USER_KEY = "gas_dieu_chinh_nguoi_lap";
const STORAGE_DRAFT_KEY = "gas_dieu_chinh_draft_lines_v1";

function foldText(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function compactGroup(str) {
  return foldText(str)
    .replace(/\btp\b/g, "thuc pham")
    .replace(/\bcac loai\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function formatNum(n) {
  const num = Number(n);
  if (!isFinite(num)) return "";
  return num.toLocaleString("vi-VN", { maximumFractionDigits: 4 });
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isInternalSaleReason(reasonText) {
  const f = foldText(reasonText);
  return f.includes("ban hang noi bo") || f === "ban hang";
}

document.getElementById("app").innerHTML = `
  <div class="wrap">
    <div class="card">
      <div class="header">
        <h2 class="title">Phiếu Điều Chỉnh Kho</h2>
        <span class="badge">DIEU_CHINH</span>
      </div>

      <form id="adjForm" autocomplete="off">
        <div class="grid">
          <div class="row-2-mobile">
            <div class="field f-period">
              <label for="kyThang">Kỳ tháng <span class="req">*</span></label>
              <input id="kyThang" type="text" placeholder="2026-12" required />
            </div>
            <div class="field f-date">
              <label for="ngay">Ngày <span class="req">*</span></label>
              <input id="ngay" type="date" required />
            </div>
          </div>

          <div class="field f-dept">
            <label for="boPhan">1. Kho / Bộ phận</label>
            <select id="boPhan"></select>
          </div>

          <div class="field f-user">
            <label for="nguoiLap">8. Người lập</label>
            <input id="nguoiLap" type="text" placeholder="Tên người nhập" />
          </div>

          <div class="field f-item">
            <div class="label-row">
              <label for="itemInput">2. Mặt hàng (tên, nhóm, mã) <span class="req">*</span></label>
              <button type="button" id="toggleItemDeptFilter" class="filter-toggle">Lọc BP: BẬT</button>
            </div>
            <div class="picker-box">
              <input id="itemInput" class="picker-input" type="text" placeholder="Đang tải danh mục..." />
              <button type="button" id="clearItemBtn" class="picker-clear" title="Xóa chọn">×</button>
              <div id="itemDropdown" class="dropdown"></div>
            </div>
            <div id="itemMeta" class="meta">Đang tải danh mục hàng hóa...</div>
          </div>

          <div class="field f-qty">
            <label id="qtyLabel" for="slDieuChinh">3. SL (+) (ĐVT: -) <span class="req">*</span></label>
            <input id="slDieuChinh" type="number" inputmode="decimal" step="any" min="0.0001" placeholder="Nhập SL (Enter sang CP đích)..." />
          </div>

          <div class="field f-val">
            <label for="gtDieuChinh">4. Giá trị (tùy chọn)</label>
            <input id="gtDieuChinh" type="number" inputmode="decimal" step="any" min="0" placeholder="Để trống nếu tự tính" />
          </div>

          <div class="field f-src">
            <div class="label-row">
              <label for="cpNguonInput">5. Mã CP Nguồn (- SL) <span class="req">*</span></label>
              <button type="button" id="toggleSrcDeptFilter" class="filter-toggle">Lọc BP: BẬT</button>
            </div>
            <div class="picker-box">
              <input id="cpNguonInput" class="picker-input" type="text" placeholder="Tìm mã hoặc tên CP nguồn..." />
              <button type="button" id="clearSrcBtn" class="picker-clear" title="Xóa chọn">×</button>
              <div id="cpNguonDropdown" class="dropdown"></div>
            </div>
            <div class="kbd-hint"><kbd>Alt+N</kbd> chọn MH • <kbd>Alt+Enter</kbd> thêm dòng • <kbd>Ctrl+Enter</kbd> gửi</div>
          </div>

          <div class="field f-dst">
            <div class="label-row">
              <label for="cpDichInput">6. Mã CP Đích (+ SL, tùy chọn)</label>
              <span id="dstHintBadge" class="filter-toggle off">Trừ CP nguồn</span>
            </div>
            <div class="picker-box">
              <input id="cpDichInput" class="picker-input" type="text" placeholder="Tìm CP đích hoặc để trống..." />
              <button type="button" id="clearDstBtn" class="picker-clear" title="Xóa chọn">×</button>
              <div id="cpDichDropdown" class="dropdown"></div>
            </div>
            <div class="kbd-hint"><kbd>↑</kbd> <kbd>↓</kbd> di chuyển • <kbd>Enter</kbd> chọn • <kbd>Esc</kbd> đóng</div>
          </div>

          <div class="field f-reason">
            <label for="lyDo">7. Lý do</label>
            <input id="lyDo" list="reasonList" placeholder="VD: BÁN HÀNG NỘI BỘ" />
            <datalist id="reasonList">
              <option value="BÁN HÀNG NỘI BỘ"></option>
              <option value="ĐIỀU CHUYỂN NỘI BỘ"></option>
              <option value="HỦY HÀNG"></option>
              <option value="ĂN CA"></option>
            </datalist>
            <div class="chips" id="reasonChips">
              <span class="chip" data-val="ĂN CA">ĂN CA</span>
              <span class="chip" data-val="BÁN HÀNG NỘI BỘ">BÁN HÀNG</span>
              <span class="chip" data-val="ĐIỀU CHUYỂN NỘI BỘ">ĐIỀU CHUYỂN</span>
              <span class="chip" data-val="HỦY HÀNG">HỦY HÀNG</span>
            </div>
          </div>

          <div class="field field-full">
            <div class="line-entry-actions">
              <button type="button" id="btnAddLine" class="btn-add-line">+ Thêm dòng vào phiếu (Alt+Enter)</button>
              <button type="button" id="btnResetLine" class="btn-ghost">Xóa ô đang nhập</button>
            </div>
          </div>
        </div>

        <div class="lines-box" id="linesBox">
          <div class="lines-header">
            <span>Danh sách dòng trong phiếu (<span id="lineCountText">0</span> dòng)</span>
            <span class="lines-summary" id="lineTotalQtyText">Tổng SL: 0</span>
            <button type="button" id="btnClearLines" class="btn-clear-lines">Xóa tất cả</button>
          </div>
          <div id="linesEmpty" class="lines-empty">
            Chưa có dòng nào. Điền thông tin mặt hàng rồi bấm <strong>+ Thêm dòng vào phiếu</strong>.
          </div>
          <div id="lineCards" class="line-cards"></div>
          <div id="lineTableWrap" class="line-table-wrap">
            <table class="line-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Mã hàng</th>
                  <th>Tên mặt hàng</th>
                  <th>ĐVT</th>
                  <th class="num">SL</th>
                  <th class="num">Giá trị</th>
                  <th>CP Nguồn</th>
                  <th>CP Đích</th>
                  <th></th>
                </tr>
              </thead>
              <tbody id="lineTableBody"></tbody>
            </table>
          </div>
        </div>

        <div class="actions">
          <button id="btnSave" class="btn-submit" type="submit">Gửi Phiếu (0 dòng) • Ctrl+Enter</button>
        </div>
        <div id="statusMsg" class="status"></div>
      </form>
    </div>
  </div>
`;

const state = {
  items: [],
  departments: [],
  costCenters: [],
  costGroupRules: [],
  exceptionRules: [],
  selectedItem: null,
  selectedSrcCode: "",
  selectedDstCode: "",
  filterItemByDept: true,
  filterSrcByDept: true,
  lines: [],
};

const savedUser = localStorage.getItem(STORAGE_USER_KEY);
if (savedUser) {
  document.getElementById("nguoiLap").value = savedUser;
}

function syncReasonWithDestination() {
  const reasonVal = document.getElementById("lyDo").value;
  const badge = document.getElementById("dstHintBadge");
  const dstInput = document.getElementById("cpDichInput");

  if (isInternalSaleReason(reasonVal)) {
    if (state.selectedDstCode || dstInput.value.trim()) {
      selectCostCenter("dst", null);
    }
    badge.textContent = "Bán nội bộ: không CP đích";
    badge.classList.remove("off");
    dstInput.placeholder = "Bán nội bộ để trống (doanh thu khác riêng)";
  } else {
    badge.textContent = "Trừ CP nguồn";
    badge.classList.add("off");
    dstInput.placeholder = "Tìm CP đích hoặc để trống...";
  }
}

function loadDraftLines() {
  try {
    const raw = localStorage.getItem(STORAGE_DRAFT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_e) {
    return [];
  }
}

function saveDraftLines() {
  try {
    localStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify(state.lines));
  } catch (_e) {}
}

function setStatus(type, text) {
  const el = document.getElementById("statusMsg");
  el.className = `status show ${type}`;
  el.textContent = text;
}

function clearStatus() {
  const el = document.getElementById("statusMsg");
  el.className = "status";
  el.textContent = "";
}

function closeAllDropdowns(exceptId) {
  ["itemDropdown", "cpNguonDropdown", "cpDichDropdown"].forEach((id) => {
    if (id !== exceptId) {
      document.getElementById(id).classList.remove("open");
    }
  });
}

function isAnyDropdownOpen() {
  return ["itemDropdown", "cpNguonDropdown", "cpDichDropdown"].some((id) =>
    document.getElementById(id)?.classList.contains("open"),
  );
}

document.addEventListener("click", (e) => {
  if (!e.target.closest(".picker-box")) {
    closeAllDropdowns();
  }
});

function attachDropdownKeyboard(inputEl, ddEl, onOpenIfClosed) {
  let activeIndex = -1;

  function getRows() {
    return Array.from(ddEl.querySelectorAll(".dd-item"));
  }

  function applyActive(index) {
    const rows = getRows();
    if (rows.length === 0) {
      activeIndex = -1;
      return;
    }

    if (index < 0) index = rows.length - 1;
    if (index >= rows.length) index = 0;
    activeIndex = index;

    rows.forEach((row, i) => {
      const isAct = i === activeIndex;
      row.classList.toggle("is-active", isAct);
      row.setAttribute("aria-selected", isAct ? "true" : "false");
    });

    rows[activeIndex].scrollIntoView({ block: "nearest" });
  }

  inputEl.addEventListener("input", () => {
    activeIndex = -1;
    requestAnimationFrame(() => {
      if (ddEl.classList.contains("open")) {
        const rows = getRows();
        if (rows.length > 0) applyActive(0);
      }
    });
  });

  ddEl.addEventListener("mousemove", (e) => {
    const row = e.target.closest(".dd-item");
    if (!row) return;
    const rows = getRows();
    const idx = rows.indexOf(row);
    if (idx !== -1 && idx !== activeIndex) {
      activeIndex = idx;
      rows.forEach((r, i) => {
        const isAct = i === activeIndex;
        r.classList.toggle("is-active", isAct);
        r.setAttribute("aria-selected", isAct ? "true" : "false");
      });
    }
  });

  inputEl.addEventListener("keydown", (e) => {
    const isOpen = ddEl.classList.contains("open");

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) {
        if (typeof onOpenIfClosed === "function") onOpenIfClosed();
        requestAnimationFrame(() => applyActive(0));
        return;
      }
      applyActive(activeIndex + 1);
    } else if (e.key === "ArrowUp") {
      if (!isOpen) return;
      e.preventDefault();
      applyActive(activeIndex - 1);
    } else if (e.key === "Enter" && !e.altKey && !e.ctrlKey && !e.metaKey) {
      if (!isOpen) return;
      const rows = getRows();
      const target = activeIndex >= 0 ? rows[activeIndex] : rows[0];
      if (target) {
        e.preventDefault();
        activeIndex = -1;
        target.click();
      }
    } else if (e.key === "Escape") {
      if (isOpen) {
        e.preventDefault();
        activeIndex = -1;
        ddEl.classList.remove("open");
      }
    }
  });
}

function updateQtyUnitLabel(uom) {
  const unitText = uom ? uom : "-";
  document.getElementById("qtyLabel").innerHTML =
    `3. SL (+) (ĐVT: <strong>${unitText}</strong>) <span class="req">*</span>`;
}

function suggestSourceCostCode(item, deptCode) {
  if (!item) return "";
  const dept = (deptCode || item.dept || "").toUpperCase();
  const code = item.code.toUpperCase();
  const grpFold = foldText(item.itemGroup);
  const grpComp = compactGroup(item.itemGroup);

  const exHit = state.exceptionRules.find(
    (ex) =>
      ex.code === code &&
      (!ex.dept || ex.dept === "ALL" || !dept || ex.dept === dept),
  );
  if (exHit) return exHit.costCode;

  if (grpFold && dept) {
    const exactPair = state.costGroupRules.find(
      (r) => r.dept === dept && foldText(r.itemGroup) === grpFold,
    );
    if (exactPair) return exactPair.costCode;

    const compPair = state.costGroupRules.find(
      (r) =>
        r.dept === dept &&
        grpComp &&
        (compactGroup(r.itemGroup) === grpComp ||
          compactGroup(r.itemGroup).includes(grpComp) ||
          grpComp.includes(compactGroup(r.itemGroup))),
    );
    if (compPair) return compPair.costCode;
  }

  if (grpFold) {
    const exactGrp = state.costGroupRules.find(
      (r) => foldText(r.itemGroup) === grpFold,
    );
    if (exactGrp) return exactGrp.costCode;
  }

  return "";
}

function renderItemDropdown(queryText = "") {
  const dd = document.getElementById("itemDropdown");
  const deptSel = document.getElementById("boPhan").value;
  const q = foldText(queryText);

  let pool = state.items;
  if (state.filterItemByDept && deptSel) {
    pool = pool.filter((it) => !it.dept || it.dept === deptSel);
  }

  if (q) {
    pool = pool.filter((it) => it.searchKey.includes(q));
  }

  const sliced = pool.slice(0, 60);
  if (sliced.length === 0) {
    dd.innerHTML = `<div class="dd-empty">Không tìm thấy mặt hàng phù hợp${deptSel && state.filterItemByDept ? ` trong BP ${deptSel}` : ""}</div>`;
  } else {
    dd.innerHTML = sliced
      .map(
        (it) => `
        <div class="dd-item ${state.selectedItem && state.selectedItem.code === it.code ? "selected" : ""}" data-code="${escapeHtml(it.code)}">
          <div class="dd-main">
            <span>${escapeHtml(it.name || it.code)}</span>
            <span class="dd-code">${escapeHtml(it.code)}</span>
          </div>
          <div class="dd-sub">ĐVT: ${escapeHtml(it.uom || "-")} ${it.dept ? `• BP: ${escapeHtml(it.dept)}` : ""} ${it.itemGroup ? `• Nhóm: ${escapeHtml(it.itemGroup)}` : ""}</div>
        </div>`,
      )
      .join("");
  }
  dd.classList.add("open");
}

function selectItem(item) {
  state.selectedItem = item;
  const input = document.getElementById("itemInput");
  const clearBtn = document.getElementById("clearItemBtn");
  const metaEl = document.getElementById("itemMeta");

  if (!item) {
    input.value = "";
    clearBtn.classList.remove("show");
    updateQtyUnitLabel("-");
    metaEl.classList.remove("active");
    metaEl.textContent = `${state.items.length} mặt hàng — gõ tên hoặc mã để tìm`;
    return;
  }

  input.value = `${item.name || item.code} (${item.code})`;
  clearBtn.classList.add("show");
  updateQtyUnitLabel(item.uom);
  closeAllDropdowns();

  const bpSel = document.getElementById("boPhan");
  if (!bpSel.value && item.dept) {
    bpSel.value = item.dept;
  }

  const activeDept = bpSel.value || item.dept || "";
  const autoCp = suggestSourceCostCode(item, activeDept);
  if (autoCp) {
    const cpObj = state.costCenters.find((c) => c.code === autoCp);
    selectCostCenter("src", cpObj || { code: autoCp, name: "" });
  }

  metaEl.classList.add("active");
  metaEl.textContent = `${item.code} | ĐVT chuẩn: ${item.uom || "-"} | ${item.itemGroup || "-"} | CP: ${autoCp || "-"}`;
  metaEl.title = metaEl.textContent;
}

function renderCostDropdown(role, queryText = "") {
  const isSrc = role === "src";
  const dd = document.getElementById(
    isSrc ? "cpNguonDropdown" : "cpDichDropdown",
  );
  const selectedCode = isSrc ? state.selectedSrcCode : state.selectedDstCode;
  const deptSel = document.getElementById("boPhan").value;
  const q = foldText(queryText);

  let pool = state.costCenters;

  if (isSrc) {
    if (state.filterSrcByDept && deptSel) {
      const deptMatched = pool.filter((c) => !c.dept || c.dept === deptSel);
      if (deptMatched.length > 0) pool = deptMatched;
    }
  } else if (state.selectedSrcCode) {
    pool = pool.filter((c) => c.code !== state.selectedSrcCode);
  }

  if (q) {
    pool = pool.filter((c) => c.searchKey.includes(q));
  }

  let html = "";
  if (!isSrc) {
    html += `
      <div class="dd-item ${!selectedCode ? "selected" : ""}" data-code="">
        <div class="dd-main"><span>(Trống — chỉ giảm ở nguồn)</span><span class="dd-code">NULL</span></div>
        <div class="dd-sub">Dùng cho Bán nội bộ, Hủy hàng...</div>
      </div>`;
  }

  if (pool.length === 0) {
    html += `<div class="dd-empty">Không có mã chi phí phù hợp</div>`;
  } else {
    html += pool
      .map(
        (c) => `
        <div class="dd-item ${selectedCode === c.code ? "selected" : ""}" data-code="${escapeHtml(c.code)}">
          <div class="dd-main">
            <span>${escapeHtml(c.name || c.code)}</span>
            <span class="dd-code">${escapeHtml(c.code)}</span>
          </div>
          ${c.dept ? `<div class="dd-sub">Bộ phận: ${escapeHtml(c.dept)}</div>` : ""}
        </div>`,
      )
      .join("");
  }

  dd.innerHTML = html;
  dd.classList.add("open");
}

function selectCostCenter(role, cpObj) {
  const isSrc = role === "src";
  const input = document.getElementById(isSrc ? "cpNguonInput" : "cpDichInput");
  const clearBtn = document.getElementById(
    isSrc ? "clearSrcBtn" : "clearDstBtn",
  );

  if (!cpObj || !cpObj.code) {
    if (isSrc) state.selectedSrcCode = "";
    else state.selectedDstCode = "";
    input.value = "";
    clearBtn.classList.remove("show");
    closeAllDropdowns();
    return;
  }

  if (!isSrc && isInternalSaleReason(document.getElementById("lyDo").value)) {
    state.selectedDstCode = "";
    input.value = "";
    clearBtn.classList.remove("show");
    closeAllDropdowns();
    return;
  }

  if (isSrc) {
    state.selectedSrcCode = cpObj.code;
    if (state.selectedDstCode === cpObj.code) {
      selectCostCenter("dst", null);
    }
  } else {
    state.selectedDstCode = cpObj.code;
  }

  input.value = cpObj.name ? `${cpObj.name} (${cpObj.code})` : cpObj.code;
  clearBtn.classList.add("show");
  closeAllDropdowns();
}

function resolveCodeFromInput(selectedCode, rawText) {
  if (selectedCode) return selectedCode;
  const s = String(rawText || "").trim();
  if (!s) return "";
  const m = s.match(/\(([^)]+)\)\s*$/) || s.match(/^([A-Za-z0-9_-]+)/);
  return m ? m[1].trim().toUpperCase() : s.toUpperCase();
}

function resetLineInputs(keepCost = false) {
  document.getElementById("slDieuChinh").value = "";
  document.getElementById("gtDieuChinh").value = "";
  if (!keepCost) {
    selectCostCenter("src", null);
    selectCostCenter("dst", null);
  }
  selectItem(null);
}

function renderLinesList() {
  const emptyEl = document.getElementById("linesEmpty");
  const tbodyEl = document.getElementById("lineTableBody");
  const cardsEl = document.getElementById("lineCards");
  const countText = document.getElementById("lineCountText");
  const totalQtyText = document.getElementById("lineTotalQtyText");
  const btnSave = document.getElementById("btnSave");

  const count = state.lines.length;
  const totalQty = state.lines.reduce(
    (acc, r) => acc + (Number(r.slDieuChinh) || 0),
    0,
  );

  countText.textContent = String(count);
  totalQtyText.textContent = `Tổng SL: ${formatNum(totalQty)}`;
  btnSave.textContent =
    count > 0
      ? `Gửi Phiếu (${count} dòng) • Ctrl+Enter`
      : "Gửi Phiếu (0 dòng) • Ctrl+Enter";
  btnSave.disabled = count === 0;

  if (count === 0) {
    emptyEl.style.display = "block";
    tbodyEl.innerHTML = "";
    cardsEl.innerHTML = "";
    return;
  }

  emptyEl.style.display = "none";

  tbodyEl.innerHTML = state.lines
    .map(
      (r, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><code>${escapeHtml(r.maHang)}</code></td>
        <td>${escapeHtml(r.tenHang || r.maHang)}</td>
        <td>${escapeHtml(r.uom || "-")}</td>
        <td class="num">${formatNum(r.slDieuChinh)}</td>
        <td class="num">${r.gtDieuChinh !== "" ? formatNum(r.gtDieuChinh) : "-"}</td>
        <td>${escapeHtml(r.maChiPhiNguon)}</td>
        <td>${escapeHtml(r.maChiPhiDich || "-")}</td>
        <td><button type="button" class="btn-del-line" data-idx="${idx}" title="Xóa dòng">×</button></td>
      </tr>`,
    )
    .join("");

  cardsEl.innerHTML = state.lines
    .map(
      (r, idx) => `
      <div class="line-card">
        <div class="line-card-main">
          <div class="line-card-title">#${idx + 1} • ${escapeHtml(r.tenHang || r.maHang)} (${escapeHtml(r.maHang)})</div>
          <div class="line-card-sub">SL: <strong>${formatNum(r.slDieuChinh)}</strong> ${escapeHtml(r.uom || "")} • Nguồn: ${escapeHtml(r.maChiPhiNguon)}${r.maChiPhiDich ? ` → Đích: ${escapeHtml(r.maChiPhiDich)}` : ""}${r.gtDieuChinh !== "" ? ` • GT: ${formatNum(r.gtDieuChinh)}` : ""}</div>
        </div>
        <button type="button" class="btn-del-line" data-idx="${idx}" title="Xóa dòng">×</button>
      </div>`,
    )
    .join("");
}

function addCurrentLineToBatch() {
  clearStatus();
  const maHang = resolveCodeFromInput(
    state.selectedItem ? state.selectedItem.code : "",
    document.getElementById("itemInput").value,
  );
  const slRaw = Number(document.getElementById("slDieuChinh").value);
  const gtRawStr = document.getElementById("gtDieuChinh").value.trim();
  const cpNguon = resolveCodeFromInput(
    state.selectedSrcCode,
    document.getElementById("cpNguonInput").value,
  );
  const cpDich = isInternalSaleReason(document.getElementById("lyDo").value)
    ? ""
    : resolveCodeFromInput(
        state.selectedDstCode,
        document.getElementById("cpDichInput").value,
      );

  if (!maHang) {
    setStatus("err", "Vui lòng chọn hoặc nhập Mặt hàng trước khi thêm dòng.");
    itemInputEl.focus();
    return;
  }
  if (!isFinite(slRaw) || slRaw <= 0) {
    setStatus("err", "Vui lòng nhập Số lượng điều chỉnh > 0.");
    document.getElementById("slDieuChinh").focus();
    return;
  }
  if (!cpNguon) {
    setStatus("err", "Vui lòng chọn Mã CP Nguồn (- SL).");
    document.getElementById("cpNguonInput").focus();
    return;
  }

  const matchedItem =
    state.selectedItem ||
    state.items.find((it) => it.code.toUpperCase() === maHang) ||
    null;

  const gtVal =
    gtRawStr !== "" && isFinite(Number(gtRawStr))
      ? Math.abs(Number(gtRawStr))
      : "";

  const newLine = {
    maHang,
    tenHang: matchedItem ? matchedItem.name || maHang : maHang,
    uom: matchedItem ? matchedItem.uom || "" : "",
    slDieuChinh: Math.abs(slRaw),
    gtDieuChinh: gtVal,
    maChiPhiNguon: cpNguon,
    maChiPhiDich: cpDich,
  };

  const dupIdx = state.lines.findIndex(
    (x) =>
      x.maHang === newLine.maHang &&
      x.maChiPhiNguon === newLine.maChiPhiNguon &&
      x.maChiPhiDich === newLine.maChiPhiDich,
  );

  if (dupIdx >= 0) {
    state.lines[dupIdx].slDieuChinh =
      Number(state.lines[dupIdx].slDieuChinh) + newLine.slDieuChinh;
    if (newLine.gtDieuChinh !== "") {
      state.lines[dupIdx].gtDieuChinh =
        (Number(state.lines[dupIdx].gtDieuChinh) || 0) + newLine.gtDieuChinh;
    }
  } else {
    state.lines.push(newLine);
  }

  saveDraftLines();
  renderLinesList();
  resetLineInputs(false);
  itemInputEl.focus();
}

function initForm(data) {
  document.getElementById("kyThang").value = data.defaultPeriod || "";
  document.getElementById("ngay").value = data.defaultDate || "";

  state.items = (data.items || []).map((it) => ({
    ...it,
    searchKey: foldText(`${it.code} ${it.name} ${it.itemGroup} ${it.dept}`),
  }));
  state.departments = data.departments || [];
  state.costCenters = (data.costCenters || []).map((c) => ({
    ...c,
    searchKey: foldText(`${c.code} ${c.name} ${c.dept}`),
  }));
  state.costGroupRules = data.costGroupRules || [];
  state.exceptionRules = data.exceptionRules || [];

  const bpSel = document.getElementById("boPhan");
  bpSel.innerHTML = `<option value="">-- Tất cả bộ phận --</option>`;
  state.departments.forEach((d) => {
    bpSel.innerHTML += `<option value="${escapeHtml(d.code)}">${escapeHtml(d.name ? `${d.name} (${d.code})` : d.code)}</option>`;
  });

  const itemInput = document.getElementById("itemInput");
  itemInput.placeholder = "Gõ tên hàng hoặc mã (VD: bap cai, NL-RCQ-093)...";
  selectItem(null);
  syncReasonWithDestination();

  state.lines = loadDraftLines();
  renderLinesList();
}

const itemInputEl = document.getElementById("itemInput");
const itemDropdownEl = document.getElementById("itemDropdown");

itemInputEl.addEventListener("focus", () => {
  closeAllDropdowns("itemDropdown");
  renderItemDropdown(state.selectedItem ? "" : itemInputEl.value);
});
itemInputEl.addEventListener("input", () => {
  state.selectedItem = null;
  updateQtyUnitLabel("-");
  document
    .getElementById("clearItemBtn")
    .classList.toggle("show", itemInputEl.value.length > 0);
  renderItemDropdown(itemInputEl.value);
});
itemDropdownEl.addEventListener("click", (e) => {
  const row = e.target.closest(".dd-item");
  if (!row) return;
  const found = state.items.find((it) => it.code === row.dataset.code);
  if (found) {
    selectItem(found);
    document.getElementById("slDieuChinh").focus();
  }
});
document.getElementById("clearItemBtn").addEventListener("click", () => {
  selectItem(null);
  itemInputEl.focus();
  renderItemDropdown("");
});
attachDropdownKeyboard(itemInputEl, itemDropdownEl, () => {
  closeAllDropdowns("itemDropdown");
  renderItemDropdown(state.selectedItem ? "" : itemInputEl.value);
});

["src", "dst"].forEach((role) => {
  const isSrc = role === "src";
  const input = document.getElementById(isSrc ? "cpNguonInput" : "cpDichInput");
  const dd = document.getElementById(
    isSrc ? "cpNguonDropdown" : "cpDichDropdown",
  );
  const clearBtn = document.getElementById(
    isSrc ? "clearSrcBtn" : "clearDstBtn",
  );

  input.addEventListener("focus", () => {
    if (!isSrc && isInternalSaleReason(document.getElementById("lyDo").value)) {
      return;
    }
    closeAllDropdowns(dd.id);
    const hasSelected = isSrc
      ? Boolean(state.selectedSrcCode)
      : Boolean(state.selectedDstCode);
    renderCostDropdown(role, hasSelected ? "" : input.value);
  });

  input.addEventListener("input", () => {
    if (isSrc) state.selectedSrcCode = "";
    else state.selectedDstCode = "";
    clearBtn.classList.toggle("show", input.value.length > 0);
    renderCostDropdown(role, input.value);
  });

  dd.addEventListener("click", (e) => {
    const row = e.target.closest(".dd-item");
    if (!row) return;
    const code = row.dataset.code || "";
    if (!code) {
      selectCostCenter(role, null);
    } else {
      const found = state.costCenters.find((c) => c.code === code);
      selectCostCenter(role, found || { code, name: "" });
    }
    if (isSrc) {
      if (isInternalSaleReason(document.getElementById("lyDo").value)) {
        document.getElementById("btnAddLine").focus();
      } else {
        document.getElementById("cpDichInput").focus();
      }
    } else {
      document.getElementById("lyDo").focus();
    }
  });

  clearBtn.addEventListener("click", () => {
    selectCostCenter(role, null);
    input.focus();
    renderCostDropdown(role, "");
  });

  attachDropdownKeyboard(input, dd, () => {
    closeAllDropdowns(dd.id);
    const hasSelected = isSrc
      ? Boolean(state.selectedSrcCode)
      : Boolean(state.selectedDstCode);
    renderCostDropdown(role, hasSelected ? "" : input.value);
  });
});

// document.getElementById("slDieuChinh").addEventListener("keydown", (e) => {
//   if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
//     e.preventDefault();
//     document.getElementById("adjForm").requestSubmit();
//   } else if (e.altKey && e.key === "Enter") {
//     e.preventDefault();
//     addCurrentLineToBatch();
//   } else if (e.key === "Enter") {
//     e.preventDefault();
//     document.getElementById("cpNguonInput").focus();
//   }
// });

document.getElementById("slDieuChinh").addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    document.getElementById("adjForm").requestSubmit();
  } else if (e.altKey && e.key === "Enter") {
    e.preventDefault();
    addCurrentLineToBatch();
  } else if (e.key === "Enter") {
    e.preventDefault();
    if (isInternalSaleReason(document.getElementById("lyDo").value)) {
      document.getElementById("btnAddLine").focus();
    } else {
      document.getElementById("cpDichInput").focus();
    }
  }
});

document.addEventListener("keydown", (e) => {
  const key = String(e.key || "").toLowerCase();

  if (e.altKey && !e.ctrlKey && !e.metaKey && key === "n") {
    e.preventDefault();
    closeAllDropdowns("itemDropdown");
    itemInputEl.focus();
    itemInputEl.select?.();
    renderItemDropdown(state.selectedItem ? "" : itemInputEl.value);
    return;
  }

  if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === "Enter") {
    if (isAnyDropdownOpen()) return;
    e.preventDefault();
    addCurrentLineToBatch();
    return;
  }

  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === "Enter") {
    if (isAnyDropdownOpen()) return;
    const btnSave = document.getElementById("btnSave");
    if (btnSave && !btnSave.disabled) {
      e.preventDefault();
      document.getElementById("adjForm").requestSubmit();
    }
  }
});

document.getElementById("btnAddLine").addEventListener("click", () => {
  addCurrentLineToBatch();
});

document.getElementById("btnResetLine").addEventListener("click", () => {
  resetLineInputs(false);
  itemInputEl.focus();
});

document.getElementById("linesBox").addEventListener("click", (e) => {
  const delBtn = e.target.closest(".btn-del-line");
  if (delBtn) {
    const idx = Number(delBtn.dataset.idx);
    if (!isNaN(idx) && idx >= 0 && idx < state.lines.length) {
      state.lines.splice(idx, 1);
      saveDraftLines();
      renderLinesList();
    }
  }
});

document.getElementById("btnClearLines").addEventListener("click", () => {
  if (state.lines.length === 0) return;
  state.lines = [];
  saveDraftLines();
  renderLinesList();
  clearStatus();
});

document
  .getElementById("toggleItemDeptFilter")
  .addEventListener("click", (e) => {
    state.filterItemByDept = !state.filterItemByDept;
    e.target.textContent = `Lọc BP: ${state.filterItemByDept ? "BẬT" : "TẮT"}`;
    e.target.classList.toggle("off", !state.filterItemByDept);
    if (itemDropdownEl.classList.contains("open")) {
      renderItemDropdown(state.selectedItem ? "" : itemInputEl.value);
    }
  });

document
  .getElementById("toggleSrcDeptFilter")
  .addEventListener("click", (e) => {
    state.filterSrcByDept = !state.filterSrcByDept;
    e.target.textContent = `Lọc BP: ${state.filterSrcByDept ? "BẬT" : "TẮT"}`;
    e.target.classList.toggle("off", !state.filterSrcByDept);
    if (document.getElementById("cpNguonDropdown").classList.contains("open")) {
      renderCostDropdown("src", "");
    }
  });

document.getElementById("boPhan").addEventListener("change", (e) => {
  const deptVal = e.target.value;
  if (state.selectedItem) {
    const autoCp = suggestSourceCostCode(state.selectedItem, deptVal);
    if (autoCp) {
      const cpObj = state.costCenters.find((c) => c.code === autoCp);
      selectCostCenter("src", cpObj || { code: autoCp, name: "" });
    }
  }
});

document.getElementById("lyDo").addEventListener("input", () => {
  syncReasonWithDestination();
});

document.getElementById("reasonChips").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  document.getElementById("lyDo").value = chip.dataset.val || "";
  syncReasonWithDestination();
});

document.getElementById("adjForm").addEventListener("submit", (e) => {
  e.preventDefault();
  clearStatus();

  const kyThang = document.getElementById("kyThang").value.trim();
  const ngay = document.getElementById("ngay").value.trim();
  if (!kyThang || !ngay) {
    setStatus("err", "Vui lòng nhập đầy đủ Kỳ tháng và Ngày.");
    return;
  }

  const pendingMaHang = resolveCodeFromInput(
    state.selectedItem ? state.selectedItem.code : "",
    document.getElementById("itemInput").value,
  );
  const pendingSl = Number(document.getElementById("slDieuChinh").value);
  if (pendingMaHang && isFinite(pendingSl) && pendingSl > 0) {
    addCurrentLineToBatch();
  }

  if (state.lines.length === 0) {
    setStatus("err", "Phiếu chưa có dòng mặt hàng nào để gửi.");
    itemInputEl.focus();
    return;
  }

  const nguoiLapVal = document.getElementById("nguoiLap").value.trim();
  if (nguoiLapVal) {
    localStorage.setItem(STORAGE_USER_KEY, nguoiLapVal);
  }

  const batchPayload = {
    header: {
      kyThang,
      ngay,
      boPhan: document.getElementById("boPhan").value,
      lyDo: document.getElementById("lyDo").value,
      nguoiLap: nguoiLapVal,
    },
    lines: state.lines,
  };

  const btn = document.getElementById("btnSave");
  btn.disabled = true;
  setStatus("info", `Đang lưu ${state.lines.length} dòng vào DIEU_CHINH...`);

  if (window.google && google.script && google.script.run) {
    google.script.run
      .withSuccessHandler((res) => {
        btn.disabled = false;
        setStatus("ok", res.message);
        state.lines = [];
        saveDraftLines();
        renderLinesList();
        resetLineInputs(false);
        itemInputEl.focus();
      })
      .withFailureHandler((err) => {
        btn.disabled = false;
        renderLinesList();
        setStatus("err", err && err.message ? err.message : String(err));
      })
      .submitAdjustmentBatch(batchPayload);
  } else {
    btn.disabled = false;
    renderLinesList();
    setStatus("err", "Chạy ở chế độ dev local (chưa có google.script.run).");
  }
});

if (window.google && google.script && google.script.run) {
  google.script.run
    .withSuccessHandler(initForm)
    .withFailureHandler((err) => {
      setStatus("err", err && err.message ? err.message : String(err));
    })
    .getFormMasterData();
}
