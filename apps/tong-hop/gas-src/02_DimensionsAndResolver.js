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

function readExceptionCostRulesFromSheet_(ss, sourceSheetName) {
  const book = ss || SpreadsheetApp.getActiveSpreadsheet();
  const shName = sourceSheetName || SYNTHESIS_SHEETS.DIM_TABLE || EXCEPTION_CP_DEFAULTS.SOURCE_SHEET;
  try {
    return dimReadTableByName_(
      book,
      shName,
      EXCEPTION_CP_DEFAULTS.TABLE_NAME,
      EXCEPTION_CP_DEFAULTS.HEADERS
    )
      .map((r) => ({
        Ma_Hang: normCode_(r.Ma_Hang),
        Bo_Phan: dimNormCode_(r.Bo_Phan),
        Ma_Chi_Phi: dimNormCode_(r.Ma_Chi_Phi)
      }))
      .filter((r) => r.Ma_Hang !== "" && r.Ma_Chi_Phi !== "");
  } catch (_e) {
    return [];
  }
}

function readUnitConversionsFromSheet_(ss, sourceSheetName) {
  const book = ss || SpreadsheetApp.getActiveSpreadsheet();
  const dimSheetName = sourceSheetName || SYNTHESIS_SHEETS.DIM_TABLE || UOM_CONVERSION_DEFAULTS.SOURCE_SHEET;

  let rawRecords = [];
  try {
    rawRecords = dimReadTableByName_(
      book,
      dimSheetName,
      UOM_CONVERSION_DEFAULTS.SOURCE_TABLE_NAME,
      UOM_CONVERSION_DEFAULTS.SOURCE_HEADERS
    );
  } catch (_e) {
    rawRecords = [];
  }

  if (rawRecords.length === 0) {
    const fallbackSh = book.getSheetByName(UOM_CONVERSION_DEFAULTS.FALLBACK_SOURCE_SHEET);
    if (fallbackSh && fallbackSh.getLastRow() >= 2) {
      const hMap = getHeaderIndexMap(fallbackSh);
      const codeIdx = typeof hMap["Ma_Hang"] === "number" ? hMap["Ma_Hang"] : -1;
      const uomIdx = typeof hMap["Ten_DVT"] === "number"
        ? hMap["Ten_DVT"]
        : (typeof hMap["DVT_Kiem"] === "number" ? hMap["DVT_Kiem"] : -1);
      const factorIdx = typeof hMap["He_So"] === "number"
        ? hMap["He_So"]
        : (typeof hMap["He_So_Quy_Doi"] === "number" ? hMap["He_So_Quy_Doi"] : -1);
      const defaultIdx = typeof hMap["Mac_Dinh"] === "number" ? hMap["Mac_Dinh"] : -1;

      if (codeIdx >= 0 && uomIdx >= 0 && factorIdx >= 0) {
        const rows = fallbackSh.getRange(2, 1, fallbackSh.getLastRow() - 1, fallbackSh.getLastColumn()).getValues();
        rawRecords = rows.map((r) => ({
          Ma_Hang: r[codeIdx],
          Ten_DVT: r[uomIdx],
          He_So: r[factorIdx],
          Mac_Dinh: defaultIdx >= 0 ? r[defaultIdx] : true
        }));
      }
    }
  }

  const list = [];
  for (const r of rawRecords) {
    const code = String(r.Ma_Hang ?? "").trim();
    const uomName = String(r.Ten_DVT ?? "").trim();
    const rawFactor = r.He_So;
    const factor = rawFactor !== "" && rawFactor !== null && isFinite(Number(rawFactor))
      ? round4(rawFactor)
      : 0;
    if (!code || !uomName || factor <= 0) continue;

    const isDefault = r.Mac_Dinh === "" || r.Mac_Dinh === null || r.Mac_Dinh === undefined
      ? true
      : toBool(r.Mac_Dinh);

    list.push({
      Ma_Hang: code,
      Ten_DVT: uomName,
      He_So: factor,
      Mac_Dinh: isDefault
    });
  }

  return list;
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

  const ngoaiLeChiPhi = readExceptionCostRulesFromSheet_(book, sheetName);

  return { boPhan, nhomChiPhi, mapNhomChiPhi, ngoaiLeChiPhi };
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
  const costOrderByCode = new Map();
  const pairCandidates = new Map();
  const groupOnlyCandidates = new Map();
  const compactEntries = [];
  const exceptionByCode = new Map();

  const secondaryCountCostCodes = new Set(["M8000"]);

  ((dimData && dimData.nhomChiPhi) || []).forEach((cp, idx) => {
    const cpCode = dimNormCode_(cp.Ma_Chi_Phi);
    if (!cpCode) return;
    validCostCodes.add(cpCode);
    if (!costOrderByCode.has(cpCode)) {
      costOrderByCode.set(cpCode, idx);
    }
    const cpNameKey = dimNormKey_(cp.Ten_Nhom_Chi_Phi);
    if (cpNameKey && !costNameToCode.has(cpNameKey)) {
      costNameToCode.set(cpNameKey, cpCode);
    }
  });

  function pushCandidate_(map, key, cpCode) {
    if (!key || !cpCode) return;
    const arr = map.get(key) || [];
    if (!arr.includes(cpCode)) {
      arr.push(cpCode);
      map.set(key, arr);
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
      pushCandidate_(pairCandidates, `${grpKey}::${deptKey}`, cpCode);
    }
    if (grpKey) {
      pushCandidate_(groupOnlyCandidates, grpKey, cpCode);
    }
    if (compKey) {
      compactEntries.push({ cpCode, deptKey, compKey });
    }
  }

  for (const ex of (dimData && dimData.ngoaiLeChiPhi) || []) {
    const codeKey = normCode_(ex.Ma_Hang);
    const cpCode = dimNormCode_(ex.Ma_Chi_Phi);
    const deptKey = resolveDeptCode(ex.Bo_Phan) || "ALL";
    if (!codeKey || !cpCode) continue;
    validCostCodes.add(cpCode);
    const arr = exceptionByCode.get(codeKey) || [];
    arr.push({ deptKey, cpCode });
    exceptionByCode.set(codeKey, arr);
  }

  function pickBestCostCode_(codes, preferPrimaryForCount) {
    if (!Array.isArray(codes) || codes.length === 0) return "";
    const list = preferPrimaryForCount
      ? codes.filter((c) => !secondaryCountCostCodes.has(c))
      : codes;
    const pool = list.length > 0 ? list : codes;
    return pool.slice().sort((a, b) => {
      const ordA = costOrderByCode.has(a) ? costOrderByCode.get(a) : Number.MAX_SAFE_INTEGER;
      const ordB = costOrderByCode.has(b) ? costOrderByCode.get(b) : Number.MAX_SAFE_INTEGER;
      if (ordA !== ordB) return ordA - ordB;
      return String(a).localeCompare(String(b));
    })[0];
  }

  function resolveExplicitCostCode(rawCostVal) {
    const norm = dimNormKey_(rawCostVal);
    if (!norm || norm === "NULL" || norm === "NONE" || norm === "-") return "";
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

  function resolveCostCodeByCatalog(codeKey, deptOverride, options = {}) {
    const preferPrimaryForCount = options.forCount === true;
    const normalizedCodeKey = normCode_(codeKey);
    const cat = catalogByCode.get(normalizedCodeKey);
    const rawGroup = cat ? cat.itemGroup : "";
    const grpKey = dimNormKey_(rawGroup);
    const compKey = compactGroupKey_(rawGroup);
    const deptKey = resolveDeptCode(deptOverride) || resolveDeptCode(cat ? cat.dept : "");

    if (grpKey && deptKey) {
      const hitPair = pickBestCostCode_(pairCandidates.get(`${grpKey}::${deptKey}`), preferPrimaryForCount);
      if (hitPair) return hitPair;
    }

    if (compKey && deptKey) {
      const matchedCompact = compactEntries
        .filter(
          (e) =>
            e.deptKey === deptKey &&
            (e.compKey === compKey || e.compKey.includes(compKey) || compKey.includes(e.compKey))
        )
        .map((e) => e.cpCode);
      const hitCompactPair = pickBestCostCode_(matchedCompact, preferPrimaryForCount);
      if (hitCompactPair) return hitCompactPair;
    }

    if (grpKey) {
      const hitGroup = pickBestCostCode_(groupOnlyCandidates.get(grpKey), preferPrimaryForCount);
      if (hitGroup) return hitGroup;
    }

    if (compKey) {
      const matchedAny = compactEntries
        .filter((e) => e.compKey === compKey || e.compKey.includes(compKey) || compKey.includes(e.compKey))
        .map((e) => e.cpCode);
      const hitCompactAny = pickBestCostCode_(matchedAny, preferPrimaryForCount);
      if (hitCompactAny) return hitCompactAny;
    }

    if (!preferPrimaryForCount && exceptionByCode.has(normalizedCodeKey)) {
      const exList = exceptionByCode.get(normalizedCodeKey) || [];
      const matchedEx = exList
        .filter((e) => !deptKey || e.deptKey === "ALL" || e.deptKey === deptKey)
        .map((e) => e.cpCode);
      const hitEx = pickBestCostCode_(matchedEx, false);
      if (hitEx) return hitEx;
    }

    return "CHUA_PHAN_CP";
  }

  function resolveForTransaction(rawCostVal, codeKey, deptOverride) {
    const explicit = resolveExplicitCostCode(rawCostVal);
    if (explicit) return explicit;
    return resolveCostCodeByCatalog(codeKey, deptOverride, { forCount: false });
  }

  function resolveForCount(codeKey, deptOverride) {
    return resolveCostCodeByCatalog(codeKey, deptOverride, { forCount: true });
  }

  return {
    resolveExplicitCostCode,
    resolveCostCodeByCatalog,
    resolveForTransaction,
    resolveForCount
  };
}