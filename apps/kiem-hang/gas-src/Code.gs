const SHEET_MASTER = "Danh_Muc_Hang";
const SHEET_UOM = "Quy_Doi_DVT";
const SHEET_LOG = "Form_Responses_1";
const CACHE_KEY_MASTER = "INV_MASTER_V4";
const CACHE_TTL = 900;

function doGet() {
  return HtmlService.createHtmlOutputFromFile("index")
    .setTitle("Kiểm Kê Kho")
    .addMetaTag("viewport", "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function roundQty(num) {
  const n = Number(num);
  return isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

function parseNum(val) {
  if (typeof val === "number") return isNaN(val) ? 0 : roundQty(val);
  if (val === null || val === undefined || val === "") return 0;
  const n = parseFloat(String(val).trim().replace(/\s+/g, "").replace(",", "."));
  return isNaN(n) ? 0 : roundQty(n);
}

function normalizePeriod(val) {
  if (val === null || val === undefined) return "";
  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
    const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || Session.getScriptTimeZone();
    return Utilities.formatDate(val, tz, "yyyy-MM");
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}$/.test(s)) {
    const m = parseInt(s.slice(5, 7), 10);
    return m >= 1 && m <= 12 ? s : "";
  }
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}`;
  const my = s.match(/^(\d{1,2})[\/\-](\d{4})$/);
  if (my) {
    const m = parseInt(my[1], 10);
    return m >= 1 && m <= 12 ? `${my[2]}-${my[1].padStart(2, "0")}` : "";
  }
  return "";
}

function normalizeHeaderKey(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function buildColumnMap(headerRow, fallbackIndices) {
  const map = { ...fallbackIndices };
  if (!Array.isArray(headerRow)) return map;

  headerRow.forEach((cell, idx) => {
    const key = normalizeHeaderKey(cell);
    if (!key) return;
    if (["mahang", "code", "sku", "ma"].includes(key)) map.code = idx;
    else if (["tenhang", "name", "ten"].includes(key)) map.name = idx;
    else if (["nhomchiphi", "nhom", "category", "loai"].includes(key)) map.category = idx;
    else if (["bophan", "dept", "department", "khuvuc"].includes(key)) map.department = idx;
    else if (["dvtchuan", "dvt", "unit", "donvitinh"].includes(key)) map.unit = idx;
    else if (["trangthai", "status", "active", "ngung"].includes(key)) map.status = idx;
  });

  return map;
}

function isRowInactive(statusVal) {
  if (typeof statusVal === "boolean") {
    return statusVal === false;
  }
  const s = String(statusVal === null || statusVal === undefined ? "" : statusVal)
    .trim()
    .toUpperCase();
  if (!s) return false;
  if (["TRUE", "ACTIVE", "ON", "1", "YES", "CO", "CÓ"].includes(s)) return false;
  return ["INACTIVE", "FALSE", "0", "NO", "OFF", "NGUNG", "NGƯNG", "KHONG", "KHÔNG"].includes(s);
}

function getMasterCatalog(ss, forceRefresh) {
  const cache = CacheService.getScriptCache();
  if (!forceRefresh) {
    const cached = cache.get(CACHE_KEY_MASTER);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (parsed && Array.isArray(parsed.items)) return parsed;
      } catch (_e) {}
    }
  }

  const uomMap = {};
  const uomSheet = ss.getSheetByName(SHEET_UOM);
  if (uomSheet && uomSheet.getLastRow() >= 2) {
    const uomCols = Math.min(Math.max(uomSheet.getLastColumn(), 3), 5);
    const uomRows = uomSheet.getRange(2, 1, uomSheet.getLastRow() - 1, uomCols).getValues();
    for (let i = 0; i < uomRows.length; i++) {
      const code = String(uomRows[i][0] || "").trim().toUpperCase();
      const label = String(uomRows[i][1] || "").trim();
      const factor = parseNum(uomRows[i][2]);
      if (!code || !label || !(factor > 0)) continue;
      if (!uomMap[code]) uomMap[code] = [];
      if (!uomMap[code].some(u => u.label.toLowerCase() === label.toLowerCase())) {
        uomMap[code].push({ label, factor, isBase: false });
      }
    }
  }

  const masterSheet = ss.getSheetByName(SHEET_MASTER);
  if (!masterSheet) {
    throw new Error(`Không tìm thấy sheet danh mục "${SHEET_MASTER}".`);
  }

  const items = [];
  const deptSet = new Set();
  const seenCodes = new Set();
  const lastRow = masterSheet.getLastRow();
  const lastCol = masterSheet.getLastColumn();

  if (lastRow >= 2 && lastCol >= 1) {
    const numCols = Math.min(Math.max(lastCol, 5), 6);
    const headers = masterSheet.getRange(1, 1, 1, numCols).getValues()[0];
    const colMap = buildColumnMap(headers, {
      code: 0,
      name: 1,
      category: 2,
      department: 3,
      unit: 4,
      status: numCols >= 6 ? 5 : -1
    });

    const rows = masterSheet.getRange(2, 1, lastRow - 1, numCols).getValues();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const code = colMap.code >= 0 ? String(r[colMap.code] || "").trim() : "";
      const name = colMap.name >= 0 ? String(r[colMap.name] || "").trim() : "";
      if (!code || !name) continue;

      const statusVal = colMap.status >= 0 ? r[colMap.status] : "";
      if (isRowInactive(statusVal)) continue;

      const codeKey = code.toUpperCase();
      if (seenCodes.has(codeKey)) continue;
      seenCodes.add(codeKey);

      const category = colMap.category >= 0 ? (String(r[colMap.category] || "").trim() || "Khác") : "Khác";
      const department = colMap.department >= 0 ? String(r[colMap.department] || "").trim() : "";
      const baseUnit = colMap.unit >= 0 ? String(r[colMap.unit] || "").trim() : "";

      const units = baseUnit ? [{ label: baseUnit, factor: 1, isBase: true }] : [];
      const extras = uomMap[codeKey] || [];
      extras.forEach(u => {
        if (u.label.toLowerCase() !== baseUnit.toLowerCase()) {
          units.push(u);
        }
      });

      if (department) deptSet.add(department);
      items.push({
        code,
        name,
        category,
        department,
        unit: baseUnit,
        units
      });
    }
  }

  const payload = {
    items,
    departments: Array.from(deptSet)
  };

  try {
    const json = JSON.stringify(payload);
    const byteLen = Utilities.newBlob(json).getBytes().length;
    if (byteLen < 95000) {
      cache.put(CACHE_KEY_MASTER, json, CACHE_TTL);
    }
  } catch (_e) {}

  return payload;
}

function getInventoryData(requestedPeriod, forceRefresh) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) throw new Error("Không truy cập được bảng tính hiện tại.");

    const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone();
    const logSheet = ss.getSheetByName(SHEET_LOG);
    if (!logSheet) throw new Error(`Không tìm thấy sheet ghi nhận "${SHEET_LOG}".`);

    const catalog = getMasterCatalog(ss, Boolean(forceRefresh));
    const deptSet = new Set(catalog.departments);
    const periodSet = new Set();
    const logEntries = [];

    const lastLogRow = logSheet.getLastRow();
    const lastLogCol = logSheet.getLastColumn();
    if (lastLogRow >= 2 && lastLogCol >= 2) {
      const readCols = Math.min(Math.max(lastLogCol, 6), 7);
      const rows = logSheet.getRange(2, 1, lastLogRow - 1, readCols).getValues();
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const period = normalizePeriod(r[1]);
        const code = String(r[2] || "").trim();
        const qty = parseNum(r[4]);
        const dept = readCols >= 7 ? String(r[6] || "").trim() : "";

        if (period) periodSet.add(period);
        if (dept) deptSet.add(dept);
        if (period && code) {
          logEntries.push([period, code, qty]);
        }
      }
    }

    const currentMonth = Utilities.formatDate(new Date(), tz, "yyyy-MM");
    periodSet.add(currentMonth);
    const periods = Array.from(periodSet).sort();

    const activePeriod = normalizePeriod(requestedPeriod) || periods[periods.length - 1] || currentMonth;
    const countedMap = {};

    for (let i = 0; i < logEntries.length; i++) {
      if (logEntries[i][0] === activePeriod) {
        const code = logEntries[i][1];
        countedMap[code] = roundQty((countedMap[code] || 0) + logEntries[i][2]);
      }
    }

    const items = catalog.items.map(item => ({
      ...item,
      countedQty: roundQty(countedMap[item.code] || 0),
      isCounted: Object.prototype.hasOwnProperty.call(countedMap, item.code)
    }));

    return {
      ok: true,
      period: activePeriod,
      periods,
      departments: Array.from(deptSet),
      items
    };
  } catch (err) {
    return {
      ok: false,
      error: err && err.message ? err.message : String(err),
      period: "",
      periods: [],
      departments: [],
      items: []
    };
  }
}

function submitInventoryBatch(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) return { success: false, message: "Không truy cập được bảng tính hiện tại." };

    const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone();
    let logSheet = ss.getSheetByName(SHEET_LOG);
    if (!logSheet) {
      logSheet = ss.insertSheet(SHEET_LOG);
      logSheet.appendRow(["Thoi_Gian", "Ky_Kiem_Ke", "Ma_Hang", "Ten_Hang", "So_Luong_Quy_Doi", "Ghi_Chu", "Bo_Phan"]);
    }

    const { period, staffName, areaNote, entries } = payload || {};
    if (!Array.isArray(entries) || entries.length === 0) {
      return { success: false, message: "Danh sách nhập trống." };
    }

    const targetPeriod = normalizePeriod(period) || Utilities.formatDate(new Date(), tz, "yyyy-MM");
    const overwriteCodes = new Set(
      entries
        .filter(e => e && e.mode === "overwrite")
        .map(e => String(e.code || "").trim())
        .filter(Boolean)
    );

    if (overwriteCodes.size > 0 && logSheet.getLastRow() >= 2) {
      const lastRow = logSheet.getLastRow();
      const existing = logSheet.getRange(2, 1, lastRow - 1, 7).getValues();
      const kept = existing.filter(r => {
        const rPeriod = normalizePeriod(r[1]);
        const rCode = String(r[2] || "").trim();
        return !(rPeriod === targetPeriod && overwriteCodes.has(rCode));
      });

      if (kept.length > 0) {
        logSheet.getRange(2, 1, kept.length, 7).setValues(kept);
      }
      const startClearRow = 2 + kept.length;
      const clearCount = lastRow - startClearRow + 1;
      if (clearCount > 0) {
        logSheet.getRange(startClearRow, 1, clearCount, 7).clearContent();
      }
    }

    const now = new Date();
    const cleanStaff = String(staffName || "").trim();
    const defaultDept = String(areaNote || "").trim();

    const newRows = entries
      .map(e => {
        const code = String((e && e.code) || "").trim();
        const name = String((e && e.name) || "").trim();
        const rawQty = parseNum(e && e.qty);
        if (!code || rawQty < 0) return null;

        const factor = parseNum(e && e.factor) > 0 ? parseNum(e && e.factor) : 1;
        const convertedQty = roundQty(rawQty * factor);
        const unitLabel = String((e && e.unitLabel) || (e && e.baseUnit) || "").trim();
        const baseUnit = String((e && e.baseUnit) || "").trim();
        const dept = String((e && e.department) || defaultDept || "").trim();

        let note = cleanStaff || "NV";
        if (factor !== 1 && unitLabel) {
          note = `${note} (${rawQty} ${unitLabel} × ${factor} = ${convertedQty} ${baseUnit})`;
        }

        return [now, targetPeriod, code, name, convertedQty, note, dept];
      })
      .filter(Boolean);

    if (newRows.length === 0) {
      return { success: false, message: "Không có dòng hợp lệ để ghi." };
    }

    const startRow = logSheet.getLastRow() + 1;
    logSheet.getRange(startRow, 1, newRows.length, 7).setValues(newRows);

    return {
      success: true,
      message: `Đã lưu ${newRows.length} mặt hàng vào kỳ ${targetPeriod}.`
    };
  } catch (err) {
    return {
      success: false,
      message: "Lỗi ghi dữ liệu: " + (err && err.message ? err.message : String(err))
    };
  } finally {
    try {
      lock.releaseLock();
    } catch (_e) {}
  }
}
