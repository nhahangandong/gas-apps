// Điền SPREADSHEET_ID nếu chạy dạng standalone; để trống nếu script gắn trực tiếp với file Sheet
const SPREADSHEET_ID = "";
const REPORT_SHEET_NAME = "BC_CHI_PHI";
const START_ROW = 4;
const START_COL = 1; // Cột A

// Ánh xạ mã bộ phận -> tên hiển thị trên báo cáo
const DEPT_NAME_MAP = {
  BE: "BẾP",
  BA: "BÀN",
};

function resolveDepartmentFilter(rawInput) {
  const cleaned = String(rawInput || "")
    .trim()
    .toUpperCase();
  if (
    !cleaned ||
    cleaned === "ALL" ||
    cleaned === "TẤT CẢ" ||
    cleaned === "TAT CA"
  ) {
    return { code: "ALL", label: "" };
  }

  if (DEPT_NAME_MAP[cleaned]) {
    return { code: cleaned, label: DEPT_NAME_MAP[cleaned] };
  }

  for (const [code, label] of Object.entries(DEPT_NAME_MAP)) {
    if (cleaned === label.toUpperCase()) {
      return { code, label };
    }
  }

  return { code: cleaned, label: cleaned };
}

function calcAvgUnitPrice_(qty, val, qtyEps) {
  const q = Number(qty) || 0;
  const v = Number(val) || 0;
  if (Math.abs(q) <= qtyEps) return "";
  return v / q;
}

