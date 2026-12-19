const EXPENSE_SYNTHESIS_SHEETS = {
  STG_EXPENSE: "STG_CHI_PHI_MUA",
  REPORT_EXPENSE: "BC_MUA_CHI_PHI",
};

function isExpenseTransaction_(rawLoai) {
  const f = String(rawLoai || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .trim()
    .toLowerCase();
  return f.includes("chi phi") || f === "expense" || f.includes("dich vu");
}

function runExpensePurchaseSynthesis() {
  const lock = LockService.getDocumentLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const cfg = readConfigMap(ss);
    const { map: catalogByCode } = readCatalogList(ss);
    const dimData = readDimTablesFromSheet(
      ss,
      cfg.DIM_SOURCE_SHEET || SYNTHESIS_SHEETS.DIM_TABLE,
    );
    const resolveDeptCode = buildDeptCodeResolver_(dimData);
    const costResolver = buildCostCenterResolver_(
      dimData,
      catalogByCode,
      resolveDeptCode,
    );

    const buyFileId = cfg.MUA_HANG_FILE_ID;
    const buySheetName = cfg.MUA_HANG_SHEET || "Transaction";
    const rawPeriod = cfg.KY_THANG || cfg.KY_NAY;
    const period =
      normalizePeriodYM(rawPeriod) ||
      Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM");

    if (!buyFileId) {
      throw new Error("Vui lòng điền MUA_HANG_FILE_ID trong tab CONFIG.");
    }

    const buySh =
      SpreadsheetApp.openById(buyFileId).getSheetByName(buySheetName);
    if (!buySh) {
      throw new Error(`Không tìm thấy tab ${buySheetName} ở file Mua Hàng.`);
    }

    const buyMap = getHeaderIndexMap(buySh);
    const buyRaw =
      buySh.getLastRow() > 1
        ? buySh
            .getRange(2, 1, buySh.getLastRow() - 1, buySh.getLastColumn())
            .getValues()
        : [];

    const loaiColIdx =
      typeof buyMap["Loai_Giao_Dich"] === "number"
        ? buyMap["Loai_Giao_Dich"]
        : buyMap["Loai"];
    const taxColIdx =
      typeof buyMap["Thue_Suat"] === "number"
        ? buyMap["Thue_Suat"]
        : buyMap["TS"];
    const voucherColIdx =
      typeof buyMap["Ma_Phieu"] === "number"
        ? buyMap["Ma_Phieu"]
        : buyMap["So_Phieu"];
    const buyCostColIdx =
      typeof buyMap["Ma_Chi_Phi"] === "number"
        ? buyMap["Ma_Chi_Phi"]
        : buyMap["Nhom_Chi_Phi"];
    const buyDeptColIdx = getDeptOrWarehouseColIdx_(buyMap);
    const noteColIdx = getFirstColIdx_(buyMap, [
      "Ghi_Chu",
      "Dien_Giai",
      "Mo_Ta",
    ]);
    const unitColIdx = getFirstColIdx_(buyMap, [
      "DVT_Nhap",
      "DVT",
      "Don_Vi_Tinh",
      "DVT_Chuan",
    ]);

    const useNetCost = toBool(cfg.TINH_CHI_PHI_NET);
    const stgRows = [];
    const grouped = new Map();

    for (const r of buyRaw) {
      const loaiRaw =
        typeof loaiColIdx === "number"
          ? String(r[loaiColIdx] ?? "").trim()
          : "";
      if (!isExpenseTransaction_(loaiRaw)) continue;

      const ngayStr = formatDateYMD(r[buyMap["Ngay"]]);
      const ym = normalizePeriodYM(ngayStr);
      if (ym !== period) continue;

      const rawCode = String(r[buyMap["Ma_Hang"]] ?? "").trim();
      const codeKey = normCode_(rawCode);
      if (!codeKey) continue;

      const cat = catalogByCode.get(codeKey);
      const code = (cat && cat.code) || rawCode;
      const noteText =
        typeof noteColIdx === "number"
          ? String(r[noteColIdx] ?? "").trim()
          : "";
      const txName = String(r[buyMap["Ten_Hang"]] ?? "").trim();
      const name = noteText || txName || (cat && cat.name) || code;
      const unit =
        (typeof unitColIdx === "number"
          ? String(r[unitColIdx] ?? "").trim()
          : "") ||
        (cat && cat.baseUnit) ||
        "";

      const rawDept = typeof buyDeptColIdx === "number" ? r[buyDeptColIdx] : "";
      const dept =
        resolveDeptCode(rawDept) || resolveDeptCode(cat ? cat.dept : "");
      const rawCost = typeof buyCostColIdx === "number" ? r[buyCostColIdx] : "";
      const costCode = costResolver.resolveForTransaction(
        rawCost,
        codeKey,
        dept,
      );

      const qty = round4(
        Number(r[buyMap["SL_Quy_Doi"]]) > 0
          ? r[buyMap["SL_Quy_Doi"]]
          : r[buyMap["SL_Nhap"]],
      );
      const donGiaRaw = round4(r[buyMap["Don_Gia"]]);
      const thanhTienRaw = round4(r[buyMap["Thanh_Tien"]]);
      const thanhTienGross =
        thanhTienRaw > 0 ? thanhTienRaw : round4(qty * donGiaRaw);
      const taxRate =
        typeof taxColIdx === "number" ? parseTaxRate_(r[taxColIdx]) : 0;
      const tienHangNet =
        taxRate > 0 ? round4(thanhTienGross / (1 + taxRate)) : thanhTienGross;
      const giaTriTinh = useNetCost ? tienHangNet : thanhTienGross;
      const voucherCode =
        typeof voucherColIdx === "number"
          ? String(r[voucherColIdx] ?? "").trim()
          : "";
      const vendor = String(r[buyMap["Nguoi_Ban"]] ?? "").trim();
      const staff = String(r[buyMap["Nguoi_Thuc_Hien"]] ?? "").trim();

      if (qty <= 0 && thanhTienGross <= 0) continue;

      stgRows.push([
        ym,
        ngayStr,
        voucherCode,
        loaiRaw,
        code,
        name,
        unit,
        dept,
        costCode,
        qty,
        donGiaRaw,
        thanhTienGross,
        taxRate,
        tienHangNet,
        vendor,
        staff,
        noteText,
      ]);

      const key = `${dept}::${costCode}::${codeKey}::${normCode_(name)}::${normCode_(unit)}`;
      const cur = grouped.get(key) || {
        costCode,
        code,
        name,
        dept,
        unit,
        sl: 0,
        tienHang: 0,
        thanhTien: 0,
        giaTri: 0,
      };
      cur.sl = round4(cur.sl + qty);
      cur.tienHang = round4(cur.tienHang + tienHangNet);
      cur.thanhTien = round4(cur.thanhTien + thanhTienGross);
      cur.giaTri = round4(cur.giaTri + giaTriTinh);
      grouped.set(key, cur);
    }

    const reportRows = Array.from(grouped.values())
      .sort((a, b) => {
        const d = String(a.dept).localeCompare(String(b.dept));
        if (d !== 0) return d;
        const c = String(a.costCode).localeCompare(String(b.costCode));
        if (c !== 0) return c;
        return String(a.name).localeCompare(String(b.name), "vi");
      })
      .map((x) => [
        period,
        x.costCode,
        x.code,
        x.name,
        x.dept,
        x.unit,
        x.sl,
        x.tienHang,
        x.thanhTien,
        x.giaTri,
      ]);

    writeRowsToSheet(
      ss,
      EXPENSE_SYNTHESIS_SHEETS.STG_EXPENSE,
      [
        "Ky_Thang",
        "Ngay",
        "Ma_Phieu",
        "Loai_Giao_Dich",
        "Ma_Hang",
        "Ten_Hang",
        "DVT",
        "Bo_Phan",
        "Ma_Chi_Phi",
        "SL",
        "Don_Gia",
        "Thanh_Tien",
        "Thue_Suat",
        "Tien_Hang",
        "Nguoi_Ban",
        "Nguoi_Thuc_Hien",
        "Ghi_Chu",
      ],
      stgRows,
    );

    writeRowsToSheet(
      ss,
      EXPENSE_SYNTHESIS_SHEETS.REPORT_EXPENSE,
      [
        "Ky_Thang",
        "Ma_Chi_Phi",
        "Ma_Hang",
        "Ten_Hang",
        "Bo_Phan",
        "DVT",
        "SL",
        "Tien_Hang",
        "Thanh_Tien",
        "Gia_Tri_Tinh",
      ],
      reportRows,
    );
  } finally {
    lock.releaseLock();
  }
}

