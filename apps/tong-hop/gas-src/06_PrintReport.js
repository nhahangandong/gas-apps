// Điền SPREADSHEET_ID nếu chạy dạng standalone; để trống nếu script gắn trực tiếp với file Sheet
const SPREADSHEET_ID = "";
const REPORT_SHEET_NAME = "BC_CHI_PHI";
const START_ROW = 4;
const START_COL = 1; // Cột A
const REPORT_COLS = 6; // A: STT | B: Nhóm / Tên NVL | C: ĐVT | D: Số lượng | E: Đơn giá BQ | F: Giá trị
const QTY_EPS = 1e-9;

const DEPT_NAME_MAP = {
  BE: "BẾP",
  BA: "BÀN",
};

const FACT_METRIC_CONFIG = {
  SL_DAU: { qtyCol: 8, valCol: 14, title: "BÁO CÁO TỒN ĐẦU KỲ" },
  SL_NHAP: { qtyCol: 9, valCol: 15, title: "BÁO CÁO MUA HÀNG" },
  SL_DIEU_CHINH: { qtyCol: 10, valCol: 16, title: "BÁO CÁO ĐIỀU CHỈNH" },
  SL_CUOI: { qtyCol: 11, valCol: 17, title: "BÁO CÁO TỒN KHO" },
  SL_TIEU_HAO: { qtyCol: 12, valCol: 18, title: "BÁO CÁO TIÊU HAO" },
};

const REPORT_THEME = {
  header: "#D9E1F2",
  group: "#EDF2F8",
  zebraEven: "#FFFFFF",
  zebraOdd: "#F7F9FC",
  subtotal: "#E9EDF4",
  grandTotal: "#D9E1F2",
  borderInner: "#595959",
  borderOuter: "#333333",
};

function getTargetSpreadsheet_() {
  const ss = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error(
      "Không tìm thấy Spreadsheet. Hãy điền SPREADSHEET_ID nếu chạy standalone.",
    );
  }
  return ss;
}

function resolveDepartmentFilter(rawInput) {
  const cleaned = String(rawInput || "")
    .trim()
    .toUpperCase();
  if (!cleaned || ["ALL", "TẤT CẢ", "TAT CA"].includes(cleaned)) {
    return { code: "ALL", label: "" };
  }
  if (DEPT_NAME_MAP[cleaned]) {
    return { code: cleaned, label: DEPT_NAME_MAP[cleaned] };
  }
  for (const [code, label] of Object.entries(DEPT_NAME_MAP)) {
    if (cleaned === label.toUpperCase()) return { code, label };
  }
  return { code: cleaned, label: cleaned };
}

function calcAvgUnitPrice_(qty, val, qtyEps = QTY_EPS) {
  const q = Number(qty) || 0;
  const v = Number(val) || 0;
  return Math.abs(q) <= qtyEps ? "" : v / q;
}

function promptReportFilters_(kySel, defaultMetric) {
  const bpRaw = promptTextSafe(
    "Chọn bộ phận (Kỳ: " + kySel + ")",
    "Nhập mã bộ phận (BE = BẾP, BA = BÀN) hoặc ALL:",
    "ALL",
  );
  if (bpRaw === null) return null;

  const metricRaw = promptTextSafe(
    "Chọn loại số lượng",
    "SL_DAU | SL_NHAP | SL_DIEU_CHINH | SL_CUOI | SL_TIEU_HAO (mặc định " +
      defaultMetric +
      ")",
    defaultMetric,
  );
  if (metricRaw === null) return null;

  const metricKey =
    String(metricRaw || "")
      .trim()
      .toUpperCase() || defaultMetric;
  return {
    dept: resolveDepartmentFilter(bpRaw),
    metricKey,
    metric: FACT_METRIC_CONFIG[metricKey] || FACT_METRIC_CONFIG[defaultMetric],
  };
}

