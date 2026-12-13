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