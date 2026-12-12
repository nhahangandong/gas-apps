const SYNTHESIS_SHEETS = {
  CONFIG: "CONFIG",
  STG_RECEIVE: "STG_NHAN_HANG",
  STG_COUNT: "STG_KIEM_HANG",
  ADJUSTMENT: "DIEU_CHINH",
  CATALOG: "DM_HH_NVL",
  DIM_TABLE: "DIM_TABLE",
  DIM_BO_PHAN: "Dim_Bo_Phan",
  DIM_NHOM_CP: "Dim_Nhom_Chi_Phi",
  DIM_MAP_NHOM_CP: "MAP_NHOM_CP",
  AVG_PRICE: "GIA_BINH_QUAN",
  REPORT: "BC_TIEU_HAO"
};

const DIM_CATALOG_DEFAULTS = {
  SOURCE_SHEET: "DIM_TABLE",
  BO_PHAN_TABLE_NAME: "Bo_Phan",
  NHOM_CP_TABLE_NAME: "Nhom_Chi_Phi",
  MAP_NHOM_CP_TABLE_NAME: "Map_Nhom_CP",
  TARGET_BO_PHAN_SHEET: "Dim_Bo_Phan",
  TARGET_NHOM_CP_SHEET: "Dim_Nhom_Chi_Phi",
  TARGET_MAP_NHOM_CP_SHEET: "MAP_NHOM_CP",
  BO_PHAN_HEADERS: ["Ma_Bo_Phan", "Ten_Bo_Phan"],
  NHOM_CP_HEADERS: ["Ma_Chi_Phi", "Ten_Nhom_Chi_Phi", "Ma_Bo_Phan"],
  MAP_NHOM_CP_HEADERS: ["Nhom_Hang", "Bo_Phan", "Ma_Chi_Phi"]
};

function round4(n) {
  const v = Number(n);
  return isFinite(v) ? Math.round(v * 10000) / 10000 : 0;
}

function toBool(val) {
  if (val === true) return true;
  if (val === false || val === null || val === undefined) return false;
  if (typeof val === "number") return val !== 0;
  const s = String(val).trim().toLowerCase();
  if (s === "true" || s === "1" || s === "yes" || s === "active" || s === "hoạt động") {
    return true;
  }
  if (s === "false" || s === "0" || s === "no" || s === "inactive" || s === "ngừng") {
    return false;
  }
  return Boolean(val);
}

function parseCatalogStatus_(rawVal) {
  if (rawVal === "" || rawVal === null || rawVal === undefined) {
    return true;
  }
  return toBool(rawVal);
}

function parseTaxRate_(rawVal) {
  if (rawVal === "" || rawVal === null || rawVal === undefined) return 0;
  if (typeof rawVal === "string") {
    const cleaned = rawVal.trim().replace("%", "").replace(",", ".");
    if (!cleaned) return 0;
    const num = Number(cleaned);
    if (!isFinite(num) || num <= 0) return 0;
    if (rawVal.includes("%") || num > 1) return round4(num / 100);
    return round4(num);
  }
  const num = Number(rawVal);
  if (!isFinite(num) || num <= 0) return 0;
  return num > 1 ? round4(num / 100) : round4(num);
}

function normCode_(val) {
  return String(val ?? "").trim().replace(/\s+/g, " ").toUpperCase();
}

function dimNormCode_(val) {
  return String(val ?? "").trim().toUpperCase();
}

function dimNormText_(val) {
  return String(val ?? "").trim().replace(/\s+/g, " ");
}

function dimNormKey_(val) {
  return dimNormText_(val).toUpperCase();
}

