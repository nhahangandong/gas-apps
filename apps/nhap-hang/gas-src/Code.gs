const SPREADSHEET_ID = "1CDADEmJQ--k1lGYtt-xXsC4bIUdb7Df_LGpj5AkLMX0";

const SHEET_NAMES = {
  ITEMS: "DM_HANG_HOA",
  CONVERSION: "DM_QUY_DOI",
  TRANSACTION: "NHAT_KY_BAO_NHAN",
  VENDOR: "NGUOI_BAN",
  DIM_DEPT: "Dim_Bo_Phan",
  DIM_COST_GROUP: "Dim_Nhom_Chi_Phi",
};

function getTargetSpreadsheet() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function doGet() {
  return HtmlService.createHtmlOutputFromFile("index")
    .setTitle("Báo Hàng & Nhận Hàng")
    .addMetaTag(
      "viewport",
      "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no",
    )
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function round4(num) {
  const n = Number(num);
  return isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

function normalizeDateISO(rawDate) {
  if (!rawDate) return "";
  if (rawDate instanceof Date) {
    return Utilities.formatDate(
      rawDate,
      Session.getScriptTimeZone(),
      "yyyy-MM-dd",
    );
  }
  const s = String(rawDate).trim();
  if (!s) return "";
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(
      parsed,
      Session.getScriptTimeZone(),
      "yyyy-MM-dd",
    );
  }
  return s;
}

function getDefaultDateISO(rawDate) {
  const norm = normalizeDateISO(rawDate);
  if (norm) return norm;
  return Utilities.formatDate(
    new Date(),
    Session.getScriptTimeZone(),
    "yyyy-MM-dd",
  );
}

function getPeriodYMFromDateISO(dateStr) {
  const m = String(dateStr || "").match(/^(\d{4}-\d{2})/);
  return m
    ? m[1]
    : Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM");
}

function normalizeDeptCode(rawDept) {
  const s = String(rawDept || "")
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

function toBool(val) {
  return val === true || String(val).trim().toLowerCase() === "true";
}

function normalizeMode(rawMode) {
  const s = String(rawMode || "")
    .trim()
    .toLowerCase();
  if (!s) return "order";
  if (s.includes("điều chỉnh") || s.includes("dieu chinh") || s === "adjust") {
    return "adjust";
  }
  if (s.includes("nhận hàng") || s.includes("nhan hang") || s === "receive") {
    return "receive";
  }
  return "order";
}

function getHeaderMap(sheet) {
  const lastCol = sheet.getLastColumn();
  const headers =
    lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  const map = {};
  headers.forEach((h, idx) => {
    const key = String(h || "").trim();
    if (key) map[key] = idx;
  });
  return map;
}

function getItemGroupColIdx_(itemMap) {
  if (!itemMap) return undefined;
  if (typeof itemMap["Nhom_Hang"] === "number") return itemMap["Nhom_Hang"];
  if (typeof itemMap["Nhom_Chi_Phi"] === "number")
    return itemMap["Nhom_Chi_Phi"];
  return undefined;
}

function addToBucket_(mapObj, key, val) {
  if (!key) return;
  mapObj[key] = round4((mapObj[key] || 0) + round4(val));
}

function getDailyOrderReceiveData(targetDate) {
  const ss = getTargetSpreadsheet();
  const dateStr = getDefaultDateISO(targetDate);
  const activeMonth = getPeriodYMFromDateISO(dateStr);

  const itemSheet = ss.getSheetByName(SHEET_NAMES.ITEMS);
  const convSheet = ss.getSheetByName(SHEET_NAMES.CONVERSION);
  const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTION);
  const vendorSheet = ss.getSheetByName(SHEET_NAMES.VENDOR);
  const deptSheet = ss.getSheetByName(SHEET_NAMES.DIM_DEPT);
  const costGroupSheet = ss.getSheetByName(SHEET_NAMES.DIM_COST_GROUP);

  if (!itemSheet) {
    return { ok: false, error: "Không tìm thấy sheet DM_HANG_HOA." };
  }

  const departments = [];
  const deptLabelByCode = {};
  if (deptSheet && deptSheet.getLastRow() > 1) {
    const dMap = getHeaderMap(deptSheet);
    const dRows = deptSheet
      .getRange(2, 1, deptSheet.getLastRow() - 1, deptSheet.getLastColumn())
      .getValues();
    for (const r of dRows) {
      const code = normalizeDeptCode(r[dMap["Ma_Bo_Phan"]]);
      const name = String(r[dMap["Ten_Bo_Phan"]] ?? "").trim();
      if (!code || code === "ALL") continue;
      departments.push({ code, name: name || code });
      deptLabelByCode[code] = name || code;
    }
  }

  const costGroups = [];
  const costGroupLabelByCode = {};
  if (costGroupSheet && costGroupSheet.getLastRow() > 1) {
    const cgMap = getHeaderMap(costGroupSheet);
    const cgRows = costGroupSheet
      .getRange(
        2,
        1,
        costGroupSheet.getLastRow() - 1,
        costGroupSheet.getLastColumn(),
      )
      .getValues();
    for (const r of cgRows) {
      const code = String(r[cgMap["Ma_Chi_Phi"]] ?? "")
        .trim()
        .toUpperCase();
      const name = String(r[cgMap["Ten_Nhom_Chi_Phi"]] ?? "").trim();
      const deptCode = normalizeDeptCode(r[cgMap["Ma_Bo_Phan"]]);
      if (!code) continue;
      costGroups.push({
        code,
        name: name || code,
        deptCode,
      });
      costGroupLabelByCode[code] = name || code;
    }
  }

  const itemMap = getHeaderMap(itemSheet);
  const itemGroupColIdx = getItemGroupColIdx_(itemMap);
  const itemRows =
    itemSheet.getLastRow() > 1
      ? itemSheet
          .getRange(2, 1, itemSheet.getLastRow() - 1, itemSheet.getLastColumn())
          .getValues()
      : [];

  const convByCode = {};
  if (convSheet && convSheet.getLastRow() > 1) {
    const convMap = getHeaderMap(convSheet);
    const convRows = convSheet
      .getRange(2, 1, convSheet.getLastRow() - 1, convSheet.getLastColumn())
      .getValues();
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
  const receiptCountOnDateByCode = {};
  const cumOrderedUpToDateByCode = {};
  const cumReceivedUpToDateByCode = {};
  const orderedByCodeVendor = {};
  const receivedByCodeVendor = {};
  const orderedByCodeCostGroup = {};
  const receivedByCodeCostGroup = {};
  const latestPriceByCode = {};
  const activeMonthsByCode = {};

  if (txSheet && txSheet.getLastRow() > 1) {
    const txMap = getHeaderMap(txSheet);
    const hasOrderRefCol = typeof txMap["Ngay_Bao"] === "number";
    const hasPriceCol = typeof txMap["Don_Gia"] === "number";
    const hasTotalCol = typeof txMap["Thanh_Tien"] === "number";
    const hasQtyCol = typeof txMap["SL_Nhap"] === "number";
    const hasVendorCol = typeof txMap["Nguoi_Ban"] === "number";
    const hasCostGroupCol = typeof txMap["Nhom_Chi_Phi"] === "number";
    const typeColIdx =
      typeof txMap["Loai_Giao_Dich"] === "number"
        ? txMap["Loai_Giao_Dich"]
        : txMap["Loai"];
    const txRows = txSheet
      .getRange(2, 1, txSheet.getLastRow() - 1, txSheet.getLastColumn())
      .getValues();

    for (const r of txRows) {
      const rowDate = normalizeDateISO(r[txMap["Ngay"]]);
      if (!rowDate) continue;
      const code = String(r[txMap["Ma_Hang"]] ?? "").trim();
      if (!code) continue;

      const rowMonth = getPeriodYMFromDateISO(rowDate);
      if (rowMonth) {
        if (!activeMonthsByCode[code]) activeMonthsByCode[code] = {};
        activeMonthsByCode[code][rowMonth] = true;
      }

      const mode = normalizeMode(
        typeof typeColIdx === "number" ? r[typeColIdx] : "",
      );
      const slQuyDoi = round4(r[txMap["SL_Quy_Doi"]]);
      if (!isFinite(slQuyDoi) || slQuyDoi === 0) continue;

      const vendorName = hasVendorCol
        ? String(r[txMap["Nguoi_Ban"]] ?? "").trim()
        : "";
      const costGroupCode = hasCostGroupCol
        ? String(r[txMap["Nhom_Chi_Phi"]] ?? "")
            .trim()
            .toUpperCase()
        : "";

      if (mode === "order") {
        if (slQuyDoi <= 0) continue;
        if (rowDate === dateStr) {
          addToBucket_(orderedOnDateByCode, code, slQuyDoi);
          if (vendorName) {
            addToBucket_(
              orderedByCodeVendor,
              `${code}||${vendorName}`,
              slQuyDoi,
            );
          }
          if (costGroupCode) {
            addToBucket_(
              orderedByCodeCostGroup,
              `${code}||${costGroupCode}`,
              slQuyDoi,
            );
          }
        }
        if (rowDate <= dateStr) {
          addToBucket_(cumOrderedUpToDateByCode, code, slQuyDoi);
        }
      } else if (mode === "adjust") {
        // Điều chỉnh chỉ tác động lên vế Báo Hàng (âm để giảm báo, dương để tăng báo)
        if (rowDate === dateStr) {
          addToBucket_(orderedOnDateByCode, code, slQuyDoi);
        }
        if (rowDate <= dateStr) {
          addToBucket_(cumOrderedUpToDateByCode, code, slQuyDoi);
        }
      } else {
        // receive: luôn ghi nhận đúng số lượng & giá trị thực tế
        if (slQuyDoi <= 0) continue;

        const rawPrice = hasPriceCol ? Number(r[txMap["Don_Gia"]]) : 0;
        if (rowDate <= dateStr && isFinite(rawPrice) && rawPrice > 0) {
          latestPriceByCode[code] = round4(rawPrice);
        }

        if (rowDate === dateStr) {
          receiptCountOnDateByCode[code] =
            (receiptCountOnDateByCode[code] || 0) + 1;
          addToBucket_(receivedOnDateByCode, code, slQuyDoi);

          if (vendorName) {
            addToBucket_(
              receivedByCodeVendor,
              `${code}||${vendorName}`,
              slQuyDoi,
            );
          }
          if (costGroupCode) {
            addToBucket_(
              receivedByCodeCostGroup,
              `${code}||${costGroupCode}`,
              slQuyDoi,
            );
          }

          const rawQty = hasQtyCol ? Number(r[txMap["SL_Nhap"]]) : 0;
          const rawTotal = hasTotalCol ? Number(r[txMap["Thanh_Tien"]]) : 0;
          const lineVal =
            isFinite(rawTotal) && rawTotal > 0
              ? rawTotal
              : isFinite(rawQty) &&
                  rawQty > 0 &&
                  isFinite(rawPrice) &&
                  rawPrice > 0
                ? rawQty * rawPrice
                : 0;

          if (lineVal > 0) {
            addToBucket_(receivedValueOnDateByCode, code, lineVal);
          }
        }

        if (rowDate <= dateStr) {
          addToBucket_(cumReceivedUpToDateByCode, code, slQuyDoi);
        }

        const refOrderDate = hasOrderRefCol
          ? normalizeDateISO(r[txMap["Ngay_Bao"]])
          : "";
        if (refOrderDate && refOrderDate === dateStr && rowDate >= dateStr) {
          addToBucket_(receivedForOrderDateByCode, code, slQuyDoi);
        }
      }
    }
  }

  const items = [];
  const deptCodeSeen = new Set(departments.map((d) => d.code));

  for (const r of itemRows) {
    const code = String(r[itemMap["Ma_Hang"]] ?? "").trim();
    const name = String(r[itemMap["Ten_Hang"]] ?? "").trim();
    if (!code || !name) continue;

    const activeRaw =
      typeof itemMap["Trang_Thai"] === "number"
        ? r[itemMap["Trang_Thai"]]
        : true;
    if (activeRaw !== "" && activeRaw !== null && !toBool(activeRaw)) continue;

    const rawItemGroup =
      typeof itemGroupColIdx === "number"
        ? String(r[itemGroupColIdx] ?? "").trim()
        : "";
    const rawCostGroup =
      typeof itemMap["Nhom_Chi_Phi"] === "number"
        ? String(r[itemMap["Nhom_Chi_Phi"]] ?? "").trim()
        : "";
    const rawDept = String(r[itemMap["Bo_Phan"]] ?? "").trim();
    const deptCode = normalizeDeptCode(rawDept);
    const department = deptLabelByCode[deptCode] || rawDept;
    const itemGroup = rawItemGroup || rawCostGroup;
    const costGroupCode = costGroupLabelByCode[rawCostGroup.toUpperCase()]
      ? rawCostGroup.toUpperCase()
      : "";
    const baseUnit = String(r[itemMap["DVT_Chuan"]] ?? "").trim();
    const sortOrder =
      typeof itemMap["Thu_Tu"] === "number"
        ? Number(r[itemMap["Thu_Tu"]])
        : NaN;

    if (deptCode && deptCode !== "ALL" && !deptCodeSeen.has(deptCode)) {
      deptCodeSeen.add(deptCode);
      departments.push({ code: deptCode, name: department || deptCode });
    }

    const activeMonths = Object.keys(activeMonthsByCode[code] || {});
    const isActiveInMonth =
      activeMonths.length === 0 || activeMonths.includes(activeMonth);

    const extraUnits = convByCode[code] || [];
    const units = [{ label: baseUnit, factor: 1, isBase: true }, ...extraUnits];

    const orderedBaseQty = round4(Math.max(0, orderedOnDateByCode[code] || 0));
    const receivedOnDateQty = round4(receivedOnDateByCode[code] || 0);
    const receivedForSelectedOrder = round4(
      receivedForOrderDateByCode[code] || 0,
    );
    const receivedBaseQty = round4(
      Math.max(receivedOnDateQty, receivedForSelectedOrder),
    );
    const receivedValue = round4(receivedValueOnDateByCode[code] || 0);

    const cumOrderedQty = round4(
      Math.max(0, cumOrderedUpToDateByCode[code] || 0),
    );
    const cumReceivedQty = round4(cumReceivedUpToDateByCode[code] || 0);
    const cumPendingReceiveQty = round4(
      Math.max(0, cumOrderedQty - cumReceivedQty),
    );

    const remainingOnDateQty = round4(
      Math.max(0, orderedBaseQty - receivedBaseQty),
    );
    const hideFillRemaining = remainingOnDateQty <= 0;
    const pendingOrderQty = cumPendingReceiveQty;
    const lastUnitPrice = round4(latestPriceByCode[code] || 0);

    items.push({
      code,
      name,
      itemGroup,
      category: itemGroup,
      costGroupCode,
      department,
      deptCode,
      baseUnit,
      units,
      activeMonths,
      isActiveInMonth,
      orderedBaseQty,
      receivedOnDateQty,
      receivedBaseQty,
      receivedValue,
      receiptCountOnDate: receiptCountOnDateByCode[code] || 0,
      remainingOnDateQty,
      cumPendingReceiveQty,
      hideFillRemaining,
      pendingOrderQty,
      lastUnitPrice,
      _sort: isFinite(sortOrder) ? sortOrder : 999,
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
        _sort: isFinite(sortOrder) ? sortOrder : 999,
      });
    }
  }

  vendorsRaw.sort(
    (a, b) => a._sort - b._sort || a.name.localeCompare(b.name, "vi"),
  );
  const vendors = vendorsRaw.map(({ _sort, ...rest }) => rest);
  const suppliers = Array.from(new Set(vendors.map((v) => v.name)));

  return {
    ok: true,
    date: dateStr,
    activeMonth,
    departments,
    costGroups,
    items: cleanItems,
    vendors,
    suppliers,
    breakdown: {
      orderedByCodeVendor,
      receivedByCodeVendor,
      orderedByCodeCostGroup,
      receivedByCodeCostGroup,
    },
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
    return {
      success: false,
      message: "Ngày giao dịch không đúng định dạng YYYY-MM-DD.",
    };
  }

  const entries = Array.isArray(payload.entries) ? payload.entries : [];
  if (entries.length === 0) {
    return { success: false, message: "Không có mặt hàng nào để lưu." };
  }

  const ss = getTargetSpreadsheet();
  const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTION);
  if (!txSheet) {
    return {
      success: false,
      message: "Không tìm thấy sheet NHAT_KY_BAO_NHAN.",
    };
  }

  const vendorSheet = ss.getSheetByName(SHEET_NAMES.VENDOR);
  const allowedVendorCodes = new Set();
  const codeBySupplierName = new Map();
  const canonicalCodeByLower = new Map();

  if (vendorSheet && vendorSheet.getLastRow() > 1) {
    const vMap = getHeaderMap(vendorSheet);
    const vRows = vendorSheet
      .getRange(2, 1, vendorSheet.getLastRow() - 1, vendorSheet.getLastColumn())
      .getValues();
    for (const r of vRows) {
      const name = String(r[vMap["Ten_NCC"]] ?? "").trim();
      const vendorCode = String(r[vMap["Ma_NCC"]] ?? "").trim();
      if (!name && !vendorCode) continue;
      if (
        typeof vMap["Trang_Thai"] === "number" &&
        !toBool(r[vMap["Trang_Thai"]])
      ) {
        continue;
      }
      if (vendorCode) {
        allowedVendorCodes.add(vendorCode);
        canonicalCodeByLower.set(vendorCode.toLowerCase(), vendorCode);
        if (name && !codeBySupplierName.has(name)) {
          codeBySupplierName.set(name, vendorCode);
        }
      }
    }
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const now = new Date();
    const txMap = getHeaderMap(txSheet);
    const totalCols = Math.max(txSheet.getLastColumn(), 16);

    const colIdx = {
      Timestamp:
        typeof txMap["Timestamp"] === "number" ? txMap["Timestamp"] : 0,
      Ngay: typeof txMap["Ngay"] === "number" ? txMap["Ngay"] : 1,
      Loai_Giao_Dich:
        typeof txMap["Loai_Giao_Dich"] === "number"
          ? txMap["Loai_Giao_Dich"]
          : typeof txMap["Loai"] === "number"
            ? txMap["Loai"]
            : 2,
      Ma_Hang: typeof txMap["Ma_Hang"] === "number" ? txMap["Ma_Hang"] : 3,
      Ten_Hang: typeof txMap["Ten_Hang"] === "number" ? txMap["Ten_Hang"] : 4,
      SL_Nhap: typeof txMap["SL_Nhap"] === "number" ? txMap["SL_Nhap"] : 5,
      DVT_Nhap: typeof txMap["DVT_Nhap"] === "number" ? txMap["DVT_Nhap"] : 6,
      He_So: typeof txMap["He_So"] === "number" ? txMap["He_So"] : 7,
      SL_Quy_Doi:
        typeof txMap["SL_Quy_Doi"] === "number" ? txMap["SL_Quy_Doi"] : 8,
      Don_Gia: typeof txMap["Don_Gia"] === "number" ? txMap["Don_Gia"] : 9,
      Thanh_Tien:
        typeof txMap["Thanh_Tien"] === "number" ? txMap["Thanh_Tien"] : 10,
      Nguoi_Ban:
        typeof txMap["Nguoi_Ban"] === "number" ? txMap["Nguoi_Ban"] : 11,
      Bo_Phan: typeof txMap["Bo_Phan"] === "number" ? txMap["Bo_Phan"] : 12,
      Nhom_Chi_Phi:
        typeof txMap["Nhom_Chi_Phi"] === "number" ? txMap["Nhom_Chi_Phi"] : 13,
      Nguoi_Thuc_Hien:
        typeof txMap["Nguoi_Thuc_Hien"] === "number"
          ? txMap["Nguoi_Thuc_Hien"]
          : 14,
      Ghi_Chu: typeof txMap["Ghi_Chu"] === "number" ? txMap["Ghi_Chu"] : 15,
      Ngay_Bao: typeof txMap["Ngay_Bao"] === "number" ? txMap["Ngay_Bao"] : -1,
    };

    const fallbackSupplierNameRaw = String(payload.supplierName || "").trim();
    const fallbackSupplierCodeRaw = String(payload.supplierCode || "").trim();

    const rowsToAppend = [];

    for (const entry of entries) {
      const code = String(entry.code || "").trim();
      if (!code) continue;

      const mode = normalizeMode(entry.mode || payload.mode);
      const entrySupplierName = String(
        entry.supplierName || fallbackSupplierNameRaw,
      ).trim();
      let entrySupplierCode = String(
        entry.supplierCode || fallbackSupplierCodeRaw,
      ).trim();

      if (
        !entrySupplierCode &&
        entrySupplierName &&
        codeBySupplierName.has(entrySupplierName)
      ) {
        entrySupplierCode = codeBySupplierName.get(entrySupplierName);
      }
      if (
        entrySupplierCode &&
        canonicalCodeByLower.has(entrySupplierCode.toLowerCase())
      ) {
        entrySupplierCode = canonicalCodeByLower.get(
          entrySupplierCode.toLowerCase(),
        );
      }

      const isValidSupplier =
        allowedVendorCodes.size === 0 ||
        (entrySupplierCode && allowedVendorCodes.has(entrySupplierCode));
      const supplierCode = isValidSupplier ? entrySupplierCode : "";

      if (mode === "receive" && allowedVendorCodes.size > 0 && !supplierCode) {
        return {
          success: false,
          message: `Mã nhà cung cấp chưa hợp lệ cho mặt hàng "${String(entry.name || code).trim()}".`,
        };
      }

      const qty = round4(entry.qty);
      const factor = Math.max(round4(entry.factor || 1), 0.0001);
      const slQuyDoi = round4(qty * factor);

      if (mode === "adjust") {
        if (!isFinite(slQuyDoi) || slQuyDoi === 0) continue;
      } else if (slQuyDoi <= 0) {
        continue;
      }

      const unitPrice =
        mode === "receive" ? Math.max(round4(entry.unitPrice || 0), 0) : 0;
      const lineTotal = mode === "receive" ? round4(qty * unitPrice) : 0;

      const loaiLabel =
        mode === "receive"
          ? "Nhận Hàng"
          : mode === "adjust"
            ? "Điều chỉnh"
            : "Báo Hàng";
      const deptCode = normalizeDeptCode(
        entry.deptCode || entry.department || payload.departmentScope || "",
      );
      const costGroupCode = String(
        entry.costGroupCode || payload.costGroupCode || "",
      )
        .trim()
        .toUpperCase();
      const noteText = String(
        entry.note ?? entry.ghiChu ?? entry.dienGiai ?? "",
      ).trim();

      const row = new Array(totalCols).fill("");
      row[colIdx.Timestamp] = now;
      row[colIdx.Ngay] = dateStr;
      row[colIdx.Loai_Giao_Dich] = loaiLabel;
      row[colIdx.Ma_Hang] = code;
      row[colIdx.Ten_Hang] = String(entry.name || "").trim();
      row[colIdx.SL_Nhap] = qty;
      row[colIdx.DVT_Nhap] = String(
        entry.unitLabel || entry.baseUnit || "",
      ).trim();
      row[colIdx.He_So] = factor;
      row[colIdx.SL_Quy_Doi] = slQuyDoi;

      if (mode === "receive") {
        if (colIdx.Don_Gia >= 0 && unitPrice > 0) {
          row[colIdx.Don_Gia] = unitPrice;
        }
        if (colIdx.Thanh_Tien >= 0 && lineTotal > 0) {
          row[colIdx.Thanh_Tien] = lineTotal;
        }
        if (colIdx.Nguoi_Ban >= 0) {
          row[colIdx.Nguoi_Ban] = supplierCode;
        }
        if (colIdx.Ngay_Bao >= 0) {
          const refDate =
            normalizeDateISO(entry.orderDate || payload.orderDate) || dateStr;
          row[colIdx.Ngay_Bao] = refDate;
        }
      } else if (mode === "adjust") {
        if (colIdx.Nguoi_Ban >= 0 && supplierCode) {
          row[colIdx.Nguoi_Ban] = supplierCode;
        }
        if (colIdx.Ngay_Bao >= 0) {
          const refDate =
            normalizeDateISO(entry.orderDate || payload.orderDate) || dateStr;
          row[colIdx.Ngay_Bao] = refDate;
        }
      }

      if (colIdx.Bo_Phan >= 0 && deptCode) {
        row[colIdx.Bo_Phan] = deptCode;
      }
      if (colIdx.Nhom_Chi_Phi >= 0 && costGroupCode) {
        row[colIdx.Nhom_Chi_Phi] = costGroupCode;
      }
      if (colIdx.Nguoi_Thuc_Hien >= 0) {
        row[colIdx.Nguoi_Thuc_Hien] = staffName;
      }
      if (colIdx.Ghi_Chu >= 0 && noteText) {
        row[colIdx.Ghi_Chu] = noteText;
      }

      rowsToAppend.push(row);
    }

    if (rowsToAppend.length === 0) {
      return { success: false, message: "Số lượng nhập hợp lệ bằng 0." };
    }

    const startRow = txSheet.getLastRow() + 1;
    txSheet
      .getRange(startRow, 1, rowsToAppend.length, totalCols)
      .setValues(rowsToAppend);

    return {
      success: true,
      date: dateStr,
      savedCount: rowsToAppend.length,
    };
  } finally {
    lock.releaseLock();
  }
}
// ```[cite: 7]

// ### Cách kiểm tra nhanh
// 1. Dán nội dung trên vào file `Code.gs` của app **Nhập Hàng**, lưu lại (`Ctrl + S`) và triển khai phiên bản mới nếu chạy web app[cite: 7].
// 2. Thực hiện một phiếu **Nhận Hàng** và mở sheet `NHAT_KY_BAO_NHAN` để xác nhận cột `Nguoi_Ban` ghi giá trị `Ma_NCC` thay vì `Ten_NCC`[cite: 7].