function renderCostReport() {
  const ss = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();

  if (!ss) {
    throw new Error(
      "Không tìm thấy Spreadsheet. Hãy điền SPREADSHEET_ID nếu chạy standalone.",
    );
  }

  let reportSheet = ss.getSheetByName(REPORT_SHEET_NAME);
  if (!reportSheet) {
    reportSheet = ss.insertSheet(REPORT_SHEET_NAME);
  }

  const factSheet = ss.getSheetByName("BC_TIEU_HAO");
  const dimSheet = ss.getSheetByName("DIM_TABLE");

  if (!factSheet || !dimSheet) {
    showMessageSafe("Thiếu một trong các sheet: BC_TIEU_HAO, DIM_TABLE");
    return;
  }

  // 1. Lấy trực tiếp KY_THANG từ bảng CONFIG
  const cfgMap = getReportConfigMap_(ss);
  const kySel = String(cfgMap.get("KY_THANG") || "").trim();
  if (!kySel) {
    showMessageSafe(
      "Không tìm thấy hoặc giá trị trống cho KY_THANG trong bảng CONFIG.",
    );
    return;
  }

  // 2. Lấy Bộ phận (hộp thoại nếu có UI; mặc định "ALL" nếu chạy trực tiếp từ Editor)
  const bpRaw = promptTextSafe(
    "Chọn bộ phận (Kỳ: " + kySel + ")",
    "Nhập mã bộ phận (BE = BẾP, BA = BÀN) hoặc nhập ALL để lấy tất cả bộ phận:",
    "ALL",
  );
  if (bpRaw === null) return;
  const dept = resolveDepartmentFilter(bpRaw);
  const bpSel = dept.code;

  // 3. Lấy Loại số lượng (hộp thoại nếu có UI; mặc định "SL_CUOI" nếu chạy trực tiếp từ Editor)
  const metricRaw = promptTextSafe(
    "Chọn loại số lượng",
    "Nhập một trong các mã sau:\n" +
      "SL_DAU | SL_NHAP | SL_DIEU_CHINH | SL_CUOI | SL_TIEU_HAO\n" +
      "(Để trống sẽ mặc định là SL_CUOI)",
    "SL_CUOI",
  );
  if (metricRaw === null) return;
  const metricSel =
    String(metricRaw || "")
      .trim()
      .toUpperCase() || "SL_CUOI";

  const QTY_EPS = 1e-9;
  const REPORT_COLS = 6; // A: STT | B: Nhóm / Tên NVL | C: ĐVT | D: Số lượng | E: Đơn giá BQ | F: Giá trị

  // Ánh xạ cột số lượng, giá trị và tiêu đề báo cáo trên BC_TIEU_HAO (A=1 ... R=18)
  const metricColMap = {
    SL_DAU: { qtyCol: 8, valCol: 14, title: "BÁO CÁO TỒN ĐẦU KỲ" },
    SL_NHAP: { qtyCol: 9, valCol: 15, title: "BÁO CÁO MUA HÀNG" },
    SL_DIEU_CHINH: { qtyCol: 10, valCol: 16, title: "BÁO CÁO ĐIỀU CHỈNH" },
    SL_CUOI: { qtyCol: 11, valCol: 17, title: "BÁO CÁO TỒN KHO" },
    SL_TIEU_HAO: { qtyCol: 12, valCol: 18, title: "BÁO CÁO TIÊU HAO" },
  };
  const cols = metricColMap[metricSel] || metricColMap.SL_CUOI;

  // Đọc thông tin nhóm chi phí từ DIM_TABLE theo header (có fallback sang vị trí cột cũ)
  const dimMap = buildCostGroupMetaMap_(ss, dimSheet);

  // Đọc BC_TIEU_HAO từ hàng 2
  const factLastRow = factSheet.getLastRow();
  const factVals =
    factLastRow >= 2
      ? factSheet.getRange(2, 1, factLastRow - 1, 18).getValues()
      : [];

  const groupMap = new Map();

  for (const row of factVals) {
    const ky = String(row[0] || "").trim();
    const maCp = String(row[1] || "")
      .trim()
      .toUpperCase();
    const tenHang = String(row[3] || "").trim();
    const boPhan = String(row[4] || "")
      .trim()
      .toUpperCase();
    const dvt = String(row[6] || "").trim();

    if (!maCp || !tenHang) continue;
    if (ky !== kySel) continue;
    if (bpSel !== "ALL" && boPhan !== bpSel) continue;

    const qty = Number(row[cols.qtyCol - 1]) || 0;
    const val = Number(row[cols.valCol - 1]) || 0;

    if (!groupMap.has(maCp)) {
      const dimInfo = dimMap.get(maCp) || { name: maCp, order: 9999 };
      groupMap.set(maCp, {
        code: maCp,
        name: dimInfo.name,
        order: dimInfo.order,
        items: new Map(),
      });
    }

    const grp = groupMap.get(maCp);
    if (!grp.items.has(tenHang)) {
      grp.items.set(tenHang, { name: tenHang, uom: dvt, qty: 0, val: 0 });
    }
    const itemObj = grp.items.get(tenHang);
    if (!itemObj.uom && dvt) itemObj.uom = dvt;
    itemObj.qty += qty;
    itemObj.val += val;
  }

  // Lọc bỏ mặt hàng có số lượng = 0 và bỏ nhóm không còn mặt hàng
  const filteredGroups = Array.from(groupMap.values())
    .map((grp) => {
      const activeItems = Array.from(grp.items.values())
        .filter((it) => Math.abs(it.qty) > QTY_EPS)
        .sort((a, b) => a.name.localeCompare(b.name, "vi"));
      return {
        ...grp,
        activeItems,
      };
    })
    .filter((grp) => grp.activeItems.length > 0)
    .sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return a.name.localeCompare(b.name, "vi");
    });

  const COLOR_HEADER = "#D9E1F2";
  const COLOR_GROUP = "#EDF2F8";
  const COLOR_ZEBRA_EVEN = "#FFFFFF";
  const COLOR_ZEBRA_ODD = "#F7F9FC";
  const COLOR_SUBTOTAL = "#E9EDF4";
  const COLOR_GRANDTOTAL = "#D9E1F2";

  const output = [
    ["STT", "Nhóm / Tên NVL", "ĐVT", "Số lượng", "Đơn giá BQ", "Giá trị"],
  ];
  const bgMatrix = [
    [
      COLOR_HEADER,
      COLOR_HEADER,
      COLOR_HEADER,
      COLOR_HEADER,
      COLOR_HEADER,
      COLOR_HEADER,
    ],
  ];
  const boldSheetRows = [START_ROW];
  let grandVal = 0;

  filteredGroups.forEach((grp, gIdx) => {
    output.push([toRoman(gIdx + 1), grp.name, "", "", "", ""]);
    bgMatrix.push([
      COLOR_GROUP,
      COLOR_GROUP,
      COLOR_GROUP,
      COLOR_GROUP,
      COLOR_GROUP,
      COLOR_GROUP,
    ]);
    boldSheetRows.push(START_ROW + output.length - 1);

    let grpQty = 0;
    let grpVal = 0;

    grp.activeItems.forEach((it, iIdx) => {
      const avgUnitPrice = calcAvgUnitPrice_(it.qty, it.val, QTY_EPS);
      output.push([iIdx + 1, it.name, it.uom, it.qty, avgUnitPrice, it.val]);
      const rowBg = iIdx % 2 === 1 ? COLOR_ZEBRA_ODD : COLOR_ZEBRA_EVEN;
      bgMatrix.push([rowBg, rowBg, rowBg, rowBg, rowBg, rowBg]);
      grpQty += it.qty;
      grpVal += it.val;
    });

    grandVal += grpVal;
    output.push(["", "Tổng " + grp.name, "", grpQty, "", grpVal]);
    bgMatrix.push([
      COLOR_SUBTOTAL,
      COLOR_SUBTOTAL,
      COLOR_SUBTOTAL,
      COLOR_SUBTOTAL,
      COLOR_SUBTOTAL,
      COLOR_SUBTOTAL,
    ]);
    boldSheetRows.push(START_ROW + output.length - 1);
  });

  output.push(["", "TỔNG CỘNG", "", "", "", grandVal]);
  bgMatrix.push([
    COLOR_GRANDTOTAL,
    COLOR_GRANDTOTAL,
    COLOR_GRANDTOTAL,
    COLOR_GRANDTOTAL,
    COLOR_GRANDTOTAL,
    COLOR_GRANDTOTAL,
  ]);
  const grandTotalRow = START_ROW + output.length - 1;
  boldSheetRows.push(grandTotalRow);

  const padLeft = " ".repeat(16);
  const padRight = " ".repeat(16);

  output.push(["", "", "", "", "", ""]);
  bgMatrix.push([null, null, null, null, null, null]);

  output.push([
    padLeft + "NGƯỜI LẬP",
    "",
    "",
    "",
    "",
    "XÁC NHẬN BỘ PHẬN" + padRight,
  ]);
  bgMatrix.push([null, null, null, null, null, null]);
  const footerRow = START_ROW + output.length - 1;
  boldSheetRows.push(footerRow);

  const topBannerRange = reportSheet.getRange(1, 1, 2, REPORT_COLS);
  topBannerRange.getMergedRanges().forEach((merged) => merged.breakApart());
  topBannerRange.clearContent();
  topBannerRange.setFontWeight("normal");

  const maxRows = Math.max(
    reportSheet.getMaxRows() - START_ROW + 1,
    output.length,
  );
  const oldRange = reportSheet.getRange(START_ROW, START_COL, maxRows, 8);

  oldRange.getMergedRanges().forEach((merged) => merged.breakApart());
  oldRange.clearContent();
  oldRange.setBorder(false, false, false, false, false, false);
  oldRange.setBackground(null);
  oldRange.setFontWeight("normal");

  const monthLabel = formatMonthLabel(kySel);
  const deptSuffix = dept.label ? " - BỘ PHẬN " + dept.label : "";

  reportSheet.getRange("A1:F1").merge();
  reportSheet
    .getRange("A1")
    .setValue(cols.title + deptSuffix)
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
  fullRange.setValues(output);
  fullRange.setBackgrounds(bgMatrix);
  fullRange.setVerticalAlignment("middle");

  const tableRowCount = grandTotalRow - START_ROW + 1;
  const tableRange = reportSheet.getRange(
    START_ROW,
    START_COL,
    tableRowCount,
    REPORT_COLS,
  );

  tableRange.setBorder(
    true,
    true,
    true,
    true,
    true,
    true,
    "#595959",
    SpreadsheetApp.BorderStyle.SOLID,
  );

  reportSheet
    .getRange(START_ROW, START_COL, 1, REPORT_COLS)
    .setHorizontalAlignment("center")
    .setBorder(
      true,
      true,
      true,
      true,
      true,
      false,
      "#333333",
      SpreadsheetApp.BorderStyle.SOLID_MEDIUM,
    );

  reportSheet
    .getRange(grandTotalRow, START_COL, 1, REPORT_COLS)
    .setBorder(
      true,
      true,
      true,
      true,
      true,
      false,
      "#333333",
      SpreadsheetApp.BorderStyle.SOLID_MEDIUM,
    );

  if (tableRowCount > 1) {
    const bodyRowCount = tableRowCount - 1;
    reportSheet
      .getRange(START_ROW + 1, 1, bodyRowCount, 1)
      .setHorizontalAlignment("center");
    reportSheet
      .getRange(START_ROW + 1, 2, bodyRowCount, 1)
      .setHorizontalAlignment("left");
    reportSheet
      .getRange(START_ROW + 1, 3, bodyRowCount, 1)
      .setHorizontalAlignment("center");
    reportSheet
      .getRange(START_ROW + 1, 4, bodyRowCount, 1)
      .setHorizontalAlignment("right")
      .setNumberFormat("#,##0.##");
    reportSheet
      .getRange(START_ROW + 1, 5, bodyRowCount, 1)
      .setHorizontalAlignment("right")
      .setNumberFormat("#,##0");
    reportSheet
      .getRange(START_ROW + 1, 6, bodyRowCount, 1)
      .setHorizontalAlignment("right")
      .setNumberFormat("#,##0");
  }

  const boldRanges = boldSheetRows.map((r) => "A" + r + ":F" + r);
  reportSheet.getRangeList(boldRanges).setFontWeight("bold");

  reportSheet
    .getRange(footerRow, 1)
    .setHorizontalAlignment("left")
    .setVerticalAlignment("middle")
    .setFontWeight("bold");

  reportSheet
    .getRange(footerRow, REPORT_COLS)
    .setHorizontalAlignment("right")
    .setVerticalAlignment("middle")
    .setFontWeight("bold");

  const deptDisplay = dept.label || "ALL";
  showMessageSafe(
    "Đã xuất " +
      cols.title +
      " (" +
      monthLabel +
      ") sang " +
      REPORT_SHEET_NAME +
      " | Bộ phận: " +
      deptDisplay,
  );
}

