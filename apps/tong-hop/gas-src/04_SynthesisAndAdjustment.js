function normalizeReasonCategory_(rawReason) {
  const folded = String(rawReason || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");

  if (!folded) return "DIEU_CHINH_KHAC";
  if (folded.includes("BAN NOI BO") || folded.includes("XUAT NOI BO")) {
    return "BAN_NOI_BO";
  }
  if (folded.includes("DIEU CHUYEN") || folded.includes("DIEU NOI BO") || folded.includes("CHUYEN KHO")) {
    return "DIEU_CHUYEN_NOI_BO";
  }
  if (folded.includes("AN CA") || folded.includes("PHU CAP AN")) {
    return "AN_CA_NOI_BO";
  }
  if (folded.includes("HUY") || folded.includes("HONG") || folded.includes("HAO HUT")) {
    return "HUY_HAO_HUT_NOI_BO";
  }
  return "NOI_BO_KHAC";
}

function parseNullOrCostCode_(rawVal, costResolver) {
  if (rawVal === null || rawVal === undefined) return "";
  const s = String(rawVal).trim();
  if (!s) return "";
  const upper = s.toUpperCase();
  if (upper === "NULL" || upper === "NONE" || upper === "-") return "";
  return costResolver.resolveExplicitCostCode(s) || upper;
}

function readAdjustmentsByPeriod(ss, targetPeriod, catalogByCode, resolveDeptCode, costResolver) {
  const book = ss || SpreadsheetApp.getActiveSpreadsheet();
  const sh = book.getSheetByName(SYNTHESIS_SHEETS.ADJUSTMENT);
  const adjByKey = new Map();
  if (!sh || sh.getLastRow() < 2) return adjByKey;

  const hMap = getHeaderIndexMap(sh);
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
  const deptColIdx = getDeptOrWarehouseColIdx_(hMap);
  const sourceCostColIdx = getFirstColIdx_(hMap, [
    "Ma_Chi_Phi_Nguon",
    "Nguon",
    "Ma_Chi_Phi",
    "Nhom_Chi_Phi"
  ]);
  const targetCostColIdx = getFirstColIdx_(hMap, [
    "Ma_Chi_Phi_Dich",
    "Dich"
  ]);
  const reasonColIdx = getFirstColIdx_(hMap, ["Ly_Do", "Ghi_Chu"]);

  function upsertAdjustmentMovement_(
    ym,
    dept,
    code,
    codeKey,
    costCode,
    signedSl,
    signedGtExplicit,
    hasExplicitGt,
    reasonCat,
    rawReason,
    cat
  ) {
    if (!costCode || signedSl === 0) return;

    const key = `${ym}::${dept}::${codeKey}::${costCode}`;
    const cur = adjByKey.get(key) || {
      ym,
      costCode,
      code,
      codeKey,
      dept,
      itemGroup: (cat && cat.itemGroup) || "",
      name: cat ? cat.name : "",
      baseUnit: cat ? cat.baseUnit : "",
      sl: 0,
      gtExplicit: 0,
      hasExplicitGt: false,
      internalSaleSl: 0,
      internalTransferSl: 0,
      otherInternalSl: 0,
      reasons: []
    };

    cur.sl = round4(cur.sl + signedSl);
    if (hasExplicitGt) {
      cur.gtExplicit = round4(cur.gtExplicit + signedGtExplicit);
      cur.hasExplicitGt = true;
    }

    if (reasonCat === "BAN_NOI_BO") {
      cur.internalSaleSl = round4(cur.internalSaleSl + signedSl);
    } else if (reasonCat === "DIEU_CHUYEN_NOI_BO") {
      cur.internalTransferSl = round4(cur.internalTransferSl + signedSl);
    } else {
      cur.otherInternalSl = round4(cur.otherInternalSl + signedSl);
    }

    if (rawReason && !cur.reasons.includes(rawReason)) {
      cur.reasons.push(rawReason);
    }

    adjByKey.set(key, cur);
  }

  for (const r of rows) {
    const ym = normalizePeriodYM(r[hMap["Ky_Thang"]] || r[hMap["Ngay"]]);
    if (ym !== targetPeriod) continue;

    const rawCode = String(r[hMap["Ma_Hang"]] ?? "").trim();
    const codeKey = normCode_(rawCode);
    if (!codeKey) continue;

    const cat = catalogByCode.get(codeKey);
    const code = (cat && cat.code) || rawCode;
    const rawDeptVal = typeof deptColIdx === "number" ? r[deptColIdx] : "";
    const dept = resolveDeptCode(rawDeptVal) || resolveDeptCode(cat ? cat.dept : "");

    const rawSourceCost = typeof sourceCostColIdx === "number" ? r[sourceCostColIdx] : "";
    const sourceCostCode =
      parseNullOrCostCode_(rawSourceCost, costResolver) ||
      costResolver.resolveCostCodeByCatalog(codeKey, dept, { forCount: false });

    const rawTargetCost = typeof targetCostColIdx === "number" ? r[targetCostColIdx] : "";
    const targetCostCode = parseNullOrCostCode_(rawTargetCost, costResolver);

    const rawReason = typeof reasonColIdx === "number" ? String(r[reasonColIdx] ?? "").trim() : "";
    const reasonCat = normalizeReasonCategory_(rawReason);

    const absSl = round4(Math.abs(Number(r[hMap["SL_Dieu_Chinh"]] ?? 0)));
    if (!isFinite(absSl) || absSl === 0) continue;

    const rawGt = r[hMap["GT_Dieu_Chinh"]];
    const hasExplicitGt = rawGt !== "" && rawGt !== null && isFinite(Number(rawGt));
    const absGt = hasExplicitGt ? round4(Math.abs(Number(rawGt))) : 0;

    if (sourceCostCode) {
      upsertAdjustmentMovement_(
        ym,
        dept,
        code,
        codeKey,
        sourceCostCode,
        round4(-absSl),
        hasExplicitGt ? round4(-absGt) : 0,
        hasExplicitGt,
        reasonCat,
        rawReason,
        cat
      );
    }

    if (targetCostCode) {
      upsertAdjustmentMovement_(
        ym,
        dept,
        code,
        codeKey,
        targetCostCode,
        absSl,
        hasExplicitGt ? absGt : 0,
        hasExplicitGt,
        reasonCat,
        rawReason,
        cat
      );
    }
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
    const buyDeptColIdx = getDeptOrWarehouseColIdx_(buyMap);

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
      const rawBuyDept = typeof buyDeptColIdx === "number" ? r[buyDeptColIdx] : "";
      const dept = resolveDeptCode(rawBuyDept) || resolveDeptCode(cat ? cat.dept : "");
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
        const key = `${ym}::${dept}::${codeKey}::${costCode}`;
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
    const cntDeptColIdx = getDeptOrWarehouseColIdx_(cntMap);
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
      const rawCntDept = typeof cntDeptColIdx === "number" ? r[cntDeptColIdx] : "";
      const dept = resolveDeptCode(rawCntDept) || resolveDeptCode(cat ? cat.dept : "");
      const itemGroup = (cat && cat.itemGroup) || "";
      const costCode = costResolver.resolveForCount(codeKey, dept);
      const baseUnit = (typeof cntMap["DVT_Chuan"] === "number" ? String(r[cntMap["DVT_Chuan"]] ?? "").trim() : "")
        || (cat ? cat.baseUnit : "");
      const qty = round4(r[cntMap["So_Luong_Quy_Doi"]]);
      const checker = String(r[cntMap["Nguoi_Kiem"]] ?? "").trim();

      if (ym === period) {
        stgCntRows.push([ym, tsText, code, name, dept, costCode, baseUnit, qty, checker]);
      }

      if (ym === period || ym === prevPeriod) {
        const key = `${ym}::${dept}::${codeKey}::${costCode}`;
        const prev = countByKey.get(key);
        if (!prev) {
          countByKey.set(key, {
            ym, costCode, code, codeKey, name, dept, itemGroup, baseUnit, qty, tsTime
          });
        } else {
          prev.qty = round4(prev.qty + qty);
          if (tsTime >= prev.tsTime) {
            prev.tsTime = tsTime;
            if (baseUnit) prev.baseUnit = baseUnit;
          }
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
      if (v.ym === period) reportKeys.add(`${period}::${v.dept}::${v.codeKey}::${v.costCode}`);
    }
    for (const v of countByKey.values()) {
      if (v.ym === period || v.ym === prevPeriod) {
        reportKeys.add(`${period}::${v.dept}::${v.codeKey}::${v.costCode}`);
      }
    }
    for (const k of adjByKey.keys()) {
      const [, dept, codeKey, costCode] = k.split("::");
      reportKeys.add(`${period}::${dept}::${codeKey}::${costCode}`);
    }

    const reportRows = Array.from(reportKeys)
      .sort((kA, kB) => {
        const [, deptA, codeA, costA] = kA.split("::");
        const [, deptB, codeB, costB] = kB.split("::");
        const byDept = String(deptA || "").localeCompare(String(deptB || ""));
        if (byDept !== 0) return byDept;
        const byCode = compareCodesByCatalogOrder_(codeA, codeB, catalogByCode);
        if (byCode !== 0) return byCode;
        return String(costA || "").localeCompare(String(costB || ""));
      })
      .map((k) => {
        const [, dept, codeKey, costCode] = k.split("::");
        const openCnt = countByKey.get(`${prevPeriod}::${dept}::${codeKey}::${costCode}`);
        const closeCnt = countByKey.get(`${period}::${dept}::${codeKey}::${costCode}`);
        const buyCur = receiveByKey.get(`${period}::${dept}::${codeKey}::${costCode}`);
        const adjCur = adjByKey.get(`${period}::${dept}::${codeKey}::${costCode}`);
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