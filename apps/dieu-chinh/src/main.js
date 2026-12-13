import "./style.css";

const STORAGE_USER_KEY = "gas_dieu_chinh_nguoi_lap";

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

document.getElementById("app").innerHTML = `
  <div class="wrap">
    <div class="card">
      <div class="header">
        <h2 class="title">Phiếu Điều Chỉnh Kho</h2>
        <span class="badge">DIEU_CHINH</span>
      </div>

      <form id="adjForm" autocomplete="off">
        <div class="grid">
          <div class="field-full row-2-mobile">
            <div class="field">
              <label for="kyThang">Kỳ tháng <span class="req">*</span></label>
              <input id="kyThang" type="text" placeholder="2026-12" required />
            </div>
            <div class="field">
              <label for="ngay">Ngày <span class="req">*</span></label>
              <input id="ngay" type="date" required />
            </div>
          </div>

          <div class="field">
            <label for="boPhan">1. Kho / Bộ phận</label>
            <select id="boPhan"></select>
          </div>

          <div class="field">
            <div class="label-row">
              <label for="itemInput">2. Mặt hàng (tên, nhóm, mã) <span class="req">*</span></label>
              <button type="button" id="toggleItemDeptFilter" class="filter-toggle">Lọc BP: BẬT</button>
            </div>
            <div class="picker-box">
              <input id="itemInput" class="picker-input" type="text" placeholder="Đang tải danh mục..." required />
              <button type="button" id="clearItemBtn" class="picker-clear" title="Xóa chọn">×</button>
              <div id="itemDropdown" class="dropdown"></div>
            </div>
            <div id="itemMeta" class="meta">Đang tải danh mục hàng hóa...</div>
          </div>

          <div class="field">
            <label id="qtyLabel" for="slDieuChinh">3. Số lượng điều chỉnh (+) (ĐVT chuẩn: -) <span class="req">*</span></label>
            <input id="slDieuChinh" type="number" inputmode="decimal" step="any" min="0.0001" placeholder="Nhập số lượng..." required />
          </div>

          <div class="field">
            <label for="gtDieuChinh">4. Giá trị điều chỉnh (tùy chọn)</label>
            <input id="gtDieuChinh" type="number" inputmode="decimal" step="any" min="0" placeholder="Để trống nếu tự tính" />
          </div>

          <div class="field">
            <div class="label-row">
              <label for="cpNguonInput">5. Mã CP Nguồn (- SL) <span class="req">*</span></label>
              <button type="button" id="toggleSrcDeptFilter" class="filter-toggle">Lọc BP: BẬT</button>
            </div>
            <div class="picker-box">
              <input id="cpNguonInput" class="picker-input" type="text" placeholder="Tìm mã hoặc tên CP nguồn..." required />
              <button type="button" id="clearSrcBtn" class="picker-clear" title="Xóa chọn">×</button>
              <div id="cpNguonDropdown" class="dropdown"></div>
            </div>
          </div>

          <div class="field">
            <div class="label-row">
              <label for="cpDichInput">6. Mã CP Đích (+ SL, tùy chọn)</label>
              <span id="dstHintBadge" class="filter-toggle off">Trừ CP nguồn</span>
            </div>
            <div class="picker-box">
              <input id="cpDichInput" class="picker-input" type="text" placeholder="Tìm CP đích hoặc để trống..." />
              <button type="button" id="clearDstBtn" class="picker-clear" title="Xóa chọn">×</button>
              <div id="cpDichDropdown" class="dropdown"></div>
            </div>
          </div>

          <div class="field field-full">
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
              <span class="chip" data-val="BÁN HÀNG NỘI BỘ">BÁN HÀNG NỘI BỘ</span>
              <span class="chip" data-val="ĐIỀU CHUYỂN NỘI BỘ">ĐIỀU CHUYỂN</span>
              <span class="chip" data-val="HỦY HÀNG">HỦY HÀNG</span>
            </div>
          </div>

          <div class="field field-full">
            <label for="nguoiLap">8. Người lập</label>
            <input id="nguoiLap" type="text" placeholder="Tên người nhập" />
          </div>
        </div>

        <div class="actions">
          <button id="btnSave" class="btn-submit" type="submit">Lưu vào DIEU_CHINH</button>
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
};

const savedUser = localStorage.getItem(STORAGE_USER_KEY);
if (savedUser) {
  document.getElementById("nguoiLap").value = savedUser;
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

document.addEventListener("click", (e) => {
  if (!e.target.closest(".picker-box")) {
    closeAllDropdowns();
  }
});

function updateQtyUnitLabel(uom) {
  const unitText = uom ? uom : "-";
  document.getElementById("qtyLabel").innerHTML =
    `3. Số lượng điều chỉnh (+) (ĐVT chuẩn: <strong>${unitText}</strong>) <span class="req">*</span>`;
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
        <div class="dd-item ${state.selectedItem && state.selectedItem.code === it.code ? "selected" : ""}" data-code="${it.code}">
          <div class="dd-main">
            <span>${it.name || it.code}</span>
            <span class="dd-code">${it.code}</span>
          </div>
          <div class="dd-sub">ĐVT: ${it.uom || "-"} ${it.dept ? `• BP: ${it.dept}` : ""} ${it.itemGroup ? `• Nhóm: ${it.itemGroup}` : ""}</div>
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
        <div class="dd-item ${selectedCode === c.code ? "selected" : ""}" data-code="${c.code}">
          <div class="dd-main">
            <span>${c.name || c.code}</span>
            <span class="dd-code">${c.code}</span>
          </div>
          ${c.dept ? `<div class="dd-sub">Bộ phận: ${c.dept}</div>` : ""}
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
    bpSel.innerHTML += `<option value="${d.code}">${d.name ? `${d.name} (${d.code})` : d.code}</option>`;
  });

  const itemInput = document.getElementById("itemInput");
  itemInput.placeholder = "Gõ tên hàng hoặc mã (VD: bap cai, NL-RCQ-093)...";
  selectItem(null);
}

const itemInputEl = document.getElementById("itemInput");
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
document.getElementById("itemDropdown").addEventListener("click", (e) => {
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
      return;
    }
    const found = state.costCenters.find((c) => c.code === code);
    selectCostCenter(role, found || { code, name: "" });
  });

  clearBtn.addEventListener("click", () => {
    selectCostCenter(role, null);
    input.focus();
    renderCostDropdown(role, "");
  });
});

document
  .getElementById("toggleItemDeptFilter")
  .addEventListener("click", (e) => {
    state.filterItemByDept = !state.filterItemByDept;
    e.target.textContent = `Lọc BP: ${state.filterItemByDept ? "BẬT" : "TẮT"}`;
    e.target.classList.toggle("off", !state.filterItemByDept);
    if (document.getElementById("itemDropdown").classList.contains("open")) {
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

document.getElementById("reasonChips").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  document.getElementById("lyDo").value = chip.dataset.val || "";
});

function resolveCodeFromInput(selectedCode, rawText) {
  if (selectedCode) return selectedCode;
  const s = String(rawText || "").trim();
  if (!s) return "";
  const m = s.match(/\(([^)]+)\)\s*$/) || s.match(/^([A-Za-z0-9_-]+)/);
  return m ? m[1].trim().toUpperCase() : s.toUpperCase();
}

document.getElementById("adjForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const maHang = resolveCodeFromInput(
    state.selectedItem ? state.selectedItem.code : "",
    document.getElementById("itemInput").value,
  );
  const cpNguon = resolveCodeFromInput(
    state.selectedSrcCode,
    document.getElementById("cpNguonInput").value,
  );
  const cpDich = resolveCodeFromInput(
    state.selectedDstCode,
    document.getElementById("cpDichInput").value,
  );

  const nguoiLapVal = document.getElementById("nguoiLap").value.trim();
  if (nguoiLapVal) {
    localStorage.setItem(STORAGE_USER_KEY, nguoiLapVal);
  }

  const payload = {
    kyThang: document.getElementById("kyThang").value,
    ngay: document.getElementById("ngay").value,
    maHang,
    boPhan: document.getElementById("boPhan").value,
    maChiPhiNguon: cpNguon,
    maChiPhiDich: cpDich,
    slDieuChinh: document.getElementById("slDieuChinh").value,
    gtDieuChinh: document.getElementById("gtDieuChinh").value,
    lyDo: document.getElementById("lyDo").value,
    nguoiLap: nguoiLapVal,
  };

  const btn = document.getElementById("btnSave");
  btn.disabled = true;
  clearStatus();
  setStatus("info", "Đang lưu dữ liệu vào DIEU_CHINH...");

  if (window.google && google.script && google.script.run) {
    google.script.run
      .withSuccessHandler((res) => {
        btn.disabled = false;
        setStatus("ok", res.message);
        document.getElementById("slDieuChinh").value = "";
        document.getElementById("gtDieuChinh").value = "";
        selectItem(null);
        itemInputEl.focus();
      })
      .withFailureHandler((err) => {
        btn.disabled = false;
        setStatus("err", err && err.message ? err.message : String(err));
      })
      .submitAdjustment(payload);
  } else {
    btn.disabled = false;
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