function buildCostGroupMetaMap_(ss, dimSheet) {
  const map = new Map();

  // Ưu tiên đọc từ Google Sheets Table nếu có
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
    // Fallback xuống đọc theo cột trên sheet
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
    const codeVal = codeIdx >= 0 ? r[codeIdx] : r[4];
    const nameVal = nameIdx >= 0 ? r[nameIdx] : r[5];
    const sortVal = sortIdx >= 0 ? r[sortIdx] : r[7];

    const code = String(codeVal || "")
      .trim()
      .toUpperCase();
    if (!code) return;
    const name = String(nameVal || "").trim() || code;
    const parsedSort = Number(sortVal);
    const order =
      Number.isFinite(parsedSort) && sortVal !== "" ? parsedSort : idx + 1;

    if (!map.has(code)) {
      map.set(code, { name, order });
    }
  });

  return map;
}

function formatMonthLabel(kyStr) {
  const clean = String(kyStr || "").trim();
  const ymMatch = clean.match(/^(\d{4})[-/](\d{1,2})$/);
  if (ymMatch) {
    const year = ymMatch[1];
    const month = String(ymMatch[2]).padStart(2, "0");
    return "THÁNG " + month + "/" + year;
  }
  const myMatch = clean.match(/^(\d{1,2})[-/](\d{4})$/);
  if (myMatch) {
    const month = String(myMatch[1]).padStart(2, "0");
    const year = myMatch[2];
    return "THÁNG " + month + "/" + year;
  }
  return "THÁNG " + clean;
}

