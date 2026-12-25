const MOCK_STORAGE_KEY = "nh_local_mock_tx_v1";

const DEFAULT_MOCK_DATA = {
  departments: ["BẾP", "BÀN"],
  costGroups: [
    { code: "M1000", name: "Rau củ quả", deptCode: "BE" },
    { code: "M3000", name: "TP tươi & sống", deptCode: "BE" },
    { code: "M5200", name: "Rượu các loại", deptCode: "BA" },
    { code: "M8000", name: "Thực phẩm nhân viên", deptCode: "ALL" }
  ],
  vendors: [
    {
      code: "HUYỀN RAU",
      name: "VŨ THỊ HUYỀN",
      group: "RAU CỦ QUẢ",
      warehouse: "BẾP",
      department: "BẾP",
      active: true,
      sortOrder: 1,
      note: "Cty có hóa đơn",
      taxOrId: "",
      address: "",
      phone: ""
    },
    {
      code: "XANH ĐỨC",
      name: "TRẦN THỊ XANH",
      group: "THỊT HEO",
      warehouse: "BẾP",
      department: "BẾP",
      active: true,
      sortOrder: 2,
      note: "Hộ kinh doanh",
      taxOrId: "",
      address: "",
      phone: ""
    }
  ],
  items: [
    {
      code: "HH-B-001",
      name: "Thịt ba chỉ heo",
      category: "Thịt tươi",
      warehouse: "BẾP",
      department: "BẾP",
      costGroupCode: "M3000",
      baseUnit: "Kg",
      units: [
        { label: "Kg", factor: 1, isBase: true, isDefault: false },
        { label: "Khay (5Kg)", factor: 5, isBase: false, isDefault: true }
      ],
      orderedBaseQty: 12,
      receivedBaseQty: 0,
      lastUnitPrice: 115000
    },
    {
      code: "HH-B-002",
      name: "Hành tây tím",
      category: "Rau củ",
      warehouse: "BẾP",
      department: "BẾP",
      costGroupCode: "M1000",
      baseUnit: "Kg",
      units: [{ label: "Kg", factor: 1, isBase: true, isDefault: false }],
      orderedBaseQty: 0,
      receivedBaseQty: 0,
      lastUnitPrice: 28000
    },
    {
      code: "HH-B-003",
      name: "Dầu ăn tinh luyện",
      category: "Gia vị",
      warehouse: "BẾP",
      department: "BẾP",
      costGroupCode: "M1000",
      baseUnit: "Lít",
      units: [
        { label: "Lít", factor: 1, isBase: true, isDefault: false },
        { label: "Can (18L)", factor: 18, isBase: false, isDefault: true }
      ],
      orderedBaseQty: 0,
      receivedBaseQty: 0,
      lastUnitPrice: 36000
    },
    {
      code: "HH-S-001",
      name: "Bia tươi keg 30L",
      category: "Đồ uống",
      warehouse: "BÀN",
      department: "BÀN",
      costGroupCode: "M5200",
      baseUnit: "Lít",
      units: [
        { label: "Lít", factor: 1, isBase: true, isDefault: false },
        { label: "Keg (30L)", factor: 30, isBase: false, isDefault: true }
      ],
      orderedBaseQty: 0,
      receivedBaseQty: 0,
      lastUnitPrice: 22000
    },
    {
      code: "HH-S-002",
      name: "Nước suối chai 500ml",
      category: "Đồ uống",
      warehouse: "BÀN",
      department: "BÀN",
      costGroupCode: "M5200",
      baseUnit: "Chai",
      units: [
        { label: "Chai", factor: 1, isBase: true, isDefault: false },
        { label: "Thùng (24 chai)", factor: 24, isBase: false, isDefault: true }
      ],
      orderedBaseQty: 0,
      receivedBaseQty: 0,
      lastUnitPrice: 5000
    }
  ]
};