function buildCombinedCostGroupReport_(period, deptFilter) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const factSh = ss.getSheetByName(SYNTHESIS_SHEETS.REPORT); // BC_TIEU_HAO
  const expSh = ss.getSheetByName(EXPENSE_SYNTHESIS_SHEETS.STG_EXPENSE); // STG_CHI_PHI_MUA
  const dimSheet = ss.getSheetByName(SYNTHESIS_SHEETS.DIM_TABLE);
  const dimMap =
    typeof buildCostGroupMetaMap_ === "function"
      ? buildCostGroupMetaMap_(ss, dimSheet)
      : new Map();

  const deptSel = String(deptFilter || "ALL")
    .trim()
    .toUpperCase();
  const groups = new Map();

  function ensureGroup_(maCp) {
    const code = String(maCp || "CHUA_PHAN_CP")
      .trim()
      .toUpperCase();
    if (!groups.has(code)) {
      const meta = dimMap.get(code) || { name: code, order: 9999 };
      groups.set(code, {
        code,
        name: meta.name,
        order: meta.order,
        stockVal: 0,
        expenseVal: 0,
      });
    }
    return groups.get(code);
  }

  if (factSh && factSh.getLastRow() >= 2) {
    const rows = factSh.getRange(2, 1, factSh.getLastRow() - 1, 18).getValues();
    for (const r of rows) {
      if (normalizePeriodYM(r[0]) !== period) continue;
      const dept = String(r[4] || "")
        .trim()
        .toUpperCase();
      if (deptSel !== "ALL" && dept !== deptSel) continue;

      const maCp = String(r[1] || "")
        .trim()
        .toUpperCase();
      const gtTieuHao = Number(r[17]) || 0;
      const slTieuHao = Number(r[11]) || 0;
      if (Math.abs(gtTieuHao) < 1e-6 && Math.abs(slTieuHao) < 1e-6) continue;

      const g = ensureGroup_(maCp);
      g.stockVal = round4(g.stockVal + gtTieuHao);
    }
  }

  if (expSh && expSh.getLastRow() >= 2) {
    const hMap = getHeaderIndexMap(expSh);
    const rows = expSh
      .getRange(2, 1, expSh.getLastRow() - 1, expSh.getLastColumn())
      .getValues();
    for (const r of rows) {
      if (normalizePeriodYM(r[hMap["Ky_Thang"]]) !== period) continue;
      const dept = String(r[hMap["Bo_Phan"]] || "")
        .trim()
        .toUpperCase();
      if (deptSel !== "ALL" && dept !== deptSel) continue;

      const maCp = String(r[hMap["Ma_Chi_Phi"]] || "")
        .trim()
        .toUpperCase();
      const val = Number(r[hMap["Tien_Hang"]] ?? r[hMap["Thanh_Tien"]]) || 0;
      const qty = Number(r[hMap["SL"]]) || 0;
      if (Math.abs(val) < 1e-6 && Math.abs(qty) < 1e-6) continue;

      const g = ensureGroup_(maCp);
      g.expenseVal = round4(g.expenseVal + val);
    }
  }

  return Array.from(groups.values()).sort((a, b) => a.order - b.order);
}

function runCombinedCostGroupReport() {
  const lock = LockService.getDocumentLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const cfg = readConfigMap(ss);
    const period =
      normalizePeriodYM(cfg.KY_THANG || cfg.KY_NAY) ||
      Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM");

    const groups = buildCombinedCostGroupReport_(period, "ALL");
    const rows = groups.map((g) => [
      period,
      g.code,
      g.name,
      g.stockVal,
      g.expenseVal,
      round4(g.stockVal + g.expenseVal),
    ]);

    writeRowsToSheet(
      ss,
      "BC_TONG_HOP_CP",
      [
        "Ky_Thang",
        "Ma_Chi_Phi",
        "Ten_Nhom_Chi_Phi",
        "GT_Kho_Tieu_Hao",
        "GT_Mua_Ngoai_CP",
        "Tong_Chi_Phi_Thuc",
      ],
      rows,
    );
  } finally {
    lock.releaseLock();
  }
}