function createCostGroupAccumulator_(dimMap) {
  const groupMap = new Map();

  function add(maCp, itemKey, name, uom, qty, val) {
    const code = String(maCp || "CHUA_PHAN_CP")
      .trim()
      .toUpperCase();
    if (!groupMap.has(code)) {
      const meta = dimMap.get(code) || { name: code, order: 9999 };
      groupMap.set(code, {
        code,
        name: meta.name,
        order: meta.order,
        items: new Map(),
      });
    }
    const grp = groupMap.get(code);
    if (!grp.items.has(itemKey)) {
      grp.items.set(itemKey, {
        name: name || itemKey,
        uom: uom || "",
        qty: 0,
        val: 0,
      });
    }
    const item = grp.items.get(itemKey);
    if (!item.uom && uom) item.uom = uom;
    if (name && !item.name) item.name = name;
    item.qty += Number(qty) || 0;
    item.val += Number(val) || 0;
  }

  function toSortedGroups({ requireNonZeroQtyOnly = false } = {}) {
    return Array.from(groupMap.values())
      .map((grp) => ({
        ...grp,
        activeItems: Array.from(grp.items.values())
          .filter((it) =>
            requireNonZeroQtyOnly
              ? Math.abs(it.qty) > QTY_EPS
              : Math.abs(it.qty) > QTY_EPS || Math.abs(it.val) > QTY_EPS,
          )
          .sort((a, b) => a.name.localeCompare(b.name, "vi")),
      }))
      .filter((grp) => grp.activeItems.length > 0)
      .sort((a, b) =>
        a.order !== b.order
          ? a.order - b.order
          : a.name.localeCompare(b.name, "vi"),
      );
  }

  return { add, toSortedGroups };
}

function writeCostReportSheet_(ss, { sheetName, title, period, dept, groups }) {
  const reportSheet = ss.getSheetByName(sheetName) || ss.insertSheet(sheetName);

  const output = [
    ["STT", "Nhóm / Tên NVL", "ĐVT", "Số lượng", "Đơn giá BQ", "Giá trị"],
  ];
  const bgMatrix = [Array(REPORT_COLS).fill(REPORT_THEME.header)];
  const boldSheetRows = [START_ROW];
  let grandVal = 0;

  groups.forEach((grp, gIdx) => {
    output.push([toRoman(gIdx + 1), grp.name, "", "", "", ""]);
    bgMatrix.push(Array(REPORT_COLS).fill(REPORT_THEME.group));
    boldSheetRows.push(START_ROW + output.length - 1);

    let grpQty = 0;
    let grpVal = 0;
    grp.activeItems.forEach((it, iIdx) => {
      output.push([
        iIdx + 1,
        it.name,
        it.uom,
        it.qty,
        calcAvgUnitPrice_(it.qty, it.val),
        it.val,
      ]);
      const bg =
        iIdx % 2 === 1 ? REPORT_THEME.zebraOdd : REPORT_THEME.zebraEven;
      bgMatrix.push(Array(REPORT_COLS).fill(bg));
      grpQty += it.qty;
      grpVal += it.val;
    });

    grandVal += grpVal;
    output.push(["", "Tổng " + grp.name, "", grpQty, "", grpVal]);
    bgMatrix.push(Array(REPORT_COLS).fill(REPORT_THEME.subtotal));
    boldSheetRows.push(START_ROW + output.length - 1);
  });

  output.push(["", "TỔNG CỘNG", "", "", "", grandVal]);
  bgMatrix.push(Array(REPORT_COLS).fill(REPORT_THEME.grandTotal));
  const grandTotalRow = START_ROW + output.length - 1;
  boldSheetRows.push(grandTotalRow);

  const pad = " ".repeat(16);
  output.push(["", "", "", "", "", ""]);
  bgMatrix.push(Array(REPORT_COLS).fill(null));
  output.push([pad + "NGƯỜI LẬP", "", "", "", "", "XÁC NHẬN BỘ PHẬN" + pad]);
  bgMatrix.push(Array(REPORT_COLS).fill(null));
  const footerRow = START_ROW + output.length - 1;
  boldSheetRows.push(footerRow);

  const topBanner = reportSheet.getRange(1, 1, 2, REPORT_COLS);
  topBanner.getMergedRanges().forEach((m) => m.breakApart());
  topBanner.clearContent().setFontWeight("normal");

  const maxRows = Math.max(
    reportSheet.getMaxRows() - START_ROW + 1,
    output.length,
  );
  const oldRange = reportSheet.getRange(START_ROW, START_COL, maxRows, 8);
  oldRange.getMergedRanges().forEach((m) => m.breakApart());
  oldRange
    .clearContent()
    .setBorder(false, false, false, false, false, false)
    .setBackground(null)
    .setFontWeight("normal");

  const monthLabel = formatMonthLabel(period);
  const deptSuffix = dept.label ? " - BỘ PHẬN " + dept.label : "";

  reportSheet.getRange("A1:F1").merge();
  reportSheet
    .getRange("A1")
    .setValue(title + deptSuffix)
    .setFontSize(14)
    .setFontWeight("bold")
    .setHorizontalAlignment("center")
    .setVerticalAlignment("middle");

  reportSheet.getRange("A2:F2").merge();
  reportSheet
    .getRange("A2")
    .setValue(monthLabel)
    .setFontSize(11)
    .setFontWeight("bold")
    .setHorizontalAlignment("center")
    .setVerticalAlignment("middle");

  const fullRange = reportSheet.getRange(
    START_ROW,
    START_COL,
    output.length,
    REPORT_COLS,
  );
  fullRange
    .setValues(output)
    .setBackgrounds(bgMatrix)
    .setVerticalAlignment("middle");

  const tableRowCount = grandTotalRow - START_ROW + 1;
  reportSheet
    .getRange(START_ROW, START_COL, tableRowCount, REPORT_COLS)
    .setBorder(
      true,
      true,
      true,
      true,
      true,
      true,
      REPORT_THEME.borderInner,
      SpreadsheetApp.BorderStyle.SOLID,
    );

  [START_ROW, grandTotalRow].forEach((r) => {
    reportSheet
      .getRange(r, START_COL, 1, REPORT_COLS)
      .setBorder(
        true,
        true,
        true,
        true,
        true,
        false,
        REPORT_THEME.borderOuter,
        SpreadsheetApp.BorderStyle.SOLID_MEDIUM,
      );
  });
  reportSheet
    .getRange(START_ROW, START_COL, 1, REPORT_COLS)
    .setHorizontalAlignment("center");

  if (tableRowCount > 1) {
    const bodyRows = tableRowCount - 1;
    reportSheet
      .getRange(START_ROW + 1, 1, bodyRows, 1)
      .setHorizontalAlignment("center");
    reportSheet
      .getRange(START_ROW + 1, 2, bodyRows, 1)
      .setHorizontalAlignment("left");
    reportSheet
      .getRange(START_ROW + 1, 3, bodyRows, 1)
      .setHorizontalAlignment("center");
    reportSheet
      .getRange(START_ROW + 1, 4, bodyRows, 1)
      .setHorizontalAlignment("right")
      .setNumberFormat("#,##0.##");
    reportSheet
      .getRange(START_ROW + 1, 5, bodyRows, 3)
      .setHorizontalAlignment("right")
      .setNumberFormat("#,##0");
  }

  reportSheet
    .getRangeList(boldSheetRows.map((r) => "A" + r + ":F" + r))
    .setFontWeight("bold");
  reportSheet.getRange(footerRow, 1).setHorizontalAlignment("left");
  reportSheet.getRange(footerRow, REPORT_COLS).setHorizontalAlignment("right");

  return { monthLabel, grandVal };
}

