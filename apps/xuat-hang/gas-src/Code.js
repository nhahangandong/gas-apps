const TARGET_SPREADSHEET_ID = "12GSwVpS3CQGMUrVkBlYB-26GAfcL3qHl_ub9UbUBNSc";
const ADJUSTMENT_SHEET_NAME = "DIEU_CHINH";
const CATALOG_SHEET_NAME = "DM_HH_NVL";
const DIM_SHEET_NAME = "DIM_TABLE";

function doGet() {
  return HtmlService.createHtmlOutputFromFile("index")
    .setTitle("Nhập Điều Chỉnh Kho (DIEU_CHINH)")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

function openTargetSpreadsheet_() {
  if (!TARGET_SPREADSHEET_ID) {
    throw new Error("Chưa cấu hình TARGET_SPREADSHEET_ID trong Code.gs.");
  }
  return SpreadsheetApp.openById(TARGET_SPREADSHEET_ID);
}

function getHeaderMap_(sheet) {
  const lastCol = sheet.getLastColumn();
  const map = {};
  if (lastCol < 1) return map;
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  headers.forEach((h, idx) => {
    const key = String(h || "").trim();
    if (key) map[key] = idx;
  });
  return map;
}

function readTableByNameSafe_(ss, sheetName, tableName, colNames) {
  const sh = ss.getSheetByName(sheetName);
  if (!sh) return [];
  try {
    const meta = Sheets.Spreadsheets.get(ss.getId(), {
      ranges: [sheetName],
      includeGridData: false,
    });
    const sheetInfo = (meta.sheets || []).find(
      (s) => s.properties && s.properties.title === sheetName,
    );
    const tbl = ((sheetInfo && sheetInfo.tables) || []).find(
      (t) => String(t.name || "").trim() === tableName,
    );
    if (tbl && tbl.range) {
      const r = tbl.range;
      const startRow = (r.startRowIndex || 0) + 1;
      const endRow = r.endRowIndex || startRow;
      const startCol = (r.startColumnIndex || 0) + 1;
      const endCol = r.endColumnIndex || startCol;
      if (endRow > startRow) {
        const grid = sh
          .getRange(
            startRow,
            startCol,
            endRow - startRow + 1,
            endCol - startCol + 1,
          )
          .getValues();
        const headers = grid[0].map((h) => String(h || "").trim());
        const idxMap = {};
        colNames.forEach((c) => {
          idxMap[c] = headers.indexOf(c);
        });
        return grid.slice(1).map((row) => {
          const obj = {};
          colNames.forEach((c) => {
            obj[c] = idxMap[c] >= 0 ? row[idxMap[c]] : "";
          });
          return obj;
        });
      }
    }
  } catch (_e) {}

  if (sh.getLastRow() < 2) return [];
  const hMap = getHeaderMap_(sh);
  const rows = sh
    .getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn())
    .getValues();
  return rows.map((row) => {
    const obj = {};
    colNames.forEach((c) => {
      obj[c] = typeof hMap[c] === "number" ? row[hMap[c]] : "";
    });
    return obj;
  });
}

function parseBoolDefaultTrue_(val) {
  if (val === "" || val === null || val === undefined) return true;
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  const s = String(val).trim().toLowerCase();
  return !(
    s === "false" ||
    s === "0" ||
    s === "no" ||
    s === "inactive" ||
    s === "ngừng"
  );
}

