const SPREADSHEET_ID = "1CDADEmJQ--k1lGYtt-xXsC4bIUdb7Df_LGpj5AkLMX0";

const SHEET_NAMES = {
  ITEMS: "DM_HANG_HOA",
  CONVERSION: "DM_QUY_DOI",
  TRANSACTION: "NHAT_KY_BAO_NHAN",
  VENDOR: "NGUOI_BAN",
  DIM_DEPT: "Dim_Bo_Phan",
  DIM_COST_GROUP: "Dim_Nhom_Chi_Phi",
  COST_EXCEPTION: "Ngoai_Le_CP",
  MAP_COST_GROUP: "MAP_NHOM_CP",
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

function normalizeHeaderKey_(rawKey) {
  return String(rawKey ?? "")
    .replace(/\uFEFF/g, "")
    .trim()
    .toLowerCase();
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

function formatVoucherDateCompact_(dateStr) {
  const digits = String(dateStr || "").replace(/\D/g, "");
  if (digits.length >= 8) return digits.slice(0, 8);
  return Utilities.formatDate(
    new Date(),
    Session.getScriptTimeZone(),
    "yyyyMMdd",
  );
}

function buildVoucherCode_(dateStr, sequence) {
  const ymd = formatVoucherDateCompact_(dateStr);
  const seqNum = Math.max(1, parseInt(sequence, 10) || 1);
  const seqStr = String(seqNum).padStart(2, "0");
  return `MH${ymd}${seqStr}`;
}

function getNextVoucherSequenceForDate_(txSheet, txMap, dateStr) {
  const ymd = formatVoucherDateCompact_(dateStr);
  const prefix = `MH${ymd}`;
  let maxSeq = 0;

  if (txSheet && txSheet.getLastRow() > 1) {
    const numRows = txSheet.getLastRow() - 1;
    const numCols = txSheet.getLastColumn();
    const rows = txSheet.getRange(2, 1, numRows, numCols).getValues();
    const voucherCol =
      typeof txMap["Ma_Phieu"] === "number"
        ? txMap["Ma_Phieu"]
        : typeof txMap["So_Phieu"] === "number"
          ? txMap["So_Phieu"]
          : -1;
    const dateCol = typeof txMap["Ngay"] === "number" ? txMap["Ngay"] : -1;
    const typeCol =
      typeof txMap["Loai_Giao_Dich"] === "number"
        ? txMap["Loai_Giao_Dich"]
        : typeof txMap["Loai"] === "number"
          ? txMap["Loai"]
          : -1;
    const noteCol =
      typeof txMap["Ghi_Chu"] === "number" ? txMap["Ghi_Chu"] : -1;

    for (const r of rows) {
      const rowMode = typeCol >= 0 ? normalizeMode(r[typeCol]) : "receive";
      if (rowMode === "order" || rowMode === "adjust") continue;

      const rowDate = dateCol >= 0 ? normalizeDateISO(r[dateCol]) : "";
      const rawVoucher =
        voucherCol >= 0 ? String(r[voucherCol] ?? "").trim() : "";
      const rawNote = noteCol >= 0 ? String(r[noteCol] ?? "").trim() : "";

      const candidates = [rawVoucher];
      const matchInNote = rawNote.match(new RegExp(`(${prefix}\\d+)`, "i"));
      if (matchInNote) candidates.push(matchInNote[1].toUpperCase());

      for (const cand of candidates) {
        if (!cand) continue;
        const upper = cand.toUpperCase();
        if (upper.startsWith(prefix)) {
          const tail = upper.slice(prefix.length).replace(/\D/g, "");
          const n = parseInt(tail, 10);
          if (!isNaN(n) && n > maxSeq) maxSeq = n;
        }
      }

      if (!rawVoucher && rowDate === dateStr) {
        maxSeq = Math.max(maxSeq, 1);
      }
    }
  }

  return maxSeq + 1;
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
  if (
    s.includes("chi phí") ||
    s.includes("chi phi") ||
    s === "expense" ||
    s.includes("nhận hàng") ||
    s.includes("nhan hang") ||
    s === "receive"
  ) {
    return "receive";
  }
  return "order";
}

function parseExpenseNoteBackend_(rawNote, fallbackName, fallbackUnit) {
  const clean = String(rawNote ?? "").trim();
  if (!clean) {
    return {
      name: String(fallbackName ?? "").trim(),
      unitLabel: String(fallbackUnit ?? "").trim(),
    };
  }
  const match = clean.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (match) {
    const parsedName = String(match[1] || "").trim();
    const parsedUnit = String(match[2] || "").trim();
    return {
      name: parsedName || String(fallbackName ?? "").trim(),
      unitLabel: parsedUnit || String(fallbackUnit ?? "").trim(),
    };
  }
  return {
    name: clean,
    unitLabel: String(fallbackUnit ?? "").trim(),
  };
}

function getHeaderMap(sheet) {
  const lastCol = sheet.getLastColumn();
  const headers =
    lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  const map = {};
  headers.forEach((h, idx) => {
    const key = String(h || "").trim();
    const normKey = normalizeHeaderKey_(h);
    if (key && typeof map[key] !== "number") map[key] = idx;
    if (normKey && typeof map[normKey] !== "number") map[normKey] = idx;
  });
  return map;
}

function getFirstColIdx_(mapObj, candidates) {
  if (!mapObj || !Array.isArray(candidates)) return undefined;
  for (const colName of candidates) {
    if (typeof mapObj[colName] === "number") return mapObj[colName];
    const norm = normalizeHeaderKey_(colName);
    if (norm && typeof mapObj[norm] === "number") return mapObj[norm];
  }
  return undefined;
}

function getItemGroupColIdx_(itemMap) {
  return getFirstColIdx_(itemMap, ["Nhom_Hang", "Nhom_Chi_Phi"]);
}

function addToBucket_(mapObj, key, val) {
  if (!key) return;
  mapObj[key] = round4((mapObj[key] || 0) + round4(val));
}

function addNoteToBucket_(mapObj, key, noteVal) {
  if (!key) return;
  const clean = String(noteVal ?? "").trim();
  if (!clean) return;
  if (!mapObj[key]) mapObj[key] = [];
  if (!mapObj[key].includes(clean)) {
    mapObj[key].push(clean);
  }
}

function parseCostCodeList_(rawVal) {
  const s = String(rawVal ?? "").trim();
  if (!s) return [];
  return Array.from(
    new Set(
      s
        .split(/[,;|/]+/)
        .map((part) =>
          String(part || "")
            .trim()
            .toUpperCase(),
        )
        .filter(Boolean),
    ),
  );
}

function resolveCostCodeFromLabelOrCode_(
  rawVal,
  codeByNameUpper,
  validCodeSet,
) {
  const s = String(rawVal ?? "").trim();
  if (!s) return "";
  const upper = s.toUpperCase();
  if (validCodeSet.has(upper)) return upper;
  if (codeByNameUpper.has(upper)) return codeByNameUpper.get(upper);
  return upper;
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
  const exceptionSheet = ss.getSheetByName(SHEET_NAMES.COST_EXCEPTION);
  const mapCostSheet = ss.getSheetByName(SHEET_NAMES.MAP_COST_GROUP);

  if (!itemSheet) {
    return { ok: false, error: "Không tìm thấy sheet DM_HANG_HOA." };
  }

  const txMap = txSheet ? getHeaderMap(txSheet) : {};
  const nextSequence = txSheet
    ? getNextVoucherSequenceForDate_(txSheet, txMap, dateStr)
    : 1;
  const suggestedVoucherCode = buildVoucherCode_(dateStr, nextSequence);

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
  const validCostCodeSet = new Set();
  const costCodeByNameUpper = new Map();

  if (costGroupSheet && costGroupSheet.getLastRow() > 1) {
    const cgMap = getHeaderMap(costGroupSheet);
    const cgCodeCol = getFirstColIdx_(cgMap, [
      "Ma_Chi_Phi",
      "Ma_Nhom_CP",
      "Ma_Nhom_Chi_Phi",
      "Code",
    ]);
    const cgNameCol = getFirstColIdx_(cgMap, [
      "Ten_Nhom_Chi_Phi",
      "Ten_Chi_Phi",
      "Ten_Nhom_CP",
      "Name",
    ]);
    const cgDeptCol = getFirstColIdx_(cgMap, [
      "Ma_Bo_Phan",
      "Bo_Phan",
      "Kho_Hang",
    ]);
    const cgRows = costGroupSheet
      .getRange(
        2,
        1,
        costGroupSheet.getLastRow() - 1,
        costGroupSheet.getLastColumn(),
      )
      .getValues();
    for (const r of cgRows) {
      const code =
        typeof cgCodeCol === "number"
          ? String(r[cgCodeCol] ?? "")
              .trim()
              .toUpperCase()
          : "";
      const name =
        typeof cgNameCol === "number" ? String(r[cgNameCol] ?? "").trim() : "";
      const deptCode =
        typeof cgDeptCol === "number" ? normalizeDeptCode(r[cgDeptCol]) : "";
      if (!code) continue;
      costGroups.push({
        code,
        name: name || code,
        deptCode,
      });
      costGroupLabelByCode[code] = name || code;
      validCostCodeSet.add(code);
      if (name && !costCodeByNameUpper.has(name.toUpperCase())) {
        costCodeByNameUpper.set(name.toUpperCase(), code);
      }
    }
  }

  const mapCostByGroupAndDept = {};
  const mapCostByGroupOnly = {};

  if (mapCostSheet && mapCostSheet.getLastRow() > 1) {
    const mcMap = getHeaderMap(mapCostSheet);
    const mcGroupCol = getFirstColIdx_(mcMap, [
      "Nhom_Hang",
      "Ten_Nhom_Hang",
      "Nhom_Chi_Phi",
    ]);
    const mcDeptCol = getFirstColIdx_(mcMap, [
      "Bo_Phan",
      "Ma_Bo_Phan",
      "Kho_Hang",
      "Ma_Kho",
    ]);
    const mcCostCol = getFirstColIdx_(mcMap, [
      "Ma_Chi_Phi",
      "Ma_Chi_Phi_Mac_Dinh",
      "Ma_Nhom_CP",
      "Ten_Nhom_Chi_Phi",
      "Cost_Group",
    ]);
    const mcRows = mapCostSheet
      .getRange(
        2,
        1,
        mapCostSheet.getLastRow() - 1,
        mapCostSheet.getLastColumn(),
      )
      .getValues();

    for (const r of mcRows) {
      const groupName =
        typeof mcGroupCol === "number"
          ? String(r[mcGroupCol] ?? "").trim()
          : "";
      const deptVal =
        typeof mcDeptCol === "number" ? normalizeDeptCode(r[mcDeptCol]) : "";
      const rawCp =
        typeof mcCostCol === "number" ? String(r[mcCostCol] ?? "").trim() : "";
      const cpCode = resolveCostCodeFromLabelOrCode_(
        rawCp,
        costCodeByNameUpper,
        validCostCodeSet,
      );
      if (!groupName || !cpCode) continue;

      const groupUpper = groupName.toUpperCase();
      if (deptVal && deptVal !== "ALL") {
        const pairKey = `${groupUpper}||${deptVal}`;
        if (!mapCostByGroupAndDept[pairKey]) {
          mapCostByGroupAndDept[pairKey] = cpCode;
        }
      }
      if (!mapCostByGroupOnly[groupUpper]) {
        mapCostByGroupOnly[groupUpper] = cpCode;
      }
    }
  }

  const exceptionRowsByItemCode = {};
  if (exceptionSheet && exceptionSheet.getLastRow() > 1) {
    const exMap = getHeaderMap(exceptionSheet);
    const exCodeCol = getFirstColIdx_(exMap, [
      "Ma_Hang",
      "Ma_San_Pham",
      "Code",
    ]);
    const exDeptCol = getFirstColIdx_(exMap, [
      "Bo_Phan",
      "Ma_Bo_Phan",
      "Kho_Hang",
      "Ma_Kho",
    ]);
    const exCostCol = getFirstColIdx_(exMap, [
      "Ma_Chi_Phi",
      "Ds_Ma_Chi_Phi",
      "Ma_Chi_Phi_Ngoai_Le",
      "Ma_Chi_Phi_Cho_Phep",
      "Nhom_Chi_Phi",
    ]);
    const exActiveCol = getFirstColIdx_(exMap, ["Trang_Thai", "Active"]);
    const exRows = exceptionSheet
      .getRange(
        2,
        1,
        exceptionSheet.getLastRow() - 1,
        exceptionSheet.getLastColumn(),
      )
      .getValues();

    for (const r of exRows) {
      if (typeof exActiveCol === "number") {
        const activeVal = r[exActiveCol];
        if (activeVal !== "" && activeVal !== null && !toBool(activeVal)) {
          continue;
        }
      }
      const itemCode =
        typeof exCodeCol === "number" ? String(r[exCodeCol] ?? "").trim() : "";
      if (!itemCode) continue;

      const deptRule =
        typeof exDeptCol === "number"
          ? normalizeDeptCode(r[exDeptCol]) || "ALL"
          : "ALL";
      const costCodes =
        typeof exCostCol === "number"
          ? parseCostCodeList_(r[exCostCol]).map((c) =>
              resolveCostCodeFromLabelOrCode_(
                c,
                costCodeByNameUpper,
                validCostCodeSet,
              ),
            )
          : [];

      if (costCodes.length === 0) continue;

      if (!exceptionRowsByItemCode[itemCode]) {
        exceptionRowsByItemCode[itemCode] = [];
      }
      exceptionRowsByItemCode[itemCode].push({
        deptCode: deptRule,
        codes: costCodes,
      });
    }
  }

  const itemMap = getHeaderMap(itemSheet);
  const itemGroupColIdx = getItemGroupColIdx_(itemMap);
  const itemDeptColIdx = getFirstColIdx_(itemMap, [
    "Bo_Phan",
    "Kho_Hang",
    "Ma_Kho",
  ]);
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
  const orderedNotesByCode = {};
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
    const hasOrderRefCol = typeof txMap["Ngay_Bao"] === "number";
    const hasPriceCol = typeof txMap["Don_Gia"] === "number";
    const hasTotalCol = typeof txMap["Thanh_Tien"] === "number";
    const hasQtyCol = typeof txMap["SL_Nhap"] === "number";
    const hasVendorCol = typeof txMap["Nguoi_Ban"] === "number";
    const hasCostGroupCol = typeof txMap["Nhom_Chi_Phi"] === "number";
    const hasNoteCol = typeof txMap["Ghi_Chu"] === "number";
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
      const rowNote = hasNoteCol
        ? String(r[txMap["Ghi_Chu"]] ?? "").trim()
        : "";

      if (mode === "order") {
        if (slQuyDoi <= 0) continue;
        if (rowDate === dateStr) {
          addToBucket_(orderedOnDateByCode, code, slQuyDoi);
          addNoteToBucket_(orderedNotesByCode, code, rowNote);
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
        if (rowDate === dateStr) {
          addToBucket_(orderedOnDateByCode, code, slQuyDoi);
        }
        if (rowDate <= dateStr) {
          addToBucket_(cumOrderedUpToDateByCode, code, slQuyDoi);
        }
      } else {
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

    const itemGroup =
      typeof itemGroupColIdx === "number"
        ? String(r[itemGroupColIdx] ?? "").trim()
        : "";
    const rawDept =
      typeof itemDeptColIdx === "number"
        ? String(r[itemDeptColIdx] ?? "").trim()
        : "";
    const deptCode = normalizeDeptCode(rawDept);
    const warehouse = deptLabelByCode[deptCode] || rawDept;

    const groupUpper = itemGroup.toUpperCase();
    const defaultCostGroupCode =
      (groupUpper && deptCode
        ? mapCostByGroupAndDept[`${groupUpper}||${deptCode}`]
        : "") ||
      (groupUpper ? mapCostByGroupOnly[groupUpper] : "") ||
      "";

    const rawExList = exceptionRowsByItemCode[code] || [];
    const exceptionSet = new Set();
    for (const ex of rawExList) {
      const exDept = ex.deptCode || "ALL";
      if (exDept === "ALL" || !deptCode || exDept === deptCode) {
        for (const c of ex.codes) {
          if (c && c !== defaultCostGroupCode) {
            exceptionSet.add(c);
          }
        }
      }
    }
    const exceptionCostGroupCodes = Array.from(exceptionSet);
    const costGroupCode =
      defaultCostGroupCode || exceptionCostGroupCodes[0] || "";

    const baseUnit = String(r[itemMap["DVT_Chuan"]] ?? "").trim();
    const sortOrder =
      typeof itemMap["Thu_Tu"] === "number"
        ? Number(r[itemMap["Thu_Tu"]])
        : NaN;

    if (deptCode && deptCode !== "ALL" && !deptCodeSeen.has(deptCode)) {
      deptCodeSeen.add(deptCode);
      departments.push({ code: deptCode, name: warehouse || deptCode });
    }

    const activeMonths = Object.keys(activeMonthsByCode[code] || {});
    const isActiveInMonth =
      activeMonths.length === 0 || activeMonths.includes(activeMonth);

    const extraUnits = convByCode[code] || [];
    const units = [{ label: baseUnit, factor: 1, isBase: true }, ...extraUnits];

    const orderedBaseQty = round4(Math.max(0, orderedOnDateByCode[code] || 0));
    const orderedNotes = orderedNotesByCode[code] || [];
    const orderedNoteText = orderedNotes.join(" • ");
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
      defaultCostGroupCode,
      exceptionCostGroupCodes,
      allowedCostGroupCodes: exceptionCostGroupCodes,
      warehouse,
      department: warehouse,
      deptCode,
      baseUnit,
      units,
      activeMonths,
      isActiveInMonth,
      orderedBaseQty,
      orderedNotes,
      orderedNoteText,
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
    const vDeptColIdx = getFirstColIdx_(vMap, ["Kho_Hang", "Bo_Phan"]);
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
      const dept =
        typeof vDeptColIdx === "number"
          ? String(r[vDeptColIdx] ?? "").trim()
          : "";
      const sortOrder = Number(r[vMap["Thu_Tu"]]);
      const note = String(r[vMap["Ghi_Chu"]] ?? "").trim();
      const taxOrId = String(r[vMap["MST_CCCD"]] ?? "").trim();
      const address = String(r[vMap["Dia_Chi"]] ?? "").trim();
      const phone = String(r[vMap["Dien_Thoai"]] ?? "").trim();

      vendorsRaw.push({
        code,
        name,
        group,
        warehouse: dept,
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
    nextSequence,
    suggestedVoucherCode,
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

function resolveVoucherCodeForEntry_(
  mode,
  entry,
  payloadVoucherCode,
  receiveVoucherCode,
) {
  if (mode !== "receive") {
    return "";
  }
  const entryVoucher = String(
    (entry && (entry.maPhieu || entry.voucherCode)) || "",
  )
    .trim()
    .toUpperCase();
  if (entryVoucher && !entryVoucher.startsWith("BH")) {
    return entryVoucher;
  }
  const reqVoucher = String(payloadVoucherCode || "")
    .trim()
    .toUpperCase();
  if (reqVoucher && !reqVoucher.startsWith("BH")) {
    return reqVoucher;
  }
  return receiveVoucherCode;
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
    const txDeptCol = getFirstColIdx_(txMap, ["Kho_Hang", "Bo_Phan"]);
    const voucherColIdx =
      typeof txMap["Ma_Phieu"] === "number"
        ? txMap["Ma_Phieu"]
        : typeof txMap["So_Phieu"] === "number"
          ? txMap["So_Phieu"]
          : -1;

    const requestedVoucher = String(
      payload.maPhieu || payload.voucherCode || "",
    )
      .trim()
      .toUpperCase();
    const ymdPrefix = `MH${formatVoucherDateCompact_(dateStr)}`;
    let receiveVoucherCode = requestedVoucher;
    if (!receiveVoucherCode || !receiveVoucherCode.startsWith(ymdPrefix)) {
      const nextSeq = getNextVoucherSequenceForDate_(txSheet, txMap, dateStr);
      receiveVoucherCode = buildVoucherCode_(dateStr, nextSeq);
    }

    const timestampColIdx =
      typeof txMap["Timestamp"] === "number"
        ? txMap["Timestamp"]
        : typeof txMap["timestamp"] === "number"
          ? txMap["timestamp"]
          : 0;

    const colIdx = {
      Timestamp: timestampColIdx,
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
      Kho_Hang: typeof txDeptCol === "number" ? txDeptCol : 12,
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
    const savedReceiveVouchers = new Set();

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

      const isExpense =
        mode === "receive" &&
        (toBool(entry.isExpense) ||
          String(entry.loaiGiaoDich || "")
            .trim()
            .toLowerCase()
            .includes("chi phí"));

      const loaiLabel =
        mode === "receive"
          ? isExpense
            ? "Chi Phí"
            : "Nhận Hàng"
          : mode === "adjust"
            ? "Điều chỉnh"
            : "Báo Hàng";

      const noteText = String(
        entry.note ?? entry.ghiChu ?? entry.dienGiai ?? "",
      ).trim();

      const rawEntryName = String(entry.name || "").trim();
      const rawEntryUnit = String(
        entry.unitLabel || entry.baseUnit || "",
      ).trim();
      const resolvedDisplay = isExpense
        ? parseExpenseNoteBackend_(noteText, rawEntryName, rawEntryUnit)
        : { name: rawEntryName, unitLabel: rawEntryUnit };

      const hasExplicitTotal =
        mode === "receive" &&
        (toBool(entry.isTotalManual) ||
          (entry.lineTotal !== undefined &&
            entry.lineTotal !== null &&
            String(entry.lineTotal).trim() !== "" &&
            isFinite(Number(entry.lineTotal))));
      const explicitTotalVal = hasExplicitTotal
        ? Math.max(round4(entry.lineTotal), 0)
        : 0;
      const rawUnitPrice =
        mode === "receive" ? Math.max(round4(entry.unitPrice || 0), 0) : 0;

      const lineTotal =
        mode === "receive"
          ? hasExplicitTotal
            ? explicitTotalVal
            : round4(qty * rawUnitPrice)
          : 0;
      const unitPrice =
        mode === "receive"
          ? hasExplicitTotal &&
            qty > 0 &&
            round4(qty * rawUnitPrice) !== lineTotal
            ? round4(lineTotal / qty)
            : rawUnitPrice
          : 0;

      const deptCode = normalizeDeptCode(
        entry.deptCode ||
          entry.warehouse ||
          entry.department ||
          payload.departmentScope ||
          "",
      );
      const costGroupCode = String(
        entry.costGroupCode || payload.costGroupCode || "",
      )
        .trim()
        .toUpperCase();

      const entryVoucherCode = resolveVoucherCodeForEntry_(
        mode,
        entry,
        requestedVoucher,
        receiveVoucherCode,
      );
      if (mode === "receive" && entryVoucherCode) {
        savedReceiveVouchers.add(entryVoucherCode);
      }

      const row = new Array(totalCols).fill("");
      const stampValue = new Date(now.getTime());
      if (colIdx.Timestamp >= 0) {
        row[colIdx.Timestamp] = stampValue;
      }
      if (!row[0] && colIdx.Timestamp !== 0) {
        row[0] = stampValue;
      }
      row[colIdx.Ngay] = dateStr;
      if (voucherColIdx >= 0) {
        row[voucherColIdx] = entryVoucherCode;
      }
      row[colIdx.Loai_Giao_Dich] = loaiLabel;
      row[colIdx.Ma_Hang] = code;
      row[colIdx.Ten_Hang] = resolvedDisplay.name;
      row[colIdx.SL_Nhap] = qty;
      row[colIdx.DVT_Nhap] = resolvedDisplay.unitLabel;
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

      if (colIdx.Kho_Hang >= 0 && deptCode) {
        row[colIdx.Kho_Hang] = deptCode;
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

    // if (colIdx.Timestamp >= 0) {
    //   const tsRange = txSheet.getRange(
    //     startRow,
    //     colIdx.Timestamp + 1,
    //     rowsToAppend.length,
    //     1,
    //   );
    //   tsRange.setNumberFormat("m/d/yyyy h:mm:ss");
    // }

    const returnedVoucher =
      savedReceiveVouchers.size > 0 ? Array.from(savedReceiveVouchers)[0] : "";

    return {
      success: true,
      date: dateStr,
      maPhieu: returnedVoucher,
      voucherCode: returnedVoucher,
      savedCount: rowsToAppend.length,
    };
  } finally {
    lock.releaseLock();
  }
}