function renderCostReport() {
  const ss = getTargetSpreadsheet_();
  const factSheet = ss.getSheetByName("BC_TIEU_HAO");
  const dimSheet = ss.getSheetByName("DIM_TABLE");
  if (!factSheet || !dimSheet) {
    showMessageSafe("Thiếu một trong các sheet: BC_TIEU_HAO, DIM_TABLE");
    return;
  }

  const kySel = String(getReportConfigMap_(ss).get("KY_THANG") || "").trim();
  if (!kySel) {
    showMessageSafe("Thiếu KY_THANG trong bảng CONFIG.");
    return;
  }

  const filters = promptReportFilters_(kySel, "SL_CUOI");
  if (!filters) return;

  const { dept, metric } = filters;
  const dimMap = buildCostGroupMetaMap_(ss, dimSheet);
  const acc = createCostGroupAccumulator_(dimMap);

  const lastRow = factSheet.getLastRow();
  const rows =
    lastRow >= 2 ? factSheet.getRange(2, 1, lastRow - 1, 18).getValues() : [];

  for (const r of rows) {
    const ky = String(r[0] || "").trim();
    const maCp = String(r[1] || "")
      .trim()
      .toUpperCase();
    const tenHang = String(r[3] || "").trim();
    const deptCode = String(r[4] || "")
      .trim()
      .toUpperCase();
    const dvt = String(r[6] || "").trim();
    if (!maCp || !tenHang || ky !== kySel) continue;
    if (dept.code !== "ALL" && deptCode !== dept.code) continue;

    acc.add(
      maCp,
      tenHang,
      tenHang,
      dvt,
      Number(r[metric.qtyCol - 1]) || 0,
      Number(r[metric.valCol - 1]) || 0,
    );
  }

  const groups = acc.toSortedGroups({ requireNonZeroQtyOnly: true });
  const { monthLabel } = writeCostReportSheet_(ss, {
    sheetName: REPORT_SHEET_NAME,
    title: metric.title,
    period: kySel,
    dept,
    groups,
  });

  showMessageSafe(
    `Đã xuất ${metric.title} (${monthLabel}) sang ${REPORT_SHEET_NAME} | Bộ phận: ${dept.label || "ALL"}`,
  );
}

