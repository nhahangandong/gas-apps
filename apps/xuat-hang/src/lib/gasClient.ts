export interface DepartmentItem {
  code: string;
  name: string;
}

export interface CatalogItem {
  code: string;
  name: string;
  uom: string;
  dept: string;
  itemGroup: string;
}

export interface CostCenterItem {
  code: string;
  name: string;
  dept: string;
}

export interface CostGroupRule {
  itemGroup: string;
  dept: string;
  costCode: string;
}

export interface ExceptionRule {
  code: string;
  dept: string;
  costCode: string;
}

export interface FormMasterData {
  defaultPeriod: string;
  defaultDate: string;
  items: CatalogItem[];
  departments: DepartmentItem[];
  costCenters: CostCenterItem[];
  costGroupRules: CostGroupRule[];
  exceptionRules: ExceptionRule[];
}

export interface AdjustmentLine {
  maHang: string;
  tenHang: string;
  uom: string;
  slDieuChinh: number;
  gtDieuChinh: number | "";
  maChiPhiNguon: string;
  maChiPhiDich: string;
}

export interface AdjustmentBatchPayload {
  header: {
    kyThang: string;
    ngay: string;
    boPhan: string;
    lyDo: string;
    nguoiLap: string;
  };
  lines: AdjustmentLine[];
}

export interface SubmitBatchResult {
  ok: boolean;
  count?: number;
  startRow?: number;
  endRow?: number;
  message: string;
}

interface GasRunner {
  withSuccessHandler: (cb: (res: unknown) => void) => GasRunner;
  withFailureHandler: (cb: (err: { message?: string } | null) => void) => GasRunner;
  [fnName: string]: unknown;
}

const MOCK_MASTER_DATA: FormMasterData = {
  defaultPeriod: "2026-12",
  defaultDate: "2026-12-23",
  departments: [
    { code: "BÀN", name: "Khu Bàn" },
    { code: "BẾP", name: "Khu Bếp" },
  ],
  items: [
    { code: "HH-B-001", name: "Bia Carlsberg Keg", uom: "Lít", dept: "BÀN", itemGroup: "Bia các loại" },
    { code: "HH-B-002", name: "Bia Heineken 0.0", uom: "Lon (320ml)", dept: "BÀN", itemGroup: "Bia các loại" },
    { code: "NL-RCQ-001", name: "Bầu Canh", uom: "Kg", dept: "BẾP", itemGroup: "Củ quả" },
  ],
  costCenters: [
    { code: "CP-BAN-01", name: "CP Bàn Chính", dept: "BÀN" },
    { code: "CP-BEP-01", name: "CP Bếp Chính", dept: "BẾP" },
    { code: "CP-HUY-01", name: "CP Hủy Hàng", dept: "" },
  ],
  costGroupRules: [
    { itemGroup: "Bia các loại", dept: "BÀN", costCode: "CP-BAN-01" },
    { itemGroup: "Củ quả", dept: "BẾP", costCode: "CP-BEP-01" },
  ],
  exceptionRules: [],
};

const RETRYABLE_ERROR_RE =
  /DEADLINE_EXCEEDED|Service invoked too many times|NetworkError|timed out/i;

export function callGas<T>(
  fnName: string,
  args: unknown[] = [],
  retries = 1,
  delayMs = 1200,
  onRetry?: (attemptNo: number) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const g = (window as unknown as { google?: { script?: { run?: GasRunner } } }).google;
    const runner = g?.script?.run;
    const targetFn = runner ? runner[fnName] : undefined;

    if (!runner || typeof targetFn !== "function") {
      setTimeout(() => {
        if (fnName === "getFormMasterData") {
          resolve(MOCK_MASTER_DATA as unknown as T);
          return;
        }
        if (fnName === "submitAdjustmentBatch") {
          const payload = (args[0] || {}) as AdjustmentBatchPayload;
          const count = Array.isArray(payload.lines) ? payload.lines.length : 0;
          resolve({
            ok: true,
            count,
            message: `[MOCK] Đã lưu ${count} dòng vào DIEU_CHINH.`,
          } as unknown as T);
          return;
        }
        resolve({ ok: true } as unknown as T);
      }, 160);
      return;
    }

    const gasRunner: GasRunner = runner;

    function attempt(remaining: number, attemptNo: number) {
      const fn = gasRunner[fnName];
      if (typeof fn !== "function") {
        reject(new Error(`Không tìm thấy hàm GAS: ${fnName}`));
        return;
      }

      const chained = gasRunner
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
        reject(new Error(`Không tìm thấy hàm GAS sau khi gắn handler: ${fnName}`));
        return;
      }

      Reflect.apply(callable as (...fnArgs: unknown[]) => unknown, chained, args);
    }

    attempt(retries, 1);
  });
}
