const COMBINED_COST_REPORT_SHEET = "BC_CHI_PHI_TONG_HOP";
const COMBINED_TITLE_MAP = {
  SL_DAU: "BÁO CÁO CHI PHÍ (TỒN ĐẦU)",
  SL_NHAP: "BÁO CÁO CHI PHÍ (MUA VÀO)",
  SL_DIEU_CHINH: "BÁO CÁO CHI PHÍ (ĐIỀU CHỈNH)",
  SL_CUOI: "BÁO CÁO CHI PHÍ (TỒN CUỐI)",
  SL_TIEU_HAO: "BÁO CÁO CHI PHÍ TỔNG HỢP",
};

function isExpenseProxyCode_(codeKey, catalogMap) {
  const key = normCode_(codeKey);
  if (!key) return false;
  if (key.startsWith("CP-") || key.startsWith("VT-BT-")) return true;
  const cat = catalogMap?.get?.(key);
  const grp = String(cat?.itemGroup || "").toUpperCase();
  return grp.includes("CHI_PHI") || grp.includes("DICH_VU");
}

function renderCombinedCostReport(options = {}) {
  const outputSheetName = options.sheetName || COMBINED_COST_REPORT_SHEET;

  const ss = getTargetSpreadsheet_();
  const dimSheet = ss.getSheetByName("DIM_TABLE");
  if (!dimSheet) {
    showMessageSafe("Thiếu sheet DIM_TABLE.");
    return;
  }

  const kySel = String(getReportConfigMap_(ss).get("KY_THANG") || "").trim();
  if (!kySel) {
    showMessageSafe("Thiếu KY_THANG trong bảng CONFIG.");
    return;
  }

  const filters = promptReportFilters_(kySel, "SL_TIEU_HAO");
  if (!filters) return;

  const { dept, metricKey, metric } = filters;
  const targetPeriod = normalizePeriodYM(kySel);
  const factSheet = ss.getSheetByName("BC_TIEU_HAO");
  const expSheet = ss.getSheetByName("STG_CHI_PHI_MUA");

  const dimMap = buildCostGroupMetaMap_(ss, dimSheet);
  const catalogMap =
    typeof readCatalogList === "function" ? readCatalogList(ss).map : new Map();
  const acc = createCostGroupAccumulator_(dimMap);

  const matchScope = (periodVal, deptVal) =>
    normalizePeriodYM(periodVal) === targetPeriod &&
    (dept.code === "ALL" ||
      String(deptVal || "")
        .trim()
        .toUpperCase() === dept.code);

  // 1. Kho / tiêu hao (đã bao gồm điều chỉnh trên BC_TIEU_HAO)
  if (factSheet && factSheet.getLastRow() >= 2) {
    const rows = factSheet
      .getRange(2, 1, factSheet.getLastRow() - 1, 18)
      .getValues();
    for (const r of rows) {
      if (!matchScope(r[0], r[4])) continue;
      const maCp = String(r[1] || "")
        .trim()
        .toUpperCase();
      const maHang = String(r[2] || "").trim();
      const codeKey = normCode_(maHang);
      const tenHang = String(r[3] || "").trim();
      const dvt = String(r[6] || "").trim();
      if (!maCp || !codeKey) continue;

      const key = isExpenseProxyCode_(codeKey, catalogMap)
        ? `CP::${codeKey}::${maCp}::${normCode_(tenHang)}::${normCode_(dvt)}`
        : `KHO::${codeKey}::${maCp}`;
      acc.add(
        maCp,
        key,
        tenHang || maHang,
        dvt,
        Number(r[metric.qtyCol - 1]) || 0,
        Number(r[metric.valCol - 1]) || 0,
      );
    }
  }

  // 2. Mua ngoài chi phí (giữ chi tiết theo Ghi_Chu & DVT)
  if (expSheet && expSheet.getLastRow() >= 2) {
    const hMap = getHeaderIndexMap(expSheet);
    const rows = expSheet
      .getRange(2, 1, expSheet.getLastRow() - 1, expSheet.getLastColumn())
      .getValues();
    for (const r of rows) {
      if (!matchScope(r[hMap["Ky_Thang"]], r[hMap["Bo_Phan"]])) continue;
      const maCp = String(r[hMap["Ma_Chi_Phi"]] || "")
        .trim()
        .toUpperCase();
      const maHang = String(r[hMap["Ma_Hang"]] || "").trim();
      const codeKey = normCode_(maHang);
      const note =
        typeof hMap["Ghi_Chu"] === "number"
          ? String(r[hMap["Ghi_Chu"]] || "").trim()
          : "";
      const name = note || String(r[hMap["Ten_Hang"]] || "").trim() || maHang;
      const dvt = String(r[hMap["DVT"]] || "").trim();
      if (!maCp || !name) continue;

      acc.add(
        maCp,
        `CP::${codeKey}::${maCp}::${normCode_(name)}::${normCode_(dvt)}`,
        name,
        dvt,
        Number(r[hMap["SL"]]) || 0,
        Number(r[hMap["Tien_Hang"]] ?? r[hMap["Thanh_Tien"]]) || 0,
      );
    }
  }

  const title = COMBINED_TITLE_MAP[metricKey] || COMBINED_TITLE_MAP.SL_TIEU_HAO;
  const groups = acc.toSortedGroups({ requireNonZeroQtyOnly: true });
  const { monthLabel } = writeCostReportSheet_(ss, {
    sheetName: outputSheetName,
    title,
    period: kySel,
    dept,
    groups,
  });

  showMessageSafe(`Đã xuất ${title} (${monthLabel}) sang ${outputSheetName}`);
}