function compactGroupKey_(raw) {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\btp\b/g, "thuc pham")
    .replace(/\bcac loai\b/g, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

function dimColToLetter_(colNum) {
  let num = Number(colNum) || 1;
  let letters = "";
  while (num > 0) {
    const rem = (num - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    num = Math.floor((num - 1) / 26);
  }
  return letters;
}

function normalizePeriodYM(raw) {
  if (!raw) return "";
  if (raw instanceof Date) {
    return Utilities.formatDate(raw, Session.getScriptTimeZone(), "yyyy-MM");
  }
  const s = String(raw).trim();
  const m1 = s.match(/^(\d{4}-\d{2})/);
  if (m1) return m1[1];
  const m2 = s.match(/^(\d{2})\/(\d{4})$/);
  if (m2) return `${m2[2]}-${m2[1]}`;
  return s;
}

function formatDateYMD(raw) {
  if (!raw) return "";
  if (raw instanceof Date) {
    return Utilities.formatDate(raw, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  const s = String(raw).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : s;
}

function formatDateTime(raw) {
  if (!raw) return "";
  if (raw instanceof Date) {
    return Utilities.formatDate(raw, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
  }
  return String(raw).trim();
}

function prevPeriodYM(ym) {
  const m = String(ym || "").match(/^(\d{4})-(\d{2})$/);
  if (!m) return "";
  const dt = new Date(Number(m[1]), Number(m[2]) - 2, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
}

function getHeaderIndexMap(sheet) {
  const lastCol = sheet.getLastColumn();
  if (lastCol < 1) return {};
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const map = {};
  headers.forEach((h, i) => {
    const k = String(h || "").trim();
    if (k) map[k] = i;
  });
  return map;
}

function getGroupColIdx_(hMap) {
  if (!hMap) return undefined;
  if (typeof hMap["Nhom_Hang"] === "number") return hMap["Nhom_Hang"];
  if (typeof hMap["Nhom_Chi_Phi"] === "number") return hMap["Nhom_Chi_Phi"];
  return undefined;
}

function readConfigMap(ss) {
  const book = ss || SpreadsheetApp.getActiveSpreadsheet();
  const sh = book.getSheetByName(SYNTHESIS_SHEETS.CONFIG);
  if (!sh || sh.getLastRow() < 2) return {};
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
  const cfg = {};
  for (const r of rows) {
    const k = String(r[0] || "").trim();
    if (k) cfg[k] = String(r[1] ?? "").trim();
  }
  return cfg;
}

function readCatalogList(ss) {
  const book = ss || SpreadsheetApp.getActiveSpreadsheet();
  const sh = book.getSheetByName(SYNTHESIS_SHEETS.CATALOG);
  const list = [];
  const map = new Map();
  if (!sh || sh.getLastRow() < 2) return { list, map };

  const hMap = getHeaderIndexMap(sh);
  if (typeof hMap["Ma_Hang"] !== "number") return { list, map };
  const groupColIdx = getGroupColIdx_(hMap);

  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
  rows.forEach((r, idx) => {
    const rawCode = String(r[hMap["Ma_Hang"]] ?? "").trim();
    const codeKey = normCode_(rawCode);
    if (!codeKey) return;
    const rawPrice = typeof hMap["Don_Gia"] === "number" ? r[hMap["Don_Gia"]] : 0;
    const itemGroup = typeof groupColIdx === "number" ? dimNormText_(r[groupColIdx]) : "";
    const active = typeof hMap["Trang_Thai"] === "number"
      ? parseCatalogStatus_(r[hMap["Trang_Thai"]])
      : true;
    const rawSort = typeof hMap["Thu_Tu"] === "number" ? r[hMap["Thu_Tu"]] : "";
    const parsedSort = rawSort !== "" && rawSort !== null && isFinite(Number(rawSort))
      ? Number(rawSort)
      : idx + 1;

    const item = {
      code: rawCode,
      codeKey,
      name: typeof hMap["Ten_Hang"] === "number" ? String(r[hMap["Ten_Hang"]] ?? "").trim() : "",
      itemGroup,
      costGroup: itemGroup,
      dept: typeof hMap["Bo_Phan"] === "number" ? dimNormCode_(r[hMap["Bo_Phan"]]) : "",
      baseUnit: typeof hMap["DVT_Chuan"] === "number" ? String(r[hMap["DVT_Chuan"]] ?? "").trim() : "",
      active,
      sortOrder: parsedSort,
      fallbackPrice: rawPrice !== "" && rawPrice !== null && isFinite(Number(rawPrice)) ? round4(rawPrice) : 0
    };
    list.push(item);
    if (!map.has(codeKey)) {
      map.set(codeKey, item);
    }
  });
  return { list, map };
}

function getCodeSortRank_(codeKey, catalogByCode) {
  const cat = catalogByCode.get(normCode_(codeKey));
  if (cat && typeof cat.sortOrder === "number" && isFinite(cat.sortOrder)) {
    return cat.sortOrder;
  }
  return Number.MAX_SAFE_INTEGER;
}

function compareCodesByCatalogOrder_(a, b, catalogByCode) {
  const rankA = getCodeSortRank_(a, catalogByCode);
  const rankB = getCodeSortRank_(b, catalogByCode);
  if (rankA !== rankB) return rankA - rankB;
  return String(a).localeCompare(String(b));
}

function writeRowsToSheet(ss, sheetName, headers, rows) {
  const book = ss || SpreadsheetApp.getActiveSpreadsheet();
  let sh = book.getSheetByName(sheetName);
  if (!sh) sh = book.insertSheet(sheetName);
  sh.clearContents();
  sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (rows.length > 0) {
    const periodIdx = headers.findIndex((h) => h === "Ky_Thang" || h === "Ky_Kiem_Ke");
    if (periodIdx >= 0) {
      sh.getRange(2, periodIdx + 1, rows.length, 1).setNumberFormat("@");
    }
    const voucherIdx = headers.findIndex((h) => h === "Ma_Phieu");
    if (voucherIdx >= 0) {
      sh.getRange(2, voucherIdx + 1, rows.length, 1).setNumberFormat("@");
    }
    sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
    if (periodIdx >= 0) {
      sh.getRange(2, periodIdx + 1, rows.length, 1).setNumberFormat("@");
    }
    if (voucherIdx >= 0) {
      sh.getRange(2, voucherIdx + 1, rows.length, 1).setNumberFormat("@");
    }
  }
}

function dimReadTableByName_(ss, sheetName, tableName, requiredHeaders) {
  const spreadsheetId = ss.getId();
  const sh = ss.getSheetByName(sheetName);
  if (!sh) {
    throw new Error(`Không tìm thấy sheet nguồn: ${sheetName}`);
  }

  const meta = Sheets.Spreadsheets.get(spreadsheetId, {
    ranges: [sheetName],
    includeGridData: false
  });

  const sheetInfo = (meta.sheets || []).find(
    (s) => s.properties && s.properties.title === sheetName
  );
  if (!sheetInfo) {
    throw new Error(`Không lấy được metadata của sheet: ${sheetName}`);
  }

  const tables = sheetInfo.tables || [];
  const tbl = tables.find((t) => String(t.name || "").trim() === tableName);
  if (!tbl || !tbl.range) {
    throw new Error(`Không tìm thấy Google Sheets Table "${tableName}" trên sheet ${sheetName}`);
  }

  const r = tbl.range;
  const startRow = (r.startRowIndex || 0) + 1;
  const endRow = r.endRowIndex || startRow;
  const startCol = (r.startColumnIndex || 0) + 1;
  const endCol = r.endColumnIndex || startCol;
  if (endRow <= startRow) return [];

  const grid = sh.getRange(startRow, startCol, endRow - startRow + 1, endCol - startCol + 1).getValues();
  if (!grid || grid.length < 2) return [];

  const headers = grid[0].map((h) => String(h ?? "").trim());
  const colIndexMap = {};
  for (const h of requiredHeaders) {
    const idx = headers.indexOf(h);
    if (idx === -1) {
      throw new Error(`Table "${tableName}" thiếu cột ${h}`);
    }
    colIndexMap[h] = idx;
  }

  const records = [];
  for (let i = 1; i < grid.length; i++) {
    const rowObj = {};
    let hasAnyValue = false;
    for (const h of requiredHeaders) {
      const cellVal = grid[i][colIndexMap[h]];
      rowObj[h] = cellVal;
      if (cellVal !== "" && cellVal !== null && cellVal !== undefined) {
        hasAnyValue = true;
      }
    }
    if (hasAnyValue) {
      records.push(rowObj);
    }
  }
  return records;
}

function readDimTablesFromSheet(ss, sourceSheetName) {
  const book = ss || SpreadsheetApp.getActiveSpreadsheet();
  const sheetName = sourceSheetName || SYNTHESIS_SHEETS.DIM_TABLE || DIM_CATALOG_DEFAULTS.SOURCE_SHEET;

  const boPhan = dimReadTableByName_(
    book,
    sheetName,
    DIM_CATALOG_DEFAULTS.BO_PHAN_TABLE_NAME,
    DIM_CATALOG_DEFAULTS.BO_PHAN_HEADERS
  )
    .map((r) => ({
      Ma_Bo_Phan: dimNormCode_(r.Ma_Bo_Phan),
      Ten_Bo_Phan: dimNormText_(r.Ten_Bo_Phan)
    }))
    .filter((r) => r.Ma_Bo_Phan !== "");

  const nhomChiPhi = dimReadTableByName_(
    book,
    sheetName,
    DIM_CATALOG_DEFAULTS.NHOM_CP_TABLE_NAME,
    DIM_CATALOG_DEFAULTS.NHOM_CP_HEADERS
  )
    .map((r) => ({
      Ma_Chi_Phi: dimNormCode_(r.Ma_Chi_Phi),
      Ten_Nhom_Chi_Phi: dimNormText_(r.Ten_Nhom_Chi_Phi),
      Ma_Bo_Phan: dimNormCode_(r.Ma_Bo_Phan)
    }))
    .filter((r) => r.Ma_Chi_Phi !== "");

  let mapNhomChiPhi = [];
  try {
    mapNhomChiPhi = dimReadTableByName_(
      book,
      sheetName,
      DIM_CATALOG_DEFAULTS.MAP_NHOM_CP_TABLE_NAME,
      DIM_CATALOG_DEFAULTS.MAP_NHOM_CP_HEADERS
    )
      .map((r) => ({
        Nhom_Hang: dimNormText_(r.Nhom_Hang),
        Bo_Phan: dimNormCode_(r.Bo_Phan),
        Ma_Chi_Phi: dimNormCode_(r.Ma_Chi_Phi)
      }))
      .filter((r) => r.Ma_Chi_Phi !== "" && (r.Nhom_Hang !== "" || r.Bo_Phan !== ""));
  } catch (_e) {
    mapNhomChiPhi = [];
  }

  return { boPhan, nhomChiPhi, mapNhomChiPhi };
}

function buildDeptCodeResolver_(dimData) {
  const aliasToCode = new Map();

  for (const bp of (dimData && dimData.boPhan) || []) {
    const code = dimNormCode_(bp.Ma_Bo_Phan);
    const nameKey = dimNormKey_(bp.Ten_Bo_Phan);
    if (!code) continue;

    aliasToCode.set(code, code);
    if (nameKey) {
      aliasToCode.set(nameKey, code);
      const shortName = nameKey.replace(/^BỘ\s+PHẬN\s+/, "").trim();
      if (shortName) aliasToCode.set(shortName, code);
    }
  }

  return function resolveDeptCode(rawDept) {
    const key = dimNormKey_(rawDept);
    if (!key) return "";
    if (aliasToCode.has(key)) return aliasToCode.get(key);
    const stripped = key.replace(/^BỘ\s+PHẬN\s+/, "").trim();
    if (aliasToCode.has(stripped)) return aliasToCode.get(stripped);
    return key;
  };
}

function buildCostCenterResolver_(dimData, catalogByCode, resolveDeptCode) {
  const validCostCodes = new Set();
  const costNameToCode = new Map();
  const pairMap = new Map();
  const groupOnlyMap = new Map();
  const compactEntries = [];

  for (const cp of (dimData && dimData.nhomChiPhi) || []) {
    const cpCode = dimNormCode_(cp.Ma_Chi_Phi);
    if (!cpCode) continue;
    validCostCodes.add(cpCode);
    const cpNameKey = dimNormKey_(cp.Ten_Nhom_Chi_Phi);
    if (cpNameKey && !costNameToCode.has(cpNameKey)) {
      costNameToCode.set(cpNameKey, cpCode);
    }
  }

  for (const m of (dimData && dimData.mapNhomChiPhi) || []) {
    const cpCode = dimNormCode_(m.Ma_Chi_Phi);
    if (!cpCode) continue;
    validCostCodes.add(cpCode);

    const grpKey = dimNormKey_(m.Nhom_Hang);
    const deptKey = resolveDeptCode(m.Bo_Phan);
    const compKey = compactGroupKey_(m.Nhom_Hang);

    if (grpKey && deptKey) {
      pairMap.set(`${grpKey}::${deptKey}`, cpCode);
    }
    if (grpKey && !groupOnlyMap.has(grpKey)) {
      groupOnlyMap.set(grpKey, cpCode);
    }
    if (compKey) {
      compactEntries.push({ cpCode, deptKey, compKey });
    }
  }

  function resolveExplicitCostCode(rawCostVal) {
    const norm = dimNormKey_(rawCostVal);
    if (!norm) return "";
    if (validCostCodes.has(norm)) return norm;

    const prefixMatch = norm.match(/^([A-Z0-9_-]+)\s*[-:|]/);
    if (prefixMatch && validCostCodes.has(prefixMatch[1])) {
      return prefixMatch[1];
    }

    if (costNameToCode.has(norm)) {
      return costNameToCode.get(norm);
    }
    return "";
  }

  function resolveCostCodeByCatalog(codeKey, deptOverride) {
    const cat = catalogByCode.get(normCode_(codeKey));
    const rawGroup = cat ? cat.itemGroup : "";
    const grpKey = dimNormKey_(rawGroup);
    const compKey = compactGroupKey_(rawGroup);
    const deptKey = resolveDeptCode(deptOverride) || resolveDeptCode(cat ? cat.dept : "");

    if (grpKey && deptKey) {
      const hitPair = pairMap.get(`${grpKey}::${deptKey}`);
      if (hitPair) return hitPair;
    }

    if (compKey && deptKey) {
      const hitCompactPair = compactEntries.find(
        (e) =>
          e.deptKey === deptKey &&
          (e.compKey === compKey || e.compKey.includes(compKey) || compKey.includes(e.compKey))
      );
      if (hitCompactPair) return hitCompactPair.cpCode;
    }

    if (grpKey && groupOnlyMap.has(grpKey)) {
      return groupOnlyMap.get(grpKey);
    }

    if (compKey) {
      const hitCompactAny = compactEntries.find(
        (e) => e.compKey === compKey || e.compKey.includes(compKey) || compKey.includes(e.compKey)
      );
      if (hitCompactAny) return hitCompactAny.cpCode;
    }

    return "CHUA_PHAN_CP";
  }

  function resolveForTransaction(rawCostVal, codeKey, deptOverride) {
    const explicit = resolveExplicitCostCode(rawCostVal);
    if (explicit) return explicit;
    return resolveCostCodeByCatalog(codeKey, deptOverride);
  }

  return {
    resolveExplicitCostCode,
    resolveCostCodeByCatalog,
    resolveForTransaction
  };
}

function writeDimTableV4_(targetSpreadsheetId, targetSheetName, headers, rows) {
  const ssTarget = SpreadsheetApp.openById(targetSpreadsheetId);
  let shTarget = ssTarget.getSheetByName(targetSheetName);
  if (!shTarget) {
    shTarget = ssTarget.insertSheet(targetSheetName);
  }

  const matrix = [
    headers,
    ...rows.map((obj) => headers.map((col) => (obj[col] !== undefined && obj[col] !== null ? obj[col] : "")))
  ];

  const lastRow = matrix.length;
  const lastColLetter = dimColToLetter_(headers.length);
  const updateRange = `${targetSheetName}!A1:${lastColLetter}${lastRow}`;

  Sheets.Spreadsheets.Values.update(
    {
      range: updateRange,
      majorDimension: "ROWS",
      values: matrix
    },
    targetSpreadsheetId,
    updateRange,
    { valueInputOption: "USER_ENTERED" }
  );

  const maxRows = shTarget.getMaxRows();
  if (maxRows > lastRow) {
    const clearRange = `${targetSheetName}!A${lastRow + 1}:${lastColLetter}${maxRows}`;
    Sheets.Spreadsheets.Values.clear({}, targetSpreadsheetId, clearRange);
  }
}

function syncDimTablesToTargetFile(targetSpreadsheetId, dimData, cfg = {}) {
  if (!targetSpreadsheetId || !dimData) return [];

  const boPhanSheetName = cfg.DIM_BO_PHAN_SHEET || SYNTHESIS_SHEETS.DIM_BO_PHAN || DIM_CATALOG_DEFAULTS.TARGET_BO_PHAN_SHEET;
  const nhomCpSheetName = cfg.DIM_NHOM_CP_SHEET || SYNTHESIS_SHEETS.DIM_NHOM_CP || DIM_CATALOG_DEFAULTS.TARGET_NHOM_CP_SHEET;
  const mapNhomCpSheetName = cfg.DIM_MAP_NHOM_CP_SHEET || SYNTHESIS_SHEETS.DIM_MAP_NHOM_CP || DIM_CATALOG_DEFAULTS.TARGET_MAP_NHOM_CP_SHEET;
  const results = [];

  if (Array.isArray(dimData.boPhan) && dimData.boPhan.length > 0) {
    writeDimTableV4_(
      targetSpreadsheetId,
      boPhanSheetName,
      DIM_CATALOG_DEFAULTS.BO_PHAN_HEADERS,
      dimData.boPhan
    );
    results.push(`${boPhanSheetName}: ${dimData.boPhan.length} dòng`);
  }

  if (Array.isArray(dimData.nhomChiPhi) && dimData.nhomChiPhi.length > 0) {
    writeDimTableV4_(
      targetSpreadsheetId,
      nhomCpSheetName,
      DIM_CATALOG_DEFAULTS.NHOM_CP_HEADERS,
      dimData.nhomChiPhi
    );
    results.push(`${nhomCpSheetName}: ${dimData.nhomChiPhi.length} dòng`);
  }

  if (Array.isArray(dimData.mapNhomChiPhi) && dimData.mapNhomChiPhi.length > 0) {
    writeDimTableV4_(
      targetSpreadsheetId,
      mapNhomCpSheetName,
      DIM_CATALOG_DEFAULTS.MAP_NHOM_CP_HEADERS,
      dimData.mapNhomChiPhi
    );
    results.push(`${mapNhomCpSheetName}: ${dimData.mapNhomChiPhi.length} dòng`);
  }

  return results;
}

function shouldSyncDimToKiemHang_(options, cfg) {
  if (typeof options.syncToKiemHang === "boolean") {
    return options.syncToKiemHang;
  }
  if (cfg && cfg.SYNC_DIM_TO_KIEM_HANG !== undefined && String(cfg.SYNC_DIM_TO_KIEM_HANG).trim() !== "") {
    return toBool(cfg.SYNC_DIM_TO_KIEM_HANG);
  }
  return true;
}

function syncDimensionTables(options = {}) {
  const lock = LockService.getDocumentLock();
  lock.waitLock(15000);
  try {
    const ss = options.ss || SpreadsheetApp.getActiveSpreadsheet();
    const cfg = options.cfg || readConfigMap(ss);
    const sourceSheetName = options.sourceSheetName || cfg.DIM_SOURCE_SHEET || SYNTHESIS_SHEETS.DIM_TABLE || DIM_CATALOG_DEFAULTS.SOURCE_SHEET;

    const dimData = readDimTablesFromSheet(ss, sourceSheetName);
    const summary = [];

    const targetIds = [];
    if (options.targetSpreadsheetId) targetIds.push({ label: "Đích tùy chọn", id: options.targetSpreadsheetId });
    if (cfg.MUA_HANG_FILE_ID) targetIds.push({ label: "Mua Hàng", id: cfg.MUA_HANG_FILE_ID });
    if (shouldSyncDimToKiemHang_(options, cfg) && cfg.KIEM_HANG_FILE_ID) {
      targetIds.push({ label: "Kiểm Hàng", id: cfg.KIEM_HANG_FILE_ID });
    }

    const uniqueIds = new Set();
    for (const t of targetIds) {
      if (!t.id || uniqueIds.has(t.id)) continue;
      uniqueIds.add(t.id);
      const written = syncDimTablesToTargetFile(t.id, dimData, cfg);
      if (written.length > 0) {
        summary.push(`${t.label} -> ${written.join(", ")}`);
      }
    }

    if (!options.silent) {
      try {
        SpreadsheetApp.getUi().alert(
          "Đồng bộ bảng chiều hoàn tất",
          summary.length > 0 ? summary.join("\n") : "Không có dữ liệu hoặc chưa cấu hình file đích.",
          SpreadsheetApp.getUi().ButtonSet.OK
        );
      } catch (e) {
        Logger.log(summary.join(" | "));
      }
    }

    return {
      boPhanCount: dimData.boPhan.length,
      nhomChiPhiCount: dimData.nhomChiPhi.length,
      mapNhomChiPhiCount: dimData.mapNhomChiPhi.length,
      summary
    };
  } finally {
    lock.releaseLock();
  }
}

function syncCatalogToSingleTargetSheet(targetSheet, catalogList, options = {}) {
  if (!targetSheet || catalogList.length === 0) return 0;
  const hMap = getHeaderIndexMap(targetSheet);
  if (typeof hMap["Ma_Hang"] !== "number") return 0;

  const preserveExistingDept = options.preserveExistingDept !== false;
  const lastRow = targetSheet.getLastRow();
  const lastCol = targetSheet.getLastColumn();

  const matrix = lastRow > 1
    ? targetSheet.getRange(2, 1, lastRow - 1, lastCol).getValues()
    : [];

  const rowIndexInMatrix = new Map();
  matrix.forEach((r, idx) => {
    const cKey = normCode_(r[hMap["Ma_Hang"]]);
    if (cKey && !rowIndexInMatrix.has(cKey)) {
      rowIndexInMatrix.set(cKey, idx);
    }
  });

  let processed = 0;
  const appendedRows = [];

  catalogList.forEach((item, idx) => {
    const groupValue = item.itemGroup || "";
    const deptValue = item.dept || options.defaultDept || "";
    const statusValue = typeof item.active === "boolean" ? item.active : true;
    const priceValue = item.fallbackPrice > 0 ? item.fallbackPrice : "";
    const sortValue = typeof item.sortOrder === "number" && isFinite(item.sortOrder)
      ? item.sortOrder
      : idx + 1;
    const mIdx = rowIndexInMatrix.get(item.codeKey);

    if (typeof mIdx === "number") {
      const r = matrix[mIdx];
      if (typeof hMap["Ten_Hang"] === "number" && item.name) {
        r[hMap["Ten_Hang"]] = item.name;
      }
      if (typeof hMap["Nhom_Hang"] === "number") {
        r[hMap["Nhom_Hang"]] = groupValue;
      }
      if (typeof hMap["Bo_Phan"] === "number" && deptValue) {
        const curDept = dimNormCode_(r[hMap["Bo_Phan"]]);
        if (!preserveExistingDept || !curDept) {
          r[hMap["Bo_Phan"]] = deptValue;
        }
      }
      if (typeof hMap["DVT_Chuan"] === "number" && item.baseUnit) {
        r[hMap["DVT_Chuan"]] = item.baseUnit;
      }
      if (typeof hMap["Trang_Thai"] === "number") {
        r[hMap["Trang_Thai"]] = statusValue;
      }
      if (typeof hMap["Thu_Tu"] === "number") {
        r[hMap["Thu_Tu"]] = sortValue;
      }
      if (typeof hMap["Don_Gia"] === "number" && priceValue !== "") {
        r[hMap["Don_Gia"]] = priceValue;
      }
      processed += 1;
    } else {
      const rowArr = new Array(lastCol).fill("");
      rowArr[hMap["Ma_Hang"]] = item.code;
      if (typeof hMap["Ten_Hang"] === "number") rowArr[hMap["Ten_Hang"]] = item.name;
      if (typeof hMap["Nhom_Hang"] === "number") rowArr[hMap["Nhom_Hang"]] = groupValue;
      if (typeof hMap["Bo_Phan"] === "number" && deptValue) rowArr[hMap["Bo_Phan"]] = deptValue;
      if (typeof hMap["DVT_Chuan"] === "number") rowArr[hMap["DVT_Chuan"]] = item.baseUnit;
      if (typeof hMap["Trang_Thai"] === "number") rowArr[hMap["Trang_Thai"]] = statusValue;
      if (typeof hMap["Thu_Tu"] === "number") rowArr[hMap["Thu_Tu"]] = sortValue;
      if (typeof hMap["Don_Gia"] === "number" && priceValue !== "") rowArr[hMap["Don_Gia"]] = priceValue;
      appendedRows.push(rowArr);
      processed += 1;
    }
  });

  if (matrix.length > 0) {
    targetSheet.getRange(2, 1, matrix.length, lastCol).setValues(matrix);
  }
  if (appendedRows.length > 0) {
    targetSheet.getRange(targetSheet.getLastRow() + 1, 1, appendedRows.length, lastCol).setValues(appendedRows);
  }

  return processed;
}

function syncCatalogToSourcesInternal(ss, cfg, catalogList) {
  const summary = [];
  const preserveDept = !toBool(cfg.GHI_DE_BO_PHAN);

  if (cfg.MUA_HANG_FILE_ID) {
    const buySs = SpreadsheetApp.openById(cfg.MUA_HANG_FILE_ID);
    const buyCatName = cfg.MUA_HANG_CATALOG_SHEET || "DM_HANG_HOA";
    const buyCatSh = buySs.getSheetByName(buyCatName);
    if (buyCatSh) {
      const n = syncCatalogToSingleTargetSheet(buyCatSh, catalogList, {
        preserveExistingDept: preserveDept
      });
      summary.push(`Mua Hàng (${buyCatName}): ${n} dòng`);
    }
  }

  if (cfg.KIEM_HANG_FILE_ID) {
    const cntSs = SpreadsheetApp.openById(cfg.KIEM_HANG_FILE_ID);
    const cntCatName = cfg.KIEM_HANG_CATALOG_SHEET || "Danh_Muc_Hang";
    const cntCatSh = cntSs.getSheetByName(cntCatName);
    if (cntCatSh) {
      const n = syncCatalogToSingleTargetSheet(cntCatSh, catalogList, {
        preserveExistingDept: preserveDept
      });
      summary.push(`Kiểm Hàng (${cntCatName}): ${n} dòng`);
    }
  }

  const dimRes = syncDimensionTables({
    ss,
    cfg,
    syncToKiemHang: shouldSyncDimToKiemHang_({}, cfg),
    silent: true
  });
  if (dimRes && Array.isArray(dimRes.summary) && dimRes.summary.length > 0) {
    summary.push(...dimRes.summary);
  }

  return summary;
}

function syncCatalogToSources() {
  const lock = LockService.getDocumentLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const cfg = readConfigMap(ss);
    const { list: catalogList } = readCatalogList(ss);
    if (catalogList.length === 0) {
      throw new Error("Tab DM_HH_NVL chưa có dữ liệu mặt hàng.");
    }

    const summary = syncCatalogToSourcesInternal(ss, cfg, catalogList);
    try {
      SpreadsheetApp.getUi().alert(
        "Đồng bộ catalog hoàn tất",
        summary.length > 0 ? summary.join("\n") : "Không tìm thấy tab danh mục đích để đồng bộ.",
        SpreadsheetApp.getUi().ButtonSet.OK
      );
    } catch (e) {
      Logger.log(summary.join(" | "));
    }
  } finally {
    lock.releaseLock();
  }
}

function csvEscape(val) {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function exportAvgPriceCsv() {
  const lock = LockService.getDocumentLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const cfg = readConfigMap(ss);
    const rawPeriod = cfg.KY_THANG || cfg.KY_NAY;
    const period = normalizePeriodYM(rawPeriod) || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM");

    const sh = ss.getSheetByName(SYNTHESIS_SHEETS.AVG_PRICE);
    if (!sh || sh.getLastRow() < 2) {
      throw new Error("Tab GIA_BINH_QUAN chưa có dữ liệu.");
    }

    const hMap = getHeaderIndexMap(sh);
    const rows = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
    const headers = [
      "Ky_Thang",
      "Ma_Hang",
      "Ten_Hang",
      "Bo_Phan",
      "DVT_Chuan",
      "SL_Nhap_Thang",
      "GT_Nhap_Thang",
      "Don_Gia_BQ_Thang",
      "Don_Gia_Tham_Chieu",
      "Nguon_Gia"
    ];

    const lines = [headers.join(",")];
    for (const r of rows) {
      const ym = normalizePeriodYM(r[hMap["Ky_Thang"]]);
      if (ym !== period) continue;

      const line = headers.map((col) => {
        if (col === "Ky_Thang") return csvEscape(ym);
        const idx = hMap[col];
        const val = typeof idx === "number" ? r[idx] : "";
        return csvEscape(val);
      }).join(",");
      lines.push(line);
    }

    const csvContent = "\uFEFF" + lines.join("\r\n");
    const fileName = `gia_binh_quan_${period}.csv`;
    const blob = Utilities.newBlob(csvContent, "text/csv; charset=utf-8", fileName);
    const folder = cfg.EXPORT_FOLDER_ID ? DriveApp.getFolderById(cfg.EXPORT_FOLDER_ID) : DriveApp.getRootFolder();

    const existing = folder.getFilesByName(fileName);
    while (existing.hasNext()) {
      existing.next().setTrashed(true);
    }
    const file = folder.createFile(blob);

    try {
      SpreadsheetApp.getUi().alert("Xuất bảng giá CSV hoàn tất", `Đã lưu file: ${file.getName()}`, SpreadsheetApp.getUi().ButtonSet.OK);
    } catch (e) {
      Logger.log("Exported CSV: " + file.getId());
    }
  } finally {
    lock.releaseLock();
  }
}

function readAdjustmentsByPeriod(ss, targetPeriod, catalogByCode, resolveDeptCode, costResolver) {
  const book = ss || SpreadsheetApp.getActiveSpreadsheet();
  const sh = book.getSheetByName(SYNTHESIS_SHEETS.ADJUSTMENT);
  const adjByKey = new Map();
  if (!sh || sh.getLastRow() < 2) return adjByKey;

  const hMap = getHeaderIndexMap(sh);
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
  const costColIdx = typeof hMap["Ma_Chi_Phi"] === "number"
    ? hMap["Ma_Chi_Phi"]
    : hMap["Nhom_Chi_Phi"];

  for (const r of rows) {
    const ym = normalizePeriodYM(r[hMap["Ky_Thang"]] || r[hMap["Ngay"]]);
    if (ym !== targetPeriod) continue;

    const rawCode = String(r[hMap["Ma_Hang"]] ?? "").trim();
    const codeKey = normCode_(rawCode);
    if (!codeKey) continue;

    const cat = catalogByCode.get(codeKey);
    const code = (cat && cat.code) || rawCode;
    const dept = resolveDeptCode(r[hMap["Bo_Phan"]]) || resolveDeptCode(cat ? cat.dept : "");
    const itemGroup = (cat && cat.itemGroup) || "";
    const rawAdjCost = typeof costColIdx === "number" ? r[costColIdx] : "";
    const costCode = costResolver.resolveForTransaction(rawAdjCost, codeKey, dept);

    const sl = round4(r[hMap["SL_Dieu_Chinh"]]);
    const rawGt = r[hMap["GT_Dieu_Chinh"]];
    const hasExplicitGt = rawGt !== "" && rawGt !== null && isFinite(Number(rawGt));
    const gtExplicit = hasExplicitGt ? round4(rawGt) : null;

    const key = `${costCode}::${codeKey}::${dept}`;
    const cur = adjByKey.get(key) || {
      costCode,
      code,
      codeKey,
      dept,
      itemGroup,
      name: cat ? cat.name : "",
      baseUnit: cat ? cat.baseUnit : "",
      sl: 0,
      gtExplicit: 0,
      hasExplicitGt: false
    };

    cur.sl = round4(cur.sl + sl);
    if (hasExplicitGt) {
      cur.gtExplicit = round4(cur.gtExplicit + gtExplicit);
      cur.hasExplicitGt = true;
    }
    adjByKey.set(key, cur);
  }

  return adjByKey;
}

function runMonthlySynthesis() {
  const lock = LockService.getDocumentLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const cfg = readConfigMap(ss);
    const { list: catalogList, map: catalogByCode } = readCatalogList(ss);
    const dimData = readDimTablesFromSheet(ss, cfg.DIM_SOURCE_SHEET || SYNTHESIS_SHEETS.DIM_TABLE);
    const resolveDeptCode = buildDeptCodeResolver_(dimData);
    const costResolver = buildCostCenterResolver_(dimData, catalogByCode, resolveDeptCode);

    const buyFileId = cfg.MUA_HANG_FILE_ID;
    const countFileId = cfg.KIEM_HANG_FILE_ID;
    const buySheetName = cfg.MUA_HANG_SHEET || "Transaction";
    const countSheetName = cfg.KIEM_HANG_SHEET || "Form_Responses_1";
    const rawPeriod = cfg.KY_THANG || cfg.KY_NAY;
    const period = normalizePeriodYM(rawPeriod) || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM");
    const rawPrevPeriod = cfg.KY_THANG_TRUOC || cfg.KY_TRUOC;
    const prevPeriod = normalizePeriodYM(rawPrevPeriod) || prevPeriodYM(period);

    if (!buyFileId || !countFileId) {
      throw new Error("Vui lòng điền MUA_HANG_FILE_ID và KIEM_HANG_FILE_ID trong tab CONFIG.");
    }

    const buySh = SpreadsheetApp.openById(buyFileId).getSheetByName(buySheetName);
    const countSh = SpreadsheetApp.openById(countFileId).getSheetByName(countSheetName);
    if (!buySh) throw new Error(`Không tìm thấy tab ${buySheetName} ở file Mua Hàng.`);
    if (!countSh) throw new Error(`Không tìm thấy tab ${countSheetName} ở file Kiểm Hàng.`);

    const buyMap = getHeaderIndexMap(buySh);
    const buyRaw = buySh.getLastRow() > 1
      ? buySh.getRange(2, 1, buySh.getLastRow() - 1, buySh.getLastColumn()).getValues()
      : [];

    const useNetCost = toBool(cfg.TINH_CHI_PHI_NET);
    const stgBuyRows = [];
    const receiveByKey = new Map();
    const latestPriceByCode = new Map();

    const loaiColIdx = typeof buyMap["Loai_Giao_Dich"] === "number"
      ? buyMap["Loai_Giao_Dich"]
      : buyMap["Loai"];
    const taxColIdx = typeof buyMap["Thue_Suat"] === "number"
      ? buyMap["Thue_Suat"]
      : buyMap["TS"];
    const voucherColIdx = typeof buyMap["Ma_Phieu"] === "number"
      ? buyMap["Ma_Phieu"]
      : buyMap["So_Phieu"];
    const buyCostColIdx = typeof buyMap["Ma_Chi_Phi"] === "number"
      ? buyMap["Ma_Chi_Phi"]
      : buyMap["Nhom_Chi_Phi"];

    for (const r of buyRaw) {
      const loai = typeof loaiColIdx === "number" ? String(r[loaiColIdx] ?? "").trim().toLowerCase() : "";
      if (!loai.includes("nhận hàng") && !loai.includes("nhan hang") && loai !== "receive") {
        continue;
      }

      const ngayStr = formatDateYMD(r[buyMap["Ngay"]]);
      const ym = normalizePeriodYM(ngayStr);
      const rawCode = String(r[buyMap["Ma_Hang"]] ?? "").trim();
      const codeKey = normCode_(rawCode);
      if (!ym || !codeKey) continue;

      const cat = catalogByCode.get(codeKey);
      const code = (cat && cat.code) || rawCode;
      const name = (cat && cat.name) || String(r[buyMap["Ten_Hang"]] ?? "").trim();
      const dept = resolveDeptCode(r[buyMap["Bo_Phan"]]) || resolveDeptCode(cat ? cat.dept : "");
      const itemGroup = (cat && cat.itemGroup) || "";

      const rawTxCost = typeof buyCostColIdx === "number" ? r[buyCostColIdx] : "";
      const costCode = costResolver.resolveForTransaction(rawTxCost, codeKey, dept);

      const qtyIn = round4(r[buyMap["SL_Nhap"]]);
      const slQuyDoi = round4(r[buyMap["SL_Quy_Doi"]]);
      const donGiaRaw = round4(r[buyMap["Don_Gia"]]);
      const thanhTienRaw = round4(r[buyMap["Thanh_Tien"]]);
      const thanhTienGross = thanhTienRaw > 0 ? thanhTienRaw : round4(qtyIn * donGiaRaw);
      const taxRate = typeof taxColIdx === "number" ? parseTaxRate_(r[taxColIdx]) : 0;
      const voucherCode = typeof voucherColIdx === "number" ? String(r[voucherColIdx] ?? "").trim() : "";

      const tienHangNet = taxRate > 0 ? round4(thanhTienGross / (1 + taxRate)) : thanhTienGross;
      const giaTriTinh = useNetCost ? tienHangNet : thanhTienGross;
      const donGiaTinh = useNetCost && slQuyDoi > 0
        ? round4(giaTriTinh / slQuyDoi)
        : (donGiaRaw > 0 ? donGiaRaw : (slQuyDoi > 0 ? round4(thanhTienGross / slQuyDoi) : 0));

      const vendor = String(r[buyMap["Nguoi_Ban"]] ?? "").trim();
      const staff = String(r[buyMap["Nguoi_Thuc_Hien"]] ?? "").trim();

      if (slQuyDoi <= 0 && thanhTienGross <= 0) continue;

      if (ym === period) {
        stgBuyRows.push([
          ym,
          ngayStr,
          voucherCode,
          code,
          name,
          dept,
          costCode,
          slQuyDoi,
          donGiaTinh,
          thanhTienGross,
          taxRate,
          tienHangNet,
          vendor,
          staff
        ]);
      }

      if (ym <= period && donGiaTinh > 0) {
        latestPriceByCode.set(codeKey, donGiaTinh);
      }

      if (ym === period || ym === prevPeriod) {
        const key = `${ym}::${costCode}::${codeKey}::${dept}`;
        const cur = receiveByKey.get(key) || {
          ym, costCode, code, codeKey, name, dept, itemGroup, sl: 0, gt: 0
        };
        cur.sl = round4(cur.sl + slQuyDoi);
        cur.gt = round4(cur.gt + giaTriTinh);
        if (!cur.name && name) cur.name = name;
        receiveByKey.set(key, cur);
      }
    }

    const cntMap = getHeaderIndexMap(countSh);
    const cntRaw = countSh.getLastRow() > 1
      ? countSh.getRange(2, 1, countSh.getLastRow() - 1, countSh.getLastColumn()).getValues()
      : [];

    const stgCntRows = [];
    const countByKey = new Map();

    for (const r of cntRaw) {
      const ym = normalizePeriodYM(r[cntMap["Ky_Kiem_Ke"]]);
      const rawCode = String(r[cntMap["Ma_Hang"]] ?? "").trim();
      const codeKey = normCode_(rawCode);
      if (!ym || !codeKey) continue;

      const cat = catalogByCode.get(codeKey);
      const code = (cat && cat.code) || rawCode;
      const tsRaw = r[cntMap["Timestamp"]];
      const tsTime = tsRaw instanceof Date ? tsRaw.getTime() : new Date(String(tsRaw || "")).getTime() || 0;
      const tsText = formatDateTime(tsRaw);
      const name = (cat && cat.name) || String(r[cntMap["Ten_Hang"]] ?? "").trim();
      const dept = resolveDeptCode(r[cntMap["Bo_Phan"]]) || resolveDeptCode(cat ? cat.dept : "");
      const itemGroup = (cat && cat.itemGroup) || "";
      const costCode = costResolver.resolveCostCodeByCatalog(codeKey, dept);
      const baseUnit = (typeof cntMap["DVT_Chuan"] === "number" ? String(r[cntMap["DVT_Chuan"]] ?? "").trim() : "")
        || (cat ? cat.baseUnit : "");
      const qty = round4(r[cntMap["So_Luong_Quy_Doi"]]);
      const checker = String(r[cntMap["Nguoi_Kiem"]] ?? "").trim();

      if (ym === period) {
        stgCntRows.push([ym, tsText, code, name, dept, costCode, baseUnit, qty, checker]);
      }

      if (ym === period || ym === prevPeriod) {
        const key = `${ym}::${costCode}::${codeKey}::${dept}`;
        const prev = countByKey.get(key);
        if (!prev || tsTime >= prev.tsTime) {
          countByKey.set(key, { ym, costCode, code, codeKey, name, dept, itemGroup, baseUnit, qty, tsTime });
        }
      }
    }

    const adjByKey = readAdjustmentsByPeriod(ss, period, catalogByCode, resolveDeptCode, costResolver);

    const avgByCodePeriod = new Map();
    const allCodeKeys = new Set();
    const itemMetaByCode = new Map();

    for (const [codeKey, cat] of catalogByCode.entries()) {
      const groupVal = cat.itemGroup || "";
      itemMetaByCode.set(codeKey, {
        code: cat.code,
        name: cat.name,
        dept: resolveDeptCode(cat.dept || ""),
        baseUnit: cat.baseUnit,
        itemGroup: groupVal,
        costGroup: groupVal,
        fallbackPrice: cat.fallbackPrice
      });
      allCodeKeys.add(codeKey);
    }

    for (const v of receiveByKey.values()) {
      allCodeKeys.add(v.codeKey);
      const baseMeta = itemMetaByCode.get(v.codeKey) || {
        code: v.code, name: "", dept: "", baseUnit: "", itemGroup: "", costGroup: "", fallbackPrice: 0
      };
      itemMetaByCode.set(v.codeKey, {
        ...baseMeta,
        name: baseMeta.name || v.name,
        dept: baseMeta.dept || v.dept
      });

      const k = `${v.ym}::${v.codeKey}`;
      const cur = avgByCodePeriod.get(k) || { sl: 0, gt: 0 };
      cur.sl = round4(cur.sl + v.sl);
      cur.gt = round4(cur.gt + v.gt);
      avgByCodePeriod.set(k, cur);
    }

    for (const v of countByKey.values()) {
      allCodeKeys.add(v.codeKey);
      const baseMeta = itemMetaByCode.get(v.codeKey) || {
        code: v.code, name: "", dept: "", baseUnit: "", itemGroup: "", costGroup: "", fallbackPrice: 0
      };
      itemMetaByCode.set(v.codeKey, {
        ...baseMeta,
        name: baseMeta.name || v.name,
        dept: baseMeta.dept || v.dept,
        baseUnit: baseMeta.baseUnit || v.baseUnit || ""
      });
    }

    for (const v of adjByKey.values()) {
      allCodeKeys.add(v.codeKey);
    }

    const avgPriceRows = [];
    const sortedCodeKeys = Array.from(allCodeKeys).sort((a, b) =>
      compareCodesByCatalogOrder_(a, b, catalogByCode)
    );

    for (const codeKey of sortedCodeKeys) {
      const meta = itemMetaByCode.get(codeKey) || {
        code: codeKey, name: "", dept: "", baseUnit: "", itemGroup: "", costGroup: "", fallbackPrice: 0
      };
      const curStats = avgByCodePeriod.get(`${period}::${codeKey}`) || { sl: 0, gt: 0 };
      const prevStats = avgByCodePeriod.get(`${prevPeriod}::${codeKey}`) || { sl: 0, gt: 0 };

      const curAvg = curStats.sl > 0 ? round4(curStats.gt / curStats.sl) : 0;
      const prevAvg = prevStats.sl > 0 ? round4(prevStats.gt / prevStats.sl) : 0;
      const lastPrice = round4(latestPriceByCode.get(codeKey) || 0);
      const fallbackPrice = round4(meta.fallbackPrice || 0);

      let refPrice = 0;
      let src = "CHUA_CO_GIA";
      if (curAvg > 0) {
        refPrice = curAvg;
        src = "BQ_THANG_NAY";
      } else if (prevAvg > 0) {
        refPrice = prevAvg;
        src = "BQ_THANG_TRUOC";
      } else if (lastPrice > 0) {
        refPrice = lastPrice;
        src = "DON_GIA_GAN_NHAT";
      } else if (fallbackPrice > 0) {
        refPrice = fallbackPrice;
        src = "GIA_FALLBACK_DM_HH_NVL";
      }

      avgByCodePeriod.set(`${period}::${codeKey}::RESOLVED`, {
        sl: curStats.sl,
        gt: curStats.gt,
        avg: curAvg,
        refPrice,
        src
      });

      avgPriceRows.push([
        period,
        meta.code,
        meta.name,
        meta.dept,
        meta.baseUnit || "",
        curStats.sl,
        curStats.gt,
        curAvg,
        refPrice,
        src
      ]);
    }

    const reportKeys = new Set();
    for (const v of receiveByKey.values()) {
      if (v.ym === period) reportKeys.add(`${v.costCode}::${v.codeKey}::${v.dept}`);
    }
    for (const v of countByKey.values()) {
      if (v.ym === period || v.ym === prevPeriod) reportKeys.add(`${v.costCode}::${v.codeKey}::${v.dept}`);
    }
    for (const k of adjByKey.keys()) {
      reportKeys.add(k);
    }

    const reportRows = Array.from(reportKeys)
      .sort((kA, kB) => {
        const [costA, codeA, deptA] = kA.split("::");
        const [costB, codeB, deptB] = kB.split("::");
        const byCost = String(costA || "").localeCompare(String(costB || ""));
        if (byCost !== 0) return byCost;
        const byCode = compareCodesByCatalogOrder_(codeA, codeB, catalogByCode);
        if (byCode !== 0) return byCode;
        return String(deptA || "").localeCompare(String(deptB || ""));
      })
      .map((k) => {
        const [costCode, codeKey, dept] = k.split("::");
        const openCnt = countByKey.get(`${prevPeriod}::${costCode}::${codeKey}::${dept}`);
        const closeCnt = countByKey.get(`${period}::${costCode}::${codeKey}::${dept}`);
        const buyCur = receiveByKey.get(`${period}::${costCode}::${codeKey}::${dept}`);
        const adjCur = adjByKey.get(k);
        const meta = itemMetaByCode.get(codeKey) || {
          code: codeKey, name: "", baseUnit: "", itemGroup: "", costGroup: "", fallbackPrice: 0
        };
        const priceInfo = avgByCodePeriod.get(`${period}::${codeKey}::RESOLVED`) || {
          sl: 0, gt: 0, avg: 0, refPrice: 0
        };

        const code = meta.code
          || (closeCnt && closeCnt.code)
          || (buyCur && buyCur.code)
          || (openCnt && openCnt.code)
          || (adjCur && adjCur.code)
          || codeKey;
        const name = meta.name
          || (closeCnt && closeCnt.name)
          || (buyCur && buyCur.name)
          || (openCnt && openCnt.name)
          || (adjCur && adjCur.name)
          || "";
        const itemGroup = meta.itemGroup || "";
        const baseUnit = (closeCnt && closeCnt.baseUnit)
          || (openCnt && openCnt.baseUnit)
          || meta.baseUnit
          || "";

        const priceUse = priceInfo.refPrice > 0 ? priceInfo.refPrice : 0;
        const slDau = round4(openCnt ? openCnt.qty : 0);
        const slNhap = round4(buyCur ? buyCur.sl : 0);
        const slDieuChinh = round4(adjCur ? adjCur.sl : 0);
        const slCuoi = round4(closeCnt ? closeCnt.qty : 0);
        const slTieuHao = round4(slDau + slNhap + slDieuChinh - slCuoi);

        const gtDau = round4(slDau * priceUse);
        const gtNhap = round4(buyCur && buyCur.gt > 0 ? buyCur.gt : slNhap * priceUse);
        const gtDieuChinh = round4(
          adjCur && adjCur.hasExplicitGt ? adjCur.gtExplicit : slDieuChinh * priceUse
        );
        const gtCuoi = round4(slCuoi * priceUse);
        const gtTieuHao = round4(gtDau + gtNhap + gtDieuChinh - gtCuoi);

        return [
          period,
          costCode,
          code,
          name,
          dept,
          itemGroup,
          baseUnit,
          slDau,
          slNhap,
          slDieuChinh,
          slCuoi,
          slTieuHao,
          round4(priceInfo.avg),
          gtDau,
          gtNhap,
          gtDieuChinh,
          gtCuoi,
          gtTieuHao
        ];
      });

    writeRowsToSheet(
      ss,
      SYNTHESIS_SHEETS.STG_RECEIVE,
      [
        "Ky_Thang",
        "Ngay",
        "Ma_Phieu",
        "Ma_Hang",
        "Ten_Hang",
        "Bo_Phan",
        "Ma_Chi_Phi",
        "SL_Quy_Doi",
        "Don_Gia",
        "Thanh_Tien",
        "Thue_Suat",
        "Tien_Hang",
        "Nguoi_Ban",
        "Nguoi_Thuc_Hien"
      ],
      stgBuyRows
    );
    writeRowsToSheet(
      ss,
      SYNTHESIS_SHEETS.STG_COUNT,
      ["Ky_Kiem_Ke", "Timestamp", "Ma_Hang", "Ten_Hang", "Bo_Phan", "Ma_Chi_Phi", "DVT_Chuan", "So_Luong_Quy_Doi", "Nguoi_Kiem"],
      stgCntRows
    );
    writeRowsToSheet(
      ss,
      SYNTHESIS_SHEETS.AVG_PRICE,
      [
        "Ky_Thang",
        "Ma_Hang",
        "Ten_Hang",
        "Bo_Phan",
        "DVT_Chuan",
        "SL_Nhap_Thang",
        "GT_Nhap_Thang",
        "Don_Gia_BQ_Thang",
        "Don_Gia_Tham_Chieu",
        "Nguon_Gia"
      ],
      avgPriceRows
    );
    writeRowsToSheet(
      ss,
      SYNTHESIS_SHEETS.REPORT,
      [
        "Ky_Thang",
        "Ma_Chi_Phi",
        "Ma_Hang",
        "Ten_Hang",
        "Bo_Phan",
        "Nhom_Hang",
        "DVT_Chuan",
        "SL_Dau",
        "SL_Nhap",
        "SL_Dieu_Chinh",
        "SL_Cuoi",
        "SL_Tieu_Hao",
        "Don_Gia_BQ",
        "GT_Dau",
        "GT_Nhap",
        "GT_Dieu_Chinh",
        "GT_Cuoi",
        "GT_Tieu_Hao"
      ],
      reportRows
    );

    if (toBool(cfg.AUTO_SYNC_CATALOG) && catalogList.length > 0) {
      syncCatalogToSourcesInternal(ss, cfg, catalogList);
    }
  } finally {
    lock.releaseLock();
  }
}
// ```[cite: 5]

// ### Cách kiểm tra nhanh
// 1. Dán mã vào `Code.gs` của app **Tổng Hợp**, lưu lại (`Ctrl + S`)[cite: 5].
// 2. Chạy **Tổng Hợp Kho → Chạy đồng bộ & tính báo cáo tháng**, mở tab **`GIA_BINH_QUAN`** để kiểm tra cột **`E` (`DVT_Chuan`)** hiển thị đơn vị chuẩn tương ứng của từng mã hàng[cite: 5, 8].