function getFormMasterData() {
  const ss = openTargetSpreadsheet_();
  const tz = Session.getScriptTimeZone();
  const now = new Date();
  const defaultPeriod = Utilities.formatDate(now, tz, "yyyy-MM");
  const defaultDate = Utilities.formatDate(now, tz, "yyyy-MM-dd");

  const items = [];
  const catSh = ss.getSheetByName(CATALOG_SHEET_NAME);
  if (catSh && catSh.getLastRow() >= 2) {
    const hMap = getHeaderMap_(catSh);
    const deptIdx =
      typeof hMap["Kho_Hang"] === "number" ? hMap["Kho_Hang"] : hMap["Bo_Phan"];
    const groupIdx =
      typeof hMap["Nhom_Hang"] === "number"
        ? hMap["Nhom_Hang"]
        : hMap["Nhom_Chi_Phi"];
    const activeIdx = hMap["Trang_Thai"];

    const rows = catSh
      .getRange(2, 1, catSh.getLastRow() - 1, catSh.getLastColumn())
      .getValues();
    rows.forEach((r) => {
      const code =
        typeof hMap["Ma_Hang"] === "number"
          ? String(r[hMap["Ma_Hang"]] || "")
              .trim()
              .toUpperCase()
          : "";
      if (!code) return;
      if (typeof activeIdx === "number" && !parseBoolDefaultTrue_(r[activeIdx]))
        return;

      const name =
        typeof hMap["Ten_Hang"] === "number"
          ? String(r[hMap["Ten_Hang"]] || "").trim()
          : "";
      const uom =
        typeof hMap["DVT_Chuan"] === "number"
          ? String(r[hMap["DVT_Chuan"]] || "").trim()
          : "";
      const dept =
        typeof deptIdx === "number"
          ? String(r[deptIdx] || "")
              .trim()
              .toUpperCase()
          : "";
      const itemGroup =
        typeof groupIdx === "number" ? String(r[groupIdx] || "").trim() : "";
      items.push({ code, name, uom, dept, itemGroup });
    });
  }

  const rawDepts = readTableByNameSafe_(ss, DIM_SHEET_NAME, "Bo_Phan", [
    "Ma_Bo_Phan",
    "Ten_Bo_Phan",
  ]);
  const departments = rawDepts
    .map((d) => ({
      code: String(d.Ma_Bo_Phan || "")
        .trim()
        .toUpperCase(),
      name: String(d.Ten_Bo_Phan || "").trim(),
    }))
    .filter((d) => d.code);

  const rawCosts = readTableByNameSafe_(ss, DIM_SHEET_NAME, "Nhom_Chi_Phi", [
    "Ma_Chi_Phi",
    "Ten_Nhom_Chi_Phi",
    "Ma_Bo_Phan",
  ]);
  const costCenters = rawCosts
    .map((c) => ({
      code: String(c.Ma_Chi_Phi || "")
        .trim()
        .toUpperCase(),
      name: String(c.Ten_Nhom_Chi_Phi || "").trim(),
      dept: String(c.Ma_Bo_Phan || "")
        .trim()
        .toUpperCase(),
    }))
    .filter((c) => c.code);

  const rawMapCp = readTableByNameSafe_(ss, DIM_SHEET_NAME, "Map_Nhom_CP", [
    "Nhom_Hang",
    "Bo_Phan",
    "Ma_Chi_Phi",
  ]);
  const costGroupRules = rawMapCp
    .map((m) => ({
      itemGroup: String(m.Nhom_Hang || "").trim(),
      dept: String(m.Bo_Phan || "")
        .trim()
        .toUpperCase(),
      costCode: String(m.Ma_Chi_Phi || "")
        .trim()
        .toUpperCase(),
    }))
    .filter((m) => m.costCode && (m.itemGroup || m.dept));

  const rawExcCp = readTableByNameSafe_(ss, DIM_SHEET_NAME, "Ngoai_Le_CP", [
    "Ma_Hang",
    "Bo_Phan",
    "Ma_Chi_Phi",
  ]);
  const exceptionRules = rawExcCp
    .map((ex) => ({
      code: String(ex.Ma_Hang || "")
        .trim()
        .toUpperCase(),
      dept: String(ex.Bo_Phan || "")
        .trim()
        .toUpperCase(),
      costCode: String(ex.Ma_Chi_Phi || "")
        .trim()
        .toUpperCase(),
    }))
    .filter((ex) => ex.code && ex.costCode);

  return {
    defaultPeriod,
    defaultDate,
    items,
    departments,
    costCenters,
    costGroupRules,
    exceptionRules,
  };
}

function getAdjustmentHeaders_(sh) {
  const lastCol = Math.max(sh.getLastColumn(), 10);
  return sh.getLastRow() >= 1
    ? sh
        .getRange(1, 1, 1, lastCol)
        .getValues()[0]
        .map((h) => String(h || "").trim())
    : [
        "Ky_Thang",
        "Ngay",
        "Ma_Hang",
        "Bo_Phan",
        "Ma_Chi_Phi_Nguon",
        "Ma_Chi_Phi_Dich",
        "SL_Dieu_Chinh",
        "GT_Dieu_Chinh",
        "Ly_Do",
        "Nguoi_Lap",
      ];
}