function buildCostGroupMetaMap_(ss, dimSheet) {
  const map = new Map();
  try {
    if (typeof readDimTablesFromSheet === "function") {
      const dimData = readDimTablesFromSheet(ss, dimSheet.getName());
      (dimData.nhomChiPhi || []).forEach((cp, idx) => {
        const code = String(cp.Ma_Chi_Phi || "")
          .trim()
          .toUpperCase();
        if (!code) return;
        map.set(code, {
          name: String(cp.Ten_Nhom_Chi_Phi || "").trim() || code,
          order: idx + 1,
        });
      });
      if (map.size > 0) return map;
    }
  } catch (_e) {
    // Fallback đọc trực tiếp từ sheet
  }

  const lastRow = dimSheet.getLastRow();
  const lastCol = dimSheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return map;

  const headers = dimSheet
    .getRange(1, 1, 1, lastCol)
    .getValues()[0]
    .map((h) => String(h || "").trim());
  const codeIdx = headers.indexOf("Ma_Chi_Phi");
  const nameIdx = headers.indexOf("Ten_Nhom_Chi_Phi");
  const sortIdx =
    headers.indexOf("Thu_Tu_In") >= 0
      ? headers.indexOf("Thu_Tu_In")
      : headers.indexOf("Thu_Tu");

  const rows = dimSheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  rows.forEach((r, idx) => {
    const code = String((codeIdx >= 0 ? r[codeIdx] : r[4]) || "")
      .trim()
      .toUpperCase();
    if (!code || map.has(code)) return;
    const name =
      String((nameIdx >= 0 ? r[nameIdx] : r[5]) || "").trim() || code;
    const sortVal = Number(sortIdx >= 0 ? r[sortIdx] : r[7]);
    map.set(code, {
      name,
      order: Number.isFinite(sortVal) && sortVal !== "" ? sortVal : idx + 1,
    });
  });
  return map;
}

function formatMonthLabel(kyStr) {
  const clean = String(kyStr || "").trim();
  const ym = clean.match(/^(\d{4})[-/](\d{1,2})$/);
  if (ym) return `THÁNG ${String(ym[2]).padStart(2, "0")}/${ym[1]}`;
  const my = clean.match(/^(\d{1,2})[-/](\d{4})$/);
  if (my) return `THÁNG ${String(my[1]).padStart(2, "0")}/${my[2]}`;
  return "THÁNG " + clean;
}

function promptTextSafe(title, message, fallbackValue) {
  try {
    const ui = SpreadsheetApp.getUi();
    const res = ui.prompt(title, message, ui.ButtonSet.OK_CANCEL);
    return res.getSelectedButton() === ui.Button.OK
      ? res.getResponseText()
      : null;
  } catch (_e) {
    return fallbackValue;
  }
}

function showMessageSafe(message) {
  try {
    SpreadsheetApp.getUi().alert(
      "Thông báo",
      message,
      SpreadsheetApp.getUi().ButtonSet.OK,
    );
  } catch (_e) {
    console.log(message);
  }
}

function getReportConfigMap_(ss) {
  const map = new Map();
  const cfgSheet = ss.getSheetByName("CONFIG");
  if (!cfgSheet || cfgSheet.getLastRow() < 2) return map;
  const vals = cfgSheet
    .getRange(2, 1, cfgSheet.getLastRow() - 1, 2)
    .getValues();
  for (const [k, v] of vals) {
    const key = String(k || "")
      .trim()
      .toUpperCase();
    if (key) map.set(key, String(v ?? "").trim());
  }
  return map;
}

function toRoman(num) {
  const table = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let n = Math.max(1, Math.floor(num));
  let res = "";
  for (const [val, sym] of table) {
    while (n >= val) {
      res += sym;
      n -= val;
    }
  }
  return res;
}
