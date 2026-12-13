function resolveTargetSheetWithFallback_(ssTarget, preferredName, fallbackName) {
  if (preferredName && ssTarget.getSheetByName(preferredName)) {
    return { sheetName: preferredName, isFallback: false };
  }
  if (fallbackName && ssTarget.getSheetByName(fallbackName)) {
    return { sheetName: fallbackName, isFallback: true };
  }
  return {
    sheetName: preferredName || fallbackName,
    isFallback: false
  };
}

function writeRawValuesWithoutFormatting_(targetSpreadsheetId, targetSheetName, fullMatrix) {
  const ssTarget = SpreadsheetApp.openById(targetSpreadsheetId);
  let shTarget = ssTarget.getSheetByName(targetSheetName);
  if (!shTarget) {
    shTarget = ssTarget.insertSheet(targetSheetName);
  }

  const lastRow = fullMatrix.length;
  const lastCol = fullMatrix[0] ? fullMatrix[0].length : 1;
  const lastColLetter = dimColToLetter_(lastCol);
  const updateRange = `${targetSheetName}!A1:${lastColLetter}${lastRow}`;

  Sheets.Spreadsheets.Values.update(
    {
      range: updateRange,
      majorDimension: "ROWS",
      values: fullMatrix
    },
    targetSpreadsheetId,
    updateRange,
    { valueInputOption: "USER_ENTERED" }
  );

  const maxRows = shTarget.getMaxRows();
  if (maxRows > lastRow) {
    const clearRange = `${targetSheetName}!A${lastRow + 1}:${lastColLetter}${maxRows}`;
    try {
      Sheets.Spreadsheets.Values.clear({}, targetSpreadsheetId, clearRange);
    } catch (_e) {
      // Bỏ qua nếu vùng dưới bảng thuộc typed column của Google Sheets Table
    }
  }

  return targetSheetName;
}

function writeDimTableV4_(targetSpreadsheetId, targetSheetName, headers, rows) {
  const matrix = [
    headers,
    ...rows.map((obj) => headers.map((col) => (obj[col] !== undefined && obj[col] !== null ? obj[col] : "")))
  ];
  return writeRawValuesWithoutFormatting_(targetSpreadsheetId, targetSheetName, matrix);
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

function writeConversionSheetCompat_(targetSpreadsheetId, preferredSheetName, fallbackSheetName, convList) {
  const ssTarget = SpreadsheetApp.openById(targetSpreadsheetId);
  const resolved = resolveTargetSheetWithFallback_(ssTarget, preferredSheetName, fallbackSheetName);
  const targetSheetName = resolved.sheetName;

  let shTarget = ssTarget.getSheetByName(targetSheetName);
  if (!shTarget) {
    shTarget = ssTarget.insertSheet(targetSheetName);
  }

  let headers = ["Ma_Hang", "Ten_DVT", "He_So", "Mac_Dinh"];
  if (shTarget.getLastColumn() >= 1) {
    const existingHeaders = shTarget.getRange(1, 1, 1, shTarget.getLastColumn()).getValues()[0]
      .map((h) => String(h ?? "").trim())
      .filter(Boolean);
    const hasLegacyCountHeaders =
      existingHeaders.includes("DVT_Kiem") && existingHeaders.includes("He_So_Quy_Doi");
    if (hasLegacyCountHeaders) {
      headers = existingHeaders;
    }
  }

  const rowsMatrix = convList.map((item) =>
    headers.map((h) => {
      if (h === "Ma_Hang") return item.Ma_Hang;
      if (h === "Ten_DVT" || h === "DVT_Kiem") return item.Ten_DVT;
      if (h === "He_So" || h === "He_So_Quy_Doi") return item.He_So;
      if (h === "Mac_Dinh") return item.Mac_Dinh;
      return "";
    })
  );

  return writeRawValuesWithoutFormatting_(
    targetSpreadsheetId,
    targetSheetName,
    [headers, ...rowsMatrix]
  );
}

function syncExceptionCostRulesToBuy_(cfg, exceptionRules) {
  if (!cfg || !cfg.MUA_HANG_FILE_ID || !Array.isArray(exceptionRules) || exceptionRules.length === 0) {
    return "";
  }
  const ssTarget = SpreadsheetApp.openById(cfg.MUA_HANG_FILE_ID);
  const resolved = resolveTargetSheetWithFallback_(
    ssTarget,
    cfg.MUA_HANG_EXCEPTION_SHEET || EXCEPTION_CP_DEFAULTS.PRIMARY_TARGET_SHEET,
    EXCEPTION_CP_DEFAULTS.FALLBACK_TARGET_SHEET
  );
  const targetSheetName = resolved.sheetName;
  const headers = EXCEPTION_CP_DEFAULTS.HEADERS;
  const rowsMatrix = exceptionRules.map((item) => [
    item.Ma_Hang,
    item.Bo_Phan,
    item.Ma_Chi_Phi
  ]);

  writeRawValuesWithoutFormatting_(
    cfg.MUA_HANG_FILE_ID,
    targetSheetName,
    [headers, ...rowsMatrix]
  );

  return `Mua Hàng (${targetSheetName}): ${rowsMatrix.length} dòng`;
}

function syncUnitConversionsAndExceptions_(ss, cfg) {
  const summary = [];
  const sourceSheetName = cfg.DIM_SOURCE_SHEET || SYNTHESIS_SHEETS.DIM_TABLE;

  const convList = readUnitConversionsFromSheet_(ss, sourceSheetName);
  if (convList.length > 0) {
    if (cfg.MUA_HANG_FILE_ID) {
      const shBuy = writeConversionSheetCompat_(
        cfg.MUA_HANG_FILE_ID,
        cfg.MUA_HANG_CONV_SHEET || UOM_CONVERSION_DEFAULTS.PRIMARY_TARGET_SHEET,
        UOM_CONVERSION_DEFAULTS.BUY_FALLBACK_SHEET,
        convList
      );
      summary.push(`Mua Hàng (${shBuy}): ${convList.length} dòng`);
    }
    if (cfg.KIEM_HANG_FILE_ID) {
      const shCnt = writeConversionSheetCompat_(
        cfg.KIEM_HANG_FILE_ID,
        cfg.KIEM_HANG_CONV_SHEET || UOM_CONVERSION_DEFAULTS.PRIMARY_TARGET_SHEET,
        UOM_CONVERSION_DEFAULTS.COUNT_FALLBACK_SHEET,
        convList
      );
      summary.push(`Kiểm Hàng (${shCnt}): ${convList.length} dòng`);
    }
  }

  const exceptionRules = readExceptionCostRulesFromSheet_(ss, sourceSheetName);
  const excMsg = syncExceptionCostRulesToBuy_(cfg, exceptionRules);
  if (excMsg) {
    summary.push(excMsg);
  }

  return summary;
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

    const extraSummary = syncUnitConversionsAndExceptions_(ss, cfg);
    if (extraSummary.length > 0) {
      summary.push(...extraSummary);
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
      ngoaiLeChiPhiCount: dimData.ngoaiLeChiPhi.length,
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
  const deptColIdx = getDeptOrWarehouseColIdx_(hMap);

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
      if (typeof deptColIdx === "number" && deptValue) {
        const curDept = dimNormCode_(r[deptColIdx]);
        if (!preserveExistingDept || !curDept) {
          r[deptColIdx] = deptValue;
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
      if (typeof deptColIdx === "number" && deptValue) rowArr[deptColIdx] = deptValue;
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