const PO_CONFIG = {
  txSheetName: "NHAT_KY_BAO_NHAN",
  txTableName: "Transaction",
  vendorSheetName: "NGUOI_BAN",
  targetSheetName: "Đặt Hàng",
  startRow: 7,
  startCol: 2, // Cột B
  numberFormat: "#,##0",
  modes: {
    ORDER: {
      key: "ORDER",
      txTypeFilter: "Báo Hàng",
      title: "ĐƠN ĐẶT HÀNG",
      includePrice: false,
      columnHeaders: [
        "STT",
        "Tên Hàng",
        "SL Báo",
        "ĐVT",
        "SL Nhận",
        "ĐVT Nhận",
        "Ghi Chú",
      ],
      footer: {
        enabled: true,
        gapRows: 1,
        showTotal: false,
        signLeft: "",
        signRight: "NHÀ HÀNG AN ĐÔNG",
      },
    },
    RECEIVE: {
      key: "RECEIVE",
      txTypeFilter: "Nhận Hàng",
      title: "BIÊN BẢN GIAO NHẬN HÀNG HÓA",
      includePrice: true,
      columnHeaders: [
        "STT",
        "Tên Hàng",
        "Số lượng",
        "ĐVT",
        "Đơn Giá",
        "Thành Tiền",
        "Ghi Chú",
      ],
      footer: {
        enabled: true,
        gapRows: 1,
        showTotal: true,
        totalLabel: "TỔNG CỘNG",
        signLeft: "NGƯỜI GIAO / NCC",
        signRight: "NGƯỜI NHẬN / BẾP",
      },
    },
  },
  headerCells: {
    title: "B2",
    vendor: "B3",
    phone: "F3",
    orderDate: "B4",
    deliveryDate: "F4",
  },
};

/**
 * Tạo phiếu Đặt Hàng hoặc Giao Nhận động theo ngày input và mã/tên nhà cung cấp.
 * @param {string|Date} inputDate - Ngày input (VD: "2026-12-14", "12/14/2026" hoặc Date)
 * @param {string} vendorCodeOrName - Mã NCC (Ma_NCC) hoặc tên NCC (Ten_NCC / Nguoi_Ban)
 * @param {"ORDER"|"RECEIVE"} modeKey - "ORDER" (Đặt Hàng) hoặc "RECEIVE" (Giao Nhận)
 */