function buildAdjustmentRow_(entry, headers) {
  const period = String(entry.kyThang || "").trim();
  const ngay = String(entry.ngay || "").trim();
  const maHang = String(entry.maHang || "")
    .trim()
    .toUpperCase();
  const boPhan = String(entry.boPhan || "")
    .trim()
    .toUpperCase();
  const cpNguon = String(entry.maChiPhiNguon || "")
    .trim()
    .toUpperCase();
  const cpDich = String(entry.maChiPhiDich || "")
    .trim()
    .toUpperCase();
  const slAbs = Math.abs(Number(entry.slDieuChinh));
  const gtRaw = entry.gtDieuChinh;
  const gtVal =
    gtRaw !== "" &&
    gtRaw !== null &&
    gtRaw !== undefined &&
    isFinite(Number(gtRaw))
      ? Math.abs(Number(gtRaw))
      : "";
  const lyDo = String(entry.lyDo || "").trim();
  const nguoiLap = String(entry.nguoiLap || "").trim();

  if (!period || !maHang || !cpNguon || !isFinite(slAbs) || slAbs <= 0) {
    throw new Error(
      `Thiếu Kỳ tháng, Mặt hàng (${maHang || "?"}), Mã CP Nguồn (${cpNguon || "?"}) hoặc Số lượng > 0.`,
    );
  }

  const rowMap = {
    Ky_Thang: period,
    Ngay: ngay,
    Ma_Hang: maHang,
    Bo_Phan: boPhan,
    Ma_Chi_Phi_Nguon: cpNguon,
    Ma_Chi_Phi_Dich: cpDich,
    SL_Dieu_Chinh: slAbs,
    GT_Dieu_Chinh: gtVal,
    Ly_Do: lyDo,
    Nguoi_Lap: nguoiLap,
  };

  return headers.map((h) => (rowMap[h] !== undefined ? rowMap[h] : ""));
}

function submitAdjustmentBatch(batchPayload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = openTargetSpreadsheet_();
    const sh = ss.getSheetByName(ADJUSTMENT_SHEET_NAME);
    if (!sh) {
      throw new Error(
        `Không tìm thấy sheet "${ADJUSTMENT_SHEET_NAME}" trong file đích.`,
      );
    }

    const header = (batchPayload && batchPayload.header) || {};
    const lines = Array.isArray(batchPayload && batchPayload.lines)
      ? batchPayload.lines
      : [];

    if (lines.length === 0) {
      throw new Error("Phiếu chưa có dòng mặt hàng nào để lưu.");
    }

    const headers = getAdjustmentHeaders_(sh);
    const outRows = lines.map((line, idx) => {
      const merged = {
        kyThang: line.kyThang !== undefined ? line.kyThang : header.kyThang,
        ngay: line.ngay !== undefined ? line.ngay : header.ngay,
        boPhan: line.boPhan !== undefined ? line.boPhan : header.boPhan,
        lyDo: line.lyDo !== undefined ? line.lyDo : header.lyDo,
        nguoiLap: line.nguoiLap !== undefined ? line.nguoiLap : header.nguoiLap,
        maHang: line.maHang,
        maChiPhiNguon: line.maChiPhiNguon,
        maChiPhiDich: line.maChiPhiDich,
        slDieuChinh: line.slDieuChinh,
        gtDieuChinh: line.gtDieuChinh,
      };
      try {
        return buildAdjustmentRow_(merged, headers);
      } catch (err) {
        throw new Error(`Dòng #${idx + 1}: ${err.message}`);
      }
    });

    const startRow = sh.getLastRow() + 1;
    sh.getRange(startRow, 1, outRows.length, outRows[0].length).setValues(
      outRows,
    );
    const endRow = startRow + outRows.length - 1;

    return {
      ok: true,
      count: outRows.length,
      startRow,
      endRow,
      message: `Đã lưu ${outRows.length} dòng vào ${ADJUSTMENT_SHEET_NAME} (dòng ${startRow}–${endRow}).`,
    };
  } finally {
    lock.releaseLock();
  }
}

