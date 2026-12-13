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

const UOM_CONVERSION_DEFAULTS = {
  SOURCE_SHEET: "DIM_TABLE",
  SOURCE_TABLE_NAME: "UOM_Conv",
  FALLBACK_SOURCE_SHEET: "QUY_DOI_DVT",
  PRIMARY_TARGET_SHEET: "UOM_Conv",
  BUY_FALLBACK_SHEET: "DM_QUY_DOI",
  COUNT_FALLBACK_SHEET: "Quy_Doi_DVT",
  SOURCE_HEADERS: ["Ma_Hang", "Ten_DVT", "He_So", "Mac_Dinh"]
};

const EXCEPTION_CP_DEFAULTS = {
  SOURCE_SHEET: "DIM_TABLE",
  TABLE_NAME: "Ngoai_Le_CP",
  PRIMARY_TARGET_SHEET: "Ngoai_Le_CP",
  FALLBACK_TARGET_SHEET: "NGOAI_LE_CP",
  HEADERS: ["Ma_Hang", "Bo_Phan", "Ma_Chi_Phi"]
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

function getFirstColIdx_(hMap, candidates) {
  if (!hMap || !Array.isArray(candidates)) return undefined;
  for (const col of candidates) {
    if (typeof hMap[col] === "number") return hMap[col];
  }
  return undefined;
}

function getGroupColIdx_(hMap) {
  if (!hMap) return undefined;
  if (typeof hMap["Nhom_Hang"] === "number") return hMap["Nhom_Hang"];
  if (typeof hMap["Nhom_Chi_Phi"] === "number") return hMap["Nhom_Chi_Phi"];
  return undefined;
}

function getDeptOrWarehouseColIdx_(hMap) {
  if (!hMap) return undefined;
  if (typeof hMap["Kho_Hang"] === "number") return hMap["Kho_Hang"];
  if (typeof hMap["Bo_Phan"] === "number") return hMap["Bo_Phan"];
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
  const deptColIdx = getDeptOrWarehouseColIdx_(hMap);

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
      dept: typeof deptColIdx === "number" ? dimNormCode_(r[deptColIdx]) : "",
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