function taoPhieuNhapHangDong(inputDate, vendorCodeOrName, modeKey) {
  const mode = PO_CONFIG.modes[String(modeKey || "ORDER").toUpperCase()];
  if (!mode) {
    throw new Error(
      `Trạng thái không hợp lệ: ${modeKey}. Chỉ hỗ trợ ORDER hoặc RECEIVE.`,
    );
  }

  const deliveryDateStr = normalizePoDate_(inputDate);
  const orderDateStr = shiftPoDateDays_(deliveryDateStr, -1);
  if (!deliveryDateStr || !orderDateStr) {
    throw new Error("Ngày input không hợp lệ.");
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const txSheet = ss.getSheetByName(PO_CONFIG.txSheetName);
  if (!txSheet) {
    throw new Error(`Không tìm thấy sheet: ${PO_CONFIG.txSheetName}`);
  }

  const outSheet = ss.getSheetByName(PO_CONFIG.targetSheetName);
  if (!outSheet) {
    throw new Error(`Không tìm thấy sheet đích: ${PO_CONFIG.targetSheetName}`);
  }

  const vendorInfo = resolveVendorInfo_(ss, vendorCodeOrName);
  if (!vendorInfo.displayName && !vendorInfo.rawKey) {
    throw new Error("Cần truyền Nhà cung cấp (Ma_NCC hoặc Ten_NCC).");
  }

  // Cập nhật tiêu đề động, thông tin NCC + điện thoại, ngày đặt (input - 1, yyyy-mm-dd), ngày giao (input)
  outSheet.getRange(PO_CONFIG.headerCells.title).setValue(mode.title);
  outSheet
    .getRange(PO_CONFIG.headerCells.vendor)
    .setValue(`Nhà cung cấp: ${vendorInfo.displayName}`);
  outSheet
    .getRange(PO_CONFIG.headerCells.phone)
    .setValue(
      vendorInfo.phone ? `Điện thoại: ${vendorInfo.phone}` : "Điện thoại:",
    );
  outSheet
    .getRange(PO_CONFIG.headerCells.orderDate)
    .setValue(`Ngày đặt hàng: ${orderDateStr}`);
  outSheet
    .getRange(PO_CONFIG.headerCells.deliveryDate)
    .setValue(`Ngày giao hàng: ${deliveryDateStr}`);

  const rowsData = extractPoRows_(txSheet, deliveryDateStr, vendorInfo, mode);
  const numCols = 7; // STT | Tên Hàng | SL Báo (Số lượng) | ĐVT | SL Nhận (Đơn Giá) | ĐVT Nhận (Thành Tiền) | Ghi Chú
  const startRow = PO_CONFIG.startRow;
  const startCol = PO_CONFIG.startCol;

  // Cập nhật tiêu đề cột động tại dòng ngay trên vùng dữ liệu (dòng 6)
  if (
    Array.isArray(mode.columnHeaders) &&
    mode.columnHeaders.length === numCols &&
    startRow > 1
  ) {
    outSheet
      .getRange(startRow - 1, startCol, 1, numCols)
      .setValues([mode.columnHeaders]);
  }

  // Dọn vùng dữ liệu cũ (mở rộng thêm 1 cột để xóa sạch cột I còn sót từ bản 8 cột cũ)
  const maxClearRows = Math.max(outSheet.getMaxRows() - startRow + 1, 1);
  const clearRange = outSheet.getRange(
    startRow,
    startCol,
    maxClearRows,
    numCols + 1,
  );
  clearRange.breakApart();
  clearRange.clearContent();
  clearRange.setBorder(false, false, false, false, false, false);
  clearRange.setFontWeight("normal");
  clearRange.setFontStyle("normal");
  clearRange.setHorizontalAlignment(null);
  clearRange.setVerticalAlignment("middle");

  if (rowsData.length === 0) {
    outSheet
      .getRange(startRow, startCol, 1, numCols)
      .setValues([["", "Chưa có dữ liệu", "", "", "", "", ""]]);
    return { count: 0, lastRow: startRow, mode: mode.key };
  }

  outSheet
    .getRange(startRow, startCol, rowsData.length, numCols)
    .setValues(rowsData);

  const dataRange = outSheet.getRange(
    startRow,
    startCol,
    rowsData.length,
    numCols,
  );
  dataRange.setBorder(true, true, true, true, true, true);

  // Áp dụng căn lề chuẩn cho từng cột
  outSheet
    .getRange(startRow, startCol + 0, rowsData.length, 1)
    .setHorizontalAlignment("right"); // STT
  outSheet
    .getRange(startRow, startCol + 1, rowsData.length, 1)
    .setHorizontalAlignment("left"); // Tên Hàng
  outSheet
    .getRange(startRow, startCol + 2, rowsData.length, 1)
    .setHorizontalAlignment("right"); // SL Báo / Số lượng
  outSheet
    .getRange(startRow, startCol + 3, rowsData.length, 1)
    .setHorizontalAlignment("left"); // ĐVT
  outSheet
    .getRange(startRow, startCol + 4, rowsData.length, 1)
    .setHorizontalAlignment("right"); // SL Nhận / Đơn Giá
  outSheet
    .getRange(startRow, startCol + 5, rowsData.length, 1)
    .setHorizontalAlignment(mode.includePrice ? "right" : "left"); // ĐVT Nhận (left) / Thành Tiền (right)
  outSheet
    .getRange(startRow, startCol + 6, rowsData.length, 1)
    .setHorizontalAlignment("left"); // Ghi Chú

  if (mode.includePrice) {
    const numFmt = PO_CONFIG.numberFormat || "#,##0";
    outSheet
      .getRange(startRow, startCol + 4, rowsData.length, 1)
      .setNumberFormat(numFmt); // Đơn Giá
    outSheet
      .getRange(startRow, startCol + 5, rowsData.length, 1)
      .setNumberFormat(numFmt); // Thành Tiền
  }

  const lastDataRow = startRow + rowsData.length - 1;
  if (mode.footer && mode.footer.enabled) {
    renderPoFooter_(
      outSheet,
      startRow,
      lastDataRow,
      startCol,
      numCols,
      mode.footer,
    );
  }

  return { count: rowsData.length, lastRow: lastDataRow, mode: mode.key };
}

function taoDonDatHangDong(inputDate, vendorCodeOrName) {
  return taoPhieuNhapHangDong(inputDate, vendorCodeOrName, "ORDER");
}

function taoBienBanNhanHangDong(inputDate, vendorCodeOrName) {
  return taoPhieuNhapHangDong(inputDate, vendorCodeOrName, "RECEIVE");
}

function resolveVendorInfo_(ss, inputVal) {
  const raw = String(inputVal ?? "").trim();
  const normRaw = normalizePoText_(raw);
  const matchKeys = new Set(normRaw ? [normRaw] : []);
  let displayName = raw;
  let phone = "";

  const vSheet = ss.getSheetByName(PO_CONFIG.vendorSheetName);
  if (vSheet && vSheet.getLastRow() >= 2 && normRaw) {
    const vals = vSheet
      .getRange(1, 1, vSheet.getLastRow(), vSheet.getLastColumn())
      .getValues();
    const headers = vals[0].map((h) => String(h || "").trim());
    const idxCode =
      headers.indexOf("Ma_NCC") >= 0
        ? headers.indexOf("Ma_NCC")
        : headers.indexOf("Ma_Nguoi_Ban");
    const idxName =
      headers.indexOf("Ten_NCC") >= 0
        ? headers.indexOf("Ten_NCC")
        : headers.indexOf("Nguoi_Ban");
    const idxPhone =
      headers.indexOf("Dien_Thoai") >= 0
        ? headers.indexOf("Dien_Thoai")
        : headers.indexOf("SDT");

    for (let r = 1; r < vals.length; r++) {
      const codeVal = idxCode >= 0 ? String(vals[r][idxCode] || "").trim() : "";
      const nameVal = idxName >= 0 ? String(vals[r][idxName] || "").trim() : "";
      const phoneVal =
        idxPhone >= 0 ? String(vals[r][idxPhone] || "").trim() : "";
      const normCode = normalizePoText_(codeVal);
      const normName = normalizePoText_(nameVal);

      if (normRaw === normCode || normRaw === normName) {
        if (nameVal) displayName = nameVal;
        if (phoneVal) phone = phoneVal;
        if (normCode) matchKeys.add(normCode);
        if (normName) matchKeys.add(normName);
        break;
      }
    }
  }

  return { rawKey: normRaw, matchKeys, displayName, phone };
}

function extractPoRows_(sheet, targetDateStr, vendorInfo, mode) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2) return [];

  const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  let headerIdx = 0;

  const tables = typeof sheet.getTables === "function" ? sheet.getTables() : [];
  const txTable = tables.find(
    (t) => t.getTitle && t.getTitle() === PO_CONFIG.txTableName,
  );
  if (txTable) {
    headerIdx = Math.max(txTable.getRange().getRow() - 1, 0);
  } else {
    for (let i = 0; i < Math.min(values.length, 10); i++) {
      const norm = values[i].map((c) => String(c || "").trim());
      if (
        norm.includes("Ngay") &&
        (norm.includes("Nguoi_Ban") || norm.includes("Ma_NCC"))
      ) {
        headerIdx = i;
        break;
      }
    }
  }

  const headers = values[headerIdx].map((h) => String(h || "").trim());
  const col = (name) => headers.indexOf(name);

  const idxNgay = col("Ngay");
  const idxLoai = col("Loai_Giao_Dich");
  const idxMa = col("Ma_Hang");
  const idxTen = col("Ten_Hang");
  const idxSl = col("SL_Nhap");
  const idxDvt = col("DVT_Nhap");
  const idxDonGia = col("Don_Gia");
  const idxThanhTien = col("Thanh_Tien");
  const idxNguoiBan = col("Nguoi_Ban");
  const idxMaNcc = col("Ma_NCC");
  const idxGhiChu = col("Ghi_Chu");

  const result = [];
  let stt = 1;

  for (let r = headerIdx + 1; r < values.length; r++) {
    const row = values[r];
    const maHang = idxMa >= 0 ? String(row[idxMa] || "").trim() : "";
    const tenHang = idxTen >= 0 ? String(row[idxTen] || "").trim() : "";
    if (!maHang && !tenHang) continue;

    const rowDateStr = idxNgay >= 0 ? normalizePoDate_(row[idxNgay]) : "";
    const rowVendorName =
      idxNguoiBan >= 0 ? normalizePoText_(row[idxNguoiBan]) : "";
    const rowVendorCode = idxMaNcc >= 0 ? normalizePoText_(row[idxMaNcc]) : "";
    const rowType = idxLoai >= 0 ? String(row[idxLoai] || "").trim() : "";

    if (rowDateStr !== targetDateStr) continue;
    const vendorMatched =
      (rowVendorCode && vendorInfo.matchKeys.has(rowVendorCode)) ||
      (rowVendorName && vendorInfo.matchKeys.has(rowVendorName));
    if (!vendorMatched) continue;
    if (mode.txTypeFilter && rowType !== mode.txTypeFilter) continue;

    const sl =
      idxSl >= 0 && isFinite(Number(row[idxSl])) ? Number(row[idxSl]) : 0;
    const dvt = idxDvt >= 0 ? String(row[idxDvt] || "").trim() : "";

    let donGia = "";
    let thanhTien = "";
    if (mode.includePrice) {
      donGia =
        idxDonGia >= 0 &&
        isFinite(Number(row[idxDonGia])) &&
        row[idxDonGia] !== ""
          ? Number(row[idxDonGia])
          : "";
      thanhTien =
        idxThanhTien >= 0 &&
        isFinite(Number(row[idxThanhTien])) &&
        row[idxThanhTien] !== ""
          ? Number(row[idxThanhTien])
          : typeof donGia === "number"
            ? sl * donGia
            : "";
    }

    const ghiChu = idxGhiChu >= 0 ? String(row[idxGhiChu] || "").trim() : "";
    result.push([stt++, tenHang, sl, dvt, donGia, thanhTien, ghiChu]);
  }

  return result;
}