function submitAdjustment(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = openTargetSpreadsheet_();
    const sh = ss.getSheetByName(ADJUSTMENT_SHEET_NAME);
    if (!sh) {
      throw new Error(
        `Không tìm thấy sheet "${ADJUSTMENT_SHEET_NAME}" trong file đích.`,
      );
    }

    const headers = getAdjustmentHeaders_(sh);
    const outRow = buildAdjustmentRow_(payload || {}, headers);
    const nextRow = sh.getLastRow() + 1;
    sh.getRange(nextRow, 1, 1, outRow.length).setValues([outRow]);

    return {
      ok: true,
      row: nextRow,
      message: `Đã lưu ${String(payload.maHang || "")
        .trim()
        .toUpperCase()} (${Math.abs(Number(payload.slDieuChinh))}) vào dòng ${nextRow}.`,
    };
  } finally {
    lock.releaseLock();
  }
}

function toIsoDate_(val, tz) {
  if (!val) return "";
  if (
    Object.prototype.toString.call(val) === "[object Date]" &&
    !isNaN(val.getTime())
  ) {
    return Utilities.formatDate(val, tz, "yyyy-MM-dd");
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  return s.slice(0, 10);
}

function getTransferSummary(filter) {
  try {
    const ss = openTargetSpreadsheet_();
    const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone();

    const params = filter || {};
    const fromDate = toIsoDate_(params.fromDate, tz);
    const toDate = toIsoDate_(params.toDate || params.fromDate, tz);
    const deptFilter = String(params.dept || "")
      .trim()
      .toUpperCase();
    const reasonFilter = String(params.reason || "")
      .trim()
      .toLowerCase();

    const itemMap = new Map();
    const catSh = ss.getSheetByName(CATALOG_SHEET_NAME);
    if (catSh && catSh.getLastRow() >= 2) {
      const hMap = getHeaderMap_(catSh);
      const deptIdx =
        typeof hMap["Kho_Hang"] === "number"
          ? hMap["Kho_Hang"]
          : hMap["Bo_Phan"];
      const rows = catSh
        .getRange(2, 1, catSh.getLastRow() - 1, catSh.getLastColumn())
        .getValues();
      rows.forEach((r) => {
        const code =
          typeof hMap["Ma_Hang"] === "number"
            ? String(r[hMap["Ma_Hang"]] || "")
                .trim()
                .toUpperCase()
            : "";
        if (!code) return;
        itemMap.set(code, {
          name:
            typeof hMap["Ten_Hang"] === "number"
              ? String(r[hMap["Ten_Hang"]] || "").trim()
              : "",
          dept:
            typeof deptIdx === "number"
              ? String(r[deptIdx] || "")
                  .trim()
                  .toUpperCase()
              : "",
          unit:
            typeof hMap["DVT_Chuan"] === "number"
              ? String(r[hMap["DVT_Chuan"]] || "").trim()
              : "",
        });
      });
    }

    const cpMap = new Map();
    const rawCosts = readTableByNameSafe_(ss, DIM_SHEET_NAME, "Nhom_Chi_Phi", [
      "Ma_Chi_Phi",
      "Ten_Nhom_Chi_Phi",
    ]);
    rawCosts.forEach((c) => {
      const code = String(c.Ma_Chi_Phi || "")
        .trim()
        .toUpperCase();
      if (code) cpMap.set(code, String(c.Ten_Nhom_Chi_Phi || "").trim());
    });

    const rawDepts = readTableByNameSafe_(ss, DIM_SHEET_NAME, "Bo_Phan", [
      "Ma_Bo_Phan",
      "Ten_Bo_Phan",
    ]);
    rawDepts.forEach((d) => {
      const code = String(d.Ma_Bo_Phan || "")
        .trim()
        .toUpperCase();
      if (code && !cpMap.has(code))
        cpMap.set(code, String(d.Ten_Bo_Phan || "").trim());
    });

    const logSheet =
      ss.getSheetByName(ADJUSTMENT_SHEET_NAME) ||
      ss.getSheetByName("Dieu_Chinh_Log") ||
      ss.getSheetByName("Form_Responses_1");
    if (!logSheet || logSheet.getLastRow() < 2) {
      return {
        ok: true,
        rows: [],
        byPair: [],
        totals: { count: 0, qty: 0, amount: 0 },
      };
    }

    const lastCol = logSheet.getLastColumn();
    const headers = logSheet.getRange(1, 1, 1, lastCol).getValues()[0];
    const idxOf = (names) =>
      headers.findIndex((h) =>
        names.includes(
          String(h || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, ""),
        ),
      );

    const iDate = idxOf(["ngay", "date", "timestamp"]);
    const iPeriod = idxOf(["kythang", "kykiemke", "period"]);
    const iDept = idxOf(["bophan", "kho", "dept"]);
    const iCode = idxOf(["mahang", "code"]);
    const iName = idxOf(["tenhang", "tenmathang", "name"]);
    const iUnit = idxOf(["dvt", "dvtchuan", "donvitinh", "unit"]);
    const iQty = idxOf(["sldieuchinh", "soluong", "sl", "qty"]);
    const iAmount = idxOf(["gtdieuchinh", "giatri", "thanhtien", "amount"]);
    const iSrc = idxOf(["machiphinguon", "macpnguon", "cpnguon", "src"]);
    const iDst = idxOf(["machiphidich", "macpdich", "cpdich", "dst"]);
    const iReason = idxOf(["lydo", "reason"]);
    const iStaff = idxOf(["nguoilap", "nguoikiem", "staff"]);

    const rawRows = logSheet
      .getRange(2, 1, logSheet.getLastRow() - 1, lastCol)
      .getValues();
    const rows = [];
    const pairMap = new Map();
    let totalQty = 0;
    let totalAmount = 0;

    rawRows.forEach((r) => {
      const dateIso = iDate >= 0 ? toIsoDate_(r[iDate], tz) : "";
      if (fromDate && dateIso && dateIso < fromDate) return;
      if (toDate && dateIso && dateIso > toDate) return;

      const code =
        iCode >= 0
          ? String(r[iCode] || "")
              .trim()
              .toUpperCase()
          : "";
      if (!code) return;
      const meta = itemMap.get(code) || {};

      const dept =
        (iDept >= 0
          ? String(r[iDept] || "")
              .trim()
              .toUpperCase()
          : "") ||
        meta.dept ||
        "";
      if (deptFilter && dept !== deptFilter) return;

      const reason = iReason >= 0 ? String(r[iReason] || "").trim() : "";
      if (reasonFilter && !reason.toLowerCase().includes(reasonFilter)) return;

      const name =
        (iName >= 0 ? String(r[iName] || "").trim() : "") || meta.name || code;
      const unit =
        (iUnit >= 0 ? String(r[iUnit] || "").trim() : "") || meta.unit || "";
      const qty = iQty >= 0 ? Number(r[iQty] || 0) : 0;
      const amount = iAmount >= 0 ? Number(r[iAmount] || 0) : 0;
      const srcCode =
        iSrc >= 0
          ? String(r[iSrc] || "")
              .trim()
              .toUpperCase()
          : "";
      const dstCode =
        iDst >= 0
          ? String(r[iDst] || "")
              .trim()
              .toUpperCase()
          : "";
      const srcName = srcCode ? cpMap.get(srcCode) || "" : "";
      const dstName = dstCode ? cpMap.get(dstCode) || "" : "";
      const staff = iStaff >= 0 ? String(r[iStaff] || "").trim() : "";
      const period =
        iPeriod >= 0 ? String(r[iPeriod] || "").trim() : dateIso.slice(0, 7);

      rows.push({
        date: dateIso,
        period,
        dept,
        code,
        name,
        unit,
        qty,
        amount,
        srcCode,
        srcName,
        dstCode,
        dstName,
        reason,
        staff,
      });

      totalQty += qty;
      totalAmount += amount;

      const pairKey = `${srcCode || "-"}→${dstCode || "-"}`;
      const prev = pairMap.get(pairKey) || {
        srcCode,
        srcName,
        dstCode,
        dstName,
        count: 0,
        qty: 0,
        amount: 0,
      };
      prev.count += 1;
      prev.qty += qty;
      prev.amount += amount;
      pairMap.set(pairKey, prev);
    });

    rows.reverse();

    return {
      ok: true,
      rows,
      byPair: Array.from(pairMap.values()).sort((a, b) => b.amount - a.amount),
      totals: {
        count: rows.length,
        qty: Math.round(totalQty * 10000) / 10000,
        amount: Math.round(totalAmount),
      },
    };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
}
