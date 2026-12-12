const MOCK_DATA = {
  ok: true,
  period: "2026-12",
  periods: ["2026-11", "2026-12"],
  departments: ["BÀN", "BẾP"],
  items: [
    {
      code: "HH-B-001",
      name: "Bia Carlsberg Keg",
      category: "Bia các loại",
      department: "BÀN",
      unit: "Lít",
      baseUnit: "Lít",
      countedQty: 45,
      isCounted: true,
      units: [
        { label: "Lít", factor: 1, isBase: true },
        { label: "Keg (30L)", factor: 30, isBase: false },
      ],
    },
    {
      code: "HH-B-002",
      name: "Bia Heineke 0.0",
      category: "Bia các loại",
      department: "BÀN",
      unit: "Lon (320ml)",
      baseUnit: "Lon (320ml)",
      countedQty: 70,
      isCounted: true,
      units: [
        { label: "Lon (320ml)", factor: 1, isBase: true },
        { label: "Thùng (24 lon)", factor: 24, isBase: false },
      ],
    },
    {
      code: "NL-RCQ-001",
      name: "Bầu Canh",
      category: "Củ quả",
      department: "BẾP",
      unit: "Kg",
      baseUnit: "Kg",
      countedQty: 0,
      isCounted: false,
      units: [{ label: "Kg", factor: 1, isBase: true }],
    },
  ],
};

const RETRYABLE_ERROR_RE =
  /DEADLINE_EXCEEDED|Service invoked too many times|NetworkError|timed out/i;

export function callGas(
  fnName,
  args = [],
  retries = 1,
  delayMs = 1200,
  onRetry = null,
) {
  return new Promise((resolve, reject) => {
    const runner =
      window.google && window.google.script && window.google.script.run;

    if (!runner || typeof runner[fnName] !== "function") {
      setTimeout(() => {
        if (fnName === "getInventoryData") {
          const period = args[0] || MOCK_DATA.period;
          resolve({ ...MOCK_DATA, period });
          return;
        }
        if (fnName === "submitInventoryBatch") {
          const payload = args[0] || {};
          const entries = Array.isArray(payload.entries) ? payload.entries : [];
          entries.forEach((e) => {
            const target = MOCK_DATA.items.find((i) => i.code === e.code);
            if (target) {
              const factor = Number(e.factor) > 0 ? Number(e.factor) : 1;
              const addQty =
                e.convertedQty !== undefined && e.convertedQty !== null
                  ? Number(e.convertedQty)
                  : Number(e.qty || 0) * factor;
              const baseUnit = e.baseUnit || target.baseUnit || target.unit;
              target.unit = baseUnit;
              target.baseUnit = baseUnit;
              target.countedQty =
                e.mode === "overwrite" ? addQty : target.countedQty + addQty;
              target.isCounted = true;
            }
          });
          resolve({
            success: true,
            message: `[MOCK] Đã lưu ${entries.length} mặt hàng vào kỳ ${payload.period}.`,
          });
          return;
        }
        resolve({ ok: true });
      }, 180);
      return;
    }

    function attempt(remaining, attemptNo) {
      runner
        .withSuccessHandler((res) => resolve(res))
        .withFailureHandler((err) => {
          const msg = err && err.message ? err.message : String(err);
          if (remaining > 0 && RETRYABLE_ERROR_RE.test(msg)) {
            if (typeof onRetry === "function") onRetry(attemptNo + 1);
            setTimeout(() => attempt(remaining - 1, attemptNo + 1), delayMs);
          } else {
            reject(new Error(msg));
          }
        })
        [fnName](...args);
    }

    attempt(retries, 1);
  });
}