function renderPoFooter_(
  sheet,
  startDataRow,
  lastDataRow,
  startCol,
  numCols,
  cfg,
) {
  const halfWidth = Math.floor(numCols / 2);
  const rightStartCol = startCol + halfWidth;
  const rightWidth = numCols - halfWidth;

  if (cfg.showTotal) {
    const currentRow = lastDataRow + (cfg.gapRows || 1) + 1;
    const totalRange = sheet.getRange(currentRow, startCol, 1, numCols);
    totalRange
      .setFontWeight("normal")
      .setBorder(true, true, true, true, false, false)
      .setFontWeight("bold")
      .setVerticalAlignment("middle");

    sheet
      .getRange(currentRow, startCol)
      .setValue(cfg.totalLabel || "TỔNG CỘNG");

    const amountCol = startCol + 5; // Cột Thành Tiền trong bảng 7 cột (B:H)
    const amountColLetter = poColToLetter_(amountCol);
    sheet
      .getRange(currentRow, amountCol)
      .setFormula(
        `=SUM(${amountColLetter}${startDataRow}:${amountColLetter}${lastDataRow})`,
      )
      .setNumberFormat(PO_CONFIG.numberFormat || "#,##0")
      .setFontWeight("bold");

    const signRow = currentRow + 2;
    if (halfWidth > 0 && rightWidth > 0) {
      const leftRange = sheet.getRange(signRow, startCol, 1, halfWidth);
      leftRange
        .breakApart()
        .setFontWeight("normal")
        .merge()
        .setValue(cfg.signLeft || "")
        .setFontWeight("bold")
        .setHorizontalAlignment("center")
        .setVerticalAlignment("middle");

      const rightRange = sheet.getRange(signRow, rightStartCol, 1, rightWidth);
      rightRange
        .breakApart()
        .setFontWeight("normal")
        .merge()
        .setValue(cfg.signRight || "")
        .setFontWeight("bold")
        .setHorizontalAlignment("center")
        .setVerticalAlignment("middle");
    }
    return;
  }

  // Trạng thái Đặt Hàng: không dòng tổng cộng, đặt chân trang ở bên phải
  const orderSignRow = lastDataRow + (cfg.gapRows || 1) + 2;
  if (rightWidth > 0 && cfg.signRight) {
    const rightOnlyRange = sheet.getRange(
      orderSignRow,
      rightStartCol,
      1,
      rightWidth,
    );
    rightOnlyRange
      .breakApart()
      .setFontWeight("normal")
      .merge()
      .setValue(cfg.signRight)
      .setFontWeight("bold")
      .setHorizontalAlignment("center")
      .setVerticalAlignment("middle");
  }
}

function shiftPoDateDays_(isoDateStr, offsetDays) {
  const m = String(isoDateStr || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const dt = new Date(
    Date.UTC(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]) + Number(offsetDays || 0),
    ),
  );
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${mo}-${d}`;
}

function normalizePoText_(v) {
  return String(v ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function normalizePoDate_(v) {
  if (!v) return "";
  if (Object.prototype.toString.call(v) === "[object Date]" && !isNaN(v)) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, "0");
    const d = String(v.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (m) {
    const d = String(m[1]).padStart(2, "0");
    const mo = String(m[2]).padStart(2, "0");
    let y = m[3] || String(new Date().getFullYear());
    if (y.length === 2) y = `20${y}`;
    return `${y}-${mo}-${d}`;
  }
  return s;
}

function poColToLetter_(col) {
  let letter = "";
  let c = col;
  while (c > 0) {
    const rem = (c - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    c = (c - rem - 1) / 26;
  }
  return letter;
}