function loadMockTxStore() {
  try {
    const raw = sessionStorage.getItem(MOCK_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (_e) {
    return {};
  }
}

function saveMockTxStore(store) {
  try {
    sessionStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(store));
  } catch (_e) {}
}

function round4(num) {
  const n = Number(num);
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

function mockGetDailyOrderReceiveData(targetDate, _forceRefresh) {
  const dateStr = String(targetDate || "").slice(0, 10);
  const store = loadMockTxStore();
  const dayLogs = Array.isArray(store[dateStr]) ? store[dateStr] : [];

  const addedByCode = {};
  for (const row of dayLogs) {
    const code = row.code;
    if (!code) continue;
    if (!addedByCode[code]) {
      addedByCode[code] = { orderedBaseQty: 0, receivedBaseQty: 0, receivedValue: 0 };
    }
    if (row.mode === "receive" || row.mode === "expense") {
      addedByCode[code].receivedBaseQty = round4(
        addedByCode[code].receivedBaseQty + round4(row.convertedQty)
      );
      addedByCode[code].receivedValue += Number(row.lineTotal) || 0;
    } else {
      addedByCode[code].orderedBaseQty = round4(
        addedByCode[code].orderedBaseQty + round4(row.convertedQty)
      );
    }
  }

  const items = DEFAULT_MOCK_DATA.items.map((item) => {
    const extra = addedByCode[item.code] || {
      orderedBaseQty: 0,
      receivedBaseQty: 0,
      receivedValue: 0
    };
    const orderedBaseQty = round4(item.orderedBaseQty + extra.orderedBaseQty);
    const receivedBaseQty = round4(item.receivedBaseQty + extra.receivedBaseQty);
    const remainingOnDateQty = round4(Math.max(0, orderedBaseQty - receivedBaseQty));
    return {
      ...item,
      orderedBaseQty,
      receivedBaseQty,
      pendingOrderQty: remainingOnDateQty,
      remainingOnDateQty,
      receivedValue: extra.receivedValue,
      hideFillRemaining: remainingOnDateQty <= 0
    };
  });

  const activeVendors = DEFAULT_MOCK_DATA.vendors
    .filter((v) => v.active !== false && String(v.name || "").trim())
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999))
    .map(({ active, sortOrder, ...rest }) => rest);

  return {
    ok: true,
    date: dateStr,
    departments: [...DEFAULT_MOCK_DATA.departments],
    costGroups: [...DEFAULT_MOCK_DATA.costGroups],
    items,
    vendors: activeVendors,
    suppliers: Array.from(new Set(activeVendors.map((v) => v.name)))
  };
}

function mockSubmitOrderReceiveBatch(payload) {
  if (!payload || typeof payload !== "object") {
    return { success: false, message: "Payload mock không hợp lệ." };
  }
  const dateStr = String(payload.date || "").slice(0, 10);
  const entries = Array.isArray(payload.entries) ? payload.entries : [];
  if (entries.length === 0) {
    return { success: false, message: "Không có mặt hàng nào để lưu." };
  }
  const store = loadMockTxStore();
  if (!Array.isArray(store[dateStr])) store[dateStr] = [];

  const nowIso = new Date().toISOString();
  const supplierName =
    payload.mode === "receive" ? String(payload.supplierName || "").trim() : "";

  for (const entry of entries) {
    const isExpense =
      Boolean(entry.isExpense) ||
      ["chi phí", "chi phi"].includes(String(entry.loaiGiaoDich || "").trim().toLowerCase());
    store[dateStr].push({
      timestamp: nowIso,
      date: dateStr,
      mode: entry.mode || payload.mode,
      loaiGiaoDich: entry.loaiGiaoDich || (isExpense ? "Chi Phí" : "Nhận Hàng"),
      isExpense,
      code: entry.code,
      name: entry.name,
      warehouse: entry.warehouse || entry.department || payload.departmentScope || "",
      department: entry.department || entry.warehouse || payload.departmentScope || "",
      staffName: String(payload.staffName || "").trim(),
      supplierName,
      qty: entry.qty,
      unitLabel: entry.unitLabel,
      factor: entry.factor,
      convertedQty: entry.convertedQty,
      lineTotal: Number(entry.lineTotal) || 0
    });
  }
  saveMockTxStore(store);

  return {
    success: true,
    date: dateStr,
    savedCount: entries.length,
    supplierName,
    maPhieu: payload.maPhieu || payload.voucherCode || ""
  };
}

function invokeGas(fnName, args = []) {
  return new Promise((resolve, reject) => {
    const hasGasRun =
      typeof window !== "undefined" &&
      window.google?.script?.run;

    if (!hasGasRun) {
      setTimeout(() => {
        try {
          if (fnName === "getDailyOrderReceiveData") {
            resolve(mockGetDailyOrderReceiveData(args[0], args[1]));
          } else if (fnName === "submitOrderReceiveBatch") {
            resolve(mockSubmitOrderReceiveBatch(args[0]));
          } else {
            resolve({ ok: true });
          }
        } catch (err) {
          reject(err);
        }
      }, 180);
      return;
    }

    try {
      window.google.script.run
        .withSuccessHandler((res) => resolve(res))
        .withFailureHandler((err) =>
          reject(new Error(err?.message ? err.message : String(err)))
        )[fnName](...args);
    } catch (err) {
      reject(err);
    }
  });
}

export async function callGas(fnName, args = [], retries = 2, delayMs = 1200, onRetry = null) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await invokeGas(fnName, args);
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        if (typeof onRetry === "function") onRetry(attempt + 1);
        await new Promise((r) => setTimeout(r, delayMs * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}