function promptTextSafe(title, message, fallbackValue) {
  try {
    const ui = SpreadsheetApp.getUi();
    const res = ui.prompt(title, message, ui.ButtonSet.OK_CANCEL);
    if (res.getSelectedButton() !== ui.Button.OK) {
      return null;
    }
    return res.getResponseText();
  } catch (err) {
    console.log(
      "Không có ngữ cảnh UI, dùng mặc định [" + title + "]: " + fallbackValue,
    );
    return fallbackValue;
  }
}

function showMessageSafe(message) {
  try {
    const ui = SpreadsheetApp.getUi();
    ui.alert("Thông báo", message, ui.ButtonSet.OK);
  } catch (err) {
    console.log(message);
  }
}

function getReportConfigMap_(ss) {
  const cfgSheet = ss.getSheetByName("CONFIG");
  const map = new Map();
  if (!cfgSheet || cfgSheet.getLastRow() < 2) return map;

  const vals = cfgSheet
    .getRange(2, 1, cfgSheet.getLastRow() - 1, 2)
    .getValues();
  for (const [k, v] of vals) {
    const key = String(k || "")
      .trim()
      .toUpperCase();
    if (key) {
      map.set(key, String(v ?? "").trim());
    }
  }
  return map;
}

function toRoman(num) {
  const map = [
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
  for (const [val, sym] of map) {
    while (n >= val) {
      res += sym;
      n -= val;
    }
  }
  return res;
}
// ```[cite: 25]

// Nếu bạn muốn đơn giá bình quân làm tròn thành số nguyên (`#,##0`) thay vì giữ 2 số lẻ thập phân (`#,##0.##`), đổi dòng `.setNumberFormat("#,##0.##")` ở cột `5` thành `.setNumberFormat("#,##0")`[cite: 25].
