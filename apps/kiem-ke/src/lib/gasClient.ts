export interface UnitOption {
  label: string;
  factor: number;
  isBase?: boolean;
}

export interface InventoryItem {
  code: string;
  name: string;
  category: string;
  department: string;
  unit: string;
  baseUnit: string;
  countedQty: number;
  isCounted: boolean;
  units: UnitOption[];
}

export interface InventoryDataResponse {
  ok: boolean;
  error?: string;
  period: string;
  periods: string[];
  departments: string[];
  items: InventoryItem[];
}

export interface InventorySubmitEntry {
  code: string;
  name: string;
  qty: number;
  factor: number;
  unitLabel: string;
  baseUnit: string;
  department: string;
  locationNote?: string;
  convertedQty: number;
  mode: "add" | "overwrite";
}

export interface InventorySubmitPayload {
  period: string;
  staffName: string;
  areaNote: string;
  entries: InventorySubmitEntry[];
}

export interface SubmitInventoryResult {
  success?: boolean;
  ok?: boolean;
  error?: string;
  message: string;
}

interface GasRunner {
  withSuccessHandler: (cb: (res: unknown) => void) => GasRunner;
  withFailureHandler: (cb: (err: { message?: string } | null) => void) => GasRunner;
  [fnName: string]: unknown;
}

const MOCK_DATA: InventoryDataResponse = {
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

export function callGas<T = unknown>(
  fnName: string,
  args: unknown[] = [],
  retries = 1,
  delayMs = 1200,
  onRetry?: (attemptNo: number) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const g = (window as unknown as { google?: { script?: { run?: GasRunner } } }).google;
    const runner = g?.script?.run;
    const initialFn = runner ? runner[fnName] : undefined;

    if (!runner || typeof initialFn !== "function") {
      setTimeout(() => {
        if (fnName === "getInventoryData") {
          const period = String(args[0] || MOCK_DATA.period);
          resolve({ ...MOCK_DATA, period } as unknown as T);
          return;
        }
        if (fnName === "submitInventoryBatch") {
          const payload = (args[0] || {}) as InventorySubmitPayload;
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
            message: `[MOCK] Đã lưu ${entries.length} mặt hàng vào kỳ ${payload.period || MOCK_DATA.period}.`,
          } as unknown as T);
          return;
        }
        resolve({ ok: true } as unknown as T);
      }, 180);
      return;
    }

    const activeRunner: GasRunner = runner;

    function attempt(remaining: number, attemptNo: number) {
      const chained = activeRunner
        .withSuccessHandler((res: unknown) => resolve(res as T))
        .withFailureHandler((err: { message?: string } | null) => {
          const msg = err && err.message ? err.message : String(err);
          if (remaining > 0 && RETRYABLE_ERROR_RE.test(msg)) {
            onRetry?.(attemptNo + 1);
            setTimeout(() => attempt(remaining - 1, attemptNo + 1), delayMs);
          } else {
            reject(new Error(msg));
          }
        });

      const callable = chained[fnName];
      if (typeof callable !== "function") {
        reject(new Error(`Không tìm thấy hàm GAS: ${fnName}`));
        return;
      }

      Reflect.apply(callable as (...fnArgs: unknown[]) => unknown, chained, args);
    }

    attempt(retries, 1);
  });
}
