const SPREADSHEET_ID = "1CDADEmJQ--k1lGYtt-xXsC4bIUdb7Df_LGpj5AkLMX0";

const SHEET_NAMES = {
  ITEMS: "DM_HANG_HOA",
  CONVERSION: "DM_QUY_DOI",
  TRANSACTION: "NHAT_KY_BAO_NHAN",
  VENDOR: "NGUOI_BAN"
};

function getTargetSpreadsheet() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function doGet() {
  return HtmlService.createHtmlOutputFromFile("index")
    .setTitle("Báo Hàng & Nhận Hàng")
    .addMetaTag("viewport", "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function round4(num) {
  const n = Number(num);
  return isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

function normalizeDateISO(rawDate) {
  if (!rawDate) return "";
  if (rawDate instanceof Date) {
    return Utilities.formatDate(rawDate, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  const s = String(rawDate).trim();
  if (!s) return "";
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  return s;
}

function getDefaultDateISO(rawDate) {
  const norm = normalizeDateISO(rawDate);
  if (norm) return norm;
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
}

function toBool(val) {
  return val === true || String(val).trim().toLowerCase() === "true";
}

function normalizeMode(rawMode) {
  const s = String(rawMode || "").trim().toLowerCase();
  if (!s) return "order";
  if (s.includes("nhận hàng") || s.includes("nhan hang") || s === "receive") {
    return "receive";
  }
  return "order";
}

function getHeaderMap(sheet) {
  const lastCol = sheet.getLastColumn();
  const headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  const map = {};
  headers.forEach((h, idx) => {
    const key = String(h || "").trim();
    if (key) map[key] = idx;
  });
  return map;
}

function getDailyOrderReceiveData(targetDate) {
  const ss = getTargetSpreadsheet();
  const dateStr = getDefaultDateISO(targetDate);

  const itemSheet = ss.getSheetByName(SHEET_NAMES.ITEMS);
  const convSheet = ss.getSheetByName(SHEET_NAMES.CONVERSION);
  const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTION);
  const vendorSheet = ss.getSheetByName(SHEET_NAMES.VENDOR);

  if (!itemSheet) {
    return { ok: false, error: "Không tìm thấy sheet DM_HANG_HOA." };
  }

  const itemMap = getHeaderMap(itemSheet);
  const itemRows = itemSheet.getLastRow() > 1
    ? itemSheet.getRange(2, 1, itemSheet.getLastRow() - 1, itemSheet.getLastColumn()).getValues()
    : [];

  const convByCode = {};
  if (convSheet && convSheet.getLastRow() > 1) {
    const convMap = getHeaderMap(convSheet);
    const convRows = convSheet.getRange(2, 1, convSheet.getLastRow() - 1, convSheet.getLastColumn()).getValues();
    for (const r of convRows) {
      const code = String(r[convMap["Ma_Hang"]] ?? "").trim();
      const label = String(r[convMap["Ten_DVT"]] ?? "").trim();
      const factor = round4(r[convMap["He_So"]]);
      const isDefault = toBool(r[convMap["Mac_Dinh"]]);
      if (!code || !label || factor <= 0) continue;
      if (!convByCode[code]) convByCode[code] = [];
      convByCode[code].push({ label, factor, isBase: false, isDefault });
    }
  }

  const orderedOnDateByCode = {};
  const receivedForOrderDateByCode = {};
  const receivedOnDateByCode = {};
  const receivedValueOnDateByCode = {};
  const cumOrderedUpToDateByCode = {};
  const cumReceivedUpToDateByCode = {};
  const latestPriceByCode = {};

  if (txSheet && txSheet.getLastRow() > 1) {
    const txMap = getHeaderMap(txSheet);
    const hasOrderRefCol = typeof txMap["Ngay_Bao"] === "number";
    const hasPriceCol = typeof txMap["Don_Gia"] === "number";
    const hasTotalCol = typeof txMap["Thanh_Tien"] === "number";
    const hasQtyCol = typeof txMap["SL_Nhap"] === "number";
    const txRows = txSheet.getRange(2, 1, txSheet.getLastRow() - 1, txSheet.getLastColumn()).getValues();

    for (const r of txRows) {
      const rowDate = normalizeDateISO(r[txMap["Ngay"]]);
      if (!rowDate) continue;
      const code = String(r[txMap["Ma_Hang"]] ?? "").trim();
      if (!code) continue;

      const mode = normalizeMode(r[txMap["Loai"]]);
      const slQuyDoi = round4(r[txMap["SL_Quy_Doi"]]);
      if (slQuyDoi <= 0) continue;

      if (mode === "order") {
        if (rowDate === dateStr) {
          orderedOnDateByCode[code] = round4((orderedOnDateByCode[code] || 0) + slQuyDoi);
        }
        if (rowDate <= dateStr) {
          cumOrderedUpToDateByCode[code] = round4((cumOrderedUpToDateByCode[code] || 0) + slQuyDoi);
        }
      } else {
        const rawPrice = hasPriceCol ? Number(r[txMap["Don_Gia"]]) : 0;
        if (isFinite(rawPrice) && rawPrice > 0) {
          latestPriceByCode[code] = round4(rawPrice);
        }

        if (rowDate === dateStr) {
          receivedOnDateByCode[code] = round4((receivedOnDateByCode[code] || 0) + slQuyDoi);

          const rawQty = hasQtyCol ? Number(r[txMap["SL_Nhap"]]) : 0;
          const rawTotal = hasTotalCol ? Number(r[txMap["Thanh_Tien"]]) : 0;
          const lineVal = isFinite(rawTotal) && rawTotal > 0
            ? rawTotal
            : (isFinite(rawQty) && rawQty > 0 && isFinite(rawPrice) && rawPrice > 0
              ? rawQty * rawPrice
              : 0);

          if (lineVal > 0) {
            receivedValueOnDateByCode[code] = round4(
              (receivedValueOnDateByCode[code] || 0) + lineVal
            );
          }
        }

        if (rowDate <= dateStr) {
          cumReceivedUpToDateByCode[code] = round4((cumReceivedUpToDateByCode[code] || 0) + slQuyDoi);
        }

        const refOrderDate = hasOrderRefCol ? normalizeDateISO(r[txMap["Ngay_Bao"]]) : "";
        if (refOrderDate) {
          if (refOrderDate === dateStr && rowDate >= dateStr) {
            receivedForOrderDateByCode[code] = round4(
              (receivedForOrderDateByCode[code] || 0) + slQuyDoi
            );
          }
        } else if (rowDate === dateStr) {
          receivedForOrderDateByCode[code] = round4(
            (receivedForOrderDateByCode[code] || 0) + slQuyDoi
          );
        }
      }
    }
  }

  const items = [];
  const deptSet = new Set();

  for (const r of itemRows) {
    const code = String(r[itemMap["Ma_Hang"]] ?? "").trim();
    const name = String(r[itemMap["Ten_Hang"]] ?? "").trim();
    if (!code || !name) continue;

    const activeRaw = r[itemMap["Trang_Thai"]];
    if (activeRaw !== "" && activeRaw !== null && !toBool(activeRaw)) continue;

    const category = String(r[itemMap["Nhom_Chi_Phi"]] ?? "").trim();
    const department = String(r[itemMap["Bo_Phan"]] ?? "").trim();
    const baseUnit = String(r[itemMap["DVT_Chuan"]] ?? "").trim();
    const sortOrder = Number(r[itemMap["Thu_Tu"]]);

    if (department) deptSet.add(department);

    const extraUnits = convByCode[code] || [];
    const units = [{ label: baseUnit, factor: 1, isBase: true }, ...extraUnits];

    const orderedBaseQty = round4(orderedOnDateByCode[code] || 0);
    const receivedForSelectedOrder = round4(receivedForOrderDateByCode[code] || 0);
    const receivedOnSelectedDate = round4(receivedOnDateByCode[code] || 0);
    const receivedBaseQty = round4(Math.max(receivedForSelectedOrder, receivedOnSelectedDate));
    const receivedValue = round4(receivedValueOnDateByCode[code] || 0);
    const pendingOrderQty = round4(
      Math.max(0, (cumOrderedUpToDateByCode[code] || 0) - (cumReceivedUpToDateByCode[code] || 0))
    );
    const lastUnitPrice = round4(latestPriceByCode[code] || 0);

    items.push({
      code,
      name,
      category,
      department,
      baseUnit,
      units,
      orderedBaseQty,
      receivedBaseQty,
      receivedValue,
      pendingOrderQty,
      lastUnitPrice,
      _sort: isFinite(sortOrder) ? sortOrder : 999
    });
  }

  items.sort((a, b) => a._sort - b._sort || a.code.localeCompare(b.code));
  const cleanItems = items.map(({ _sort, ...rest }) => rest);

  const vendorsRaw = [];
  if (vendorSheet && vendorSheet.getLastRow() > 1) {
    const vMap = getHeaderMap(vendorSheet);
    const vRows = vendorSheet
      .getRange(2, 1, vendorSheet.getLastRow() - 1, vendorSheet.getLastColumn())
      .getValues();

    for (const r of vRows) {
      const name = String(r[vMap["Ten_NCC"]] ?? "").trim();
      if (!name) continue;

      if (typeof vMap["Trang_Thai"] === "number") {
        const activeVendorRaw = r[vMap["Trang_Thai"]];
        if (!toBool(activeVendorRaw)) continue;
      }

      const code = String(r[vMap["Ma_NCC"]] ?? "").trim();
      const group = String(r[vMap["Nhom_NCC"]] ?? "").trim();
      const dept = String(r[vMap["Bo_Phan"]] ?? "").trim();
      const sortOrder = Number(r[vMap["Thu_Tu"]]);
      const note = String(r[vMap["Ghi_Chu"]] ?? "").trim();
      const taxOrId = String(r[vMap["MST_CCCD"]] ?? "").trim();
      const address = String(r[vMap["Dia_Chi"]] ?? "").trim();
      const phone = String(r[vMap["Dien_Thoai"]] ?? "").trim();

      vendorsRaw.push({
        code,
        name,
        group,
        department: dept,
        note,
        taxOrId,
        address,
        phone,
        _sort: isFinite(sortOrder) ? sortOrder : 999
      });
    }
  }

  vendorsRaw.sort((a, b) => a._sort - b._sort || a.name.localeCompare(b.name, "vi"));
  const vendors = vendorsRaw.map(({ _sort, ...rest }) => rest);
  const suppliers = Array.from(new Set(vendors.map((v) => v.name)));

  return {
    ok: true,
    date: dateStr,
    departments: Array.from(deptSet),
    items: cleanItems,
    vendors,
    suppliers
  };
}

function submitOrderReceiveBatch(payload) {
  if (!payload || typeof payload !== "object") {
    return { success: false, message: "Dữ liệu gửi lên không hợp lệ." };
  }

  const staffName = String(payload.staffName || "").trim();
  if (!staffName) {
    return { success: false, message: "Thiếu tên người thực hiện." };
  }

  const dateStr = getDefaultDateISO(payload.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { success: false, message: "Ngày giao dịch không đúng định dạng YYYY-MM-DD." };
  }

  const entries = Array.isArray(payload.entries) ? payload.entries : [];
  if (entries.length === 0) {
    return { success: false, message: "Không có mặt hàng nào để lưu." };
  }

  const ss = getTargetSpreadsheet();
  const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTION);
  if (!txSheet) {
    return { success: false, message: "Không tìm thấy sheet NHAT_KY_BAO_NHAN." };
  }

  const vendorSheet = ss.getSheetByName(SHEET_NAMES.VENDOR);
  const allowedSuppliers = new Set();
  const codeBySupplierName = new Map();

  if (vendorSheet && vendorSheet.getLastRow() > 1) {
    const vMap = getHeaderMap(vendorSheet);
    const vRows = vendorSheet
      .getRange(2, 1, vendorSheet.getLastRow() - 1, vendorSheet.getLastColumn())
      .getValues();
    for (const r of vRows) {
      const name = String(r[vMap["Ten_NCC"]] ?? "").trim();
      if (!name) continue;
      if (typeof vMap["Trang_Thai"] === "number" && !toBool(r[vMap["Trang_Thai"]])) {
        continue;
      }
      const vendorCode = String(r[vMap["Ma_NCC"]] ?? "").trim();
      allowedSuppliers.add(name);
      if (vendorCode && !codeBySupplierName.has(name)) {
        codeBySupplierName.set(name, vendorCode);
      }
    }
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const now = new Date();
    const txMap = getHeaderMap(txSheet);
    const totalCols = Math.max(txSheet.getLastColumn(), 14);
    const priceColIdx = typeof txMap["Don_Gia"] === "number" ? txMap["Don_Gia"] : 11;
    const lineTotalColIdx = typeof txMap["Thanh_Tien"] === "number" ? txMap["Thanh_Tien"] : 12;
    const supplierColIdx = typeof txMap["Nguoi_Ban"] === "number" ? txMap["Nguoi_Ban"] : 13;
    const orderRefColIdx = typeof txMap["Ngay_Bao"] === "number" ? txMap["Ngay_Bao"] : -1;

    const rawSupplier = String(payload.supplierName || "").trim();
    const rawSupplierCode = String(payload.supplierCode || "").trim();
    const isValidSupplier = allowedSuppliers.size === 0 || allowedSuppliers.has(rawSupplier);
    const supplierName = isValidSupplier ? rawSupplier : "";
    const supplierCode = isValidSupplier
      ? (codeBySupplierName.get(rawSupplier) || rawSupplierCode)
      : "";

    const rowsToAppend = [];

    for (const entry of entries) {
      const code = String(entry.code || "").trim();
      if (!code) continue;

      const mode = normalizeMode(entry.mode || payload.mode);
      if (mode === "receive" && allowedSuppliers.size > 0 && !supplierName) {
        return {
          success: false,
          message: "Người bán / Nhà cung cấp không hợp lệ hoặc chưa được chọn từ danh sách NGUOI_BAN."
        };
      }

      const qty = round4(entry.qty);
      const factor = Math.max(round4(entry.factor || 1), 0.0001);
      const slQuyDoi = round4(qty * factor);
      if (slQuyDoi <= 0) continue;

      const unitPrice = mode === "receive" ? Math.max(round4(entry.unitPrice || 0), 0) : 0;
      const lineTotal = mode === "receive" ? round4(qty * unitPrice) : 0;

      const loaiLabel = mode === "receive" ? "Nhận Hàng" : "Báo Hàng";
      const row = new Array(totalCols).fill("");
      row[0] = now;
      row[1] = dateStr;
      row[2] = loaiLabel;
      row[3] = code;
      row[4] = String(entry.name || "").trim();
      row[5] = String(entry.department || payload.departmentScope || "").trim();
      row[6] = staffName;
      row[7] = qty;
      row[8] = String(entry.unitLabel || entry.baseUnit || "").trim();
      row[9] = factor;
      row[10] = slQuyDoi;

      if (mode === "receive") {
        if (priceColIdx >= 0 && unitPrice > 0) {
          row[priceColIdx] = unitPrice;
        }
        if (lineTotalColIdx >= 0 && lineTotal > 0) {
          row[lineTotalColIdx] = lineTotal;
        }
        if (supplierColIdx >= 0) {
          row[supplierColIdx] = supplierCode;
        }
        if (orderRefColIdx >= 0) {
          const refDate = normalizeDateISO(entry.orderDate || payload.orderDate) || dateStr;
          row[orderRefColIdx] = refDate;
        }
      }

      rowsToAppend.push(row);
    }

    if (rowsToAppend.length === 0) {
      return { success: false, message: "Số lượng nhập hợp lệ bằng 0." };
    }

    const startRow = txSheet.getLastRow() + 1;
    txSheet.getRange(startRow, 1, rowsToAppend.length, totalCols).setValues(rowsToAppend);

    return {
      success: true,
      date: dateStr,
      savedCount: rowsToAppend.length,
      supplierCode,
      supplierName
    };
  } finally {
    lock.releaseLock();
  }
}
