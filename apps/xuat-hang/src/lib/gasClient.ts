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

export interface TransferSummaryFilter {
  fromDate: string;
  toDate: string;
  dept: string;
  reason: string;
}

export interface TransferSummaryRow {
  date: string;
  period: string;
  dept: string;
  code: string;
  name: string;
  unit: string;
  qty: number;
  amount: number;
  srcCode: string;
  srcName: string;
  dstCode: string;
  dstName: string;
  reason: string;
  staff: string;
}

export interface TransferPairSummary {
  srcCode: string;
  srcName: string;
  dstCode: string;
  dstName: string;
  count: number;
  qty: number;
  amount: number;
}

export interface TransferSummaryResponse {
  ok: boolean;
  error?: string;
  rows: TransferSummaryRow[];
  byPair: TransferPairSummary[];
  totals: {
    count: number;
    qty: number;
    amount: number;
  };
}

interface GasRunner {
  withSuccessHandler: (cb: (res: unknown) => void) => GasRunner;
  withFailureHandler: (
    cb: (err: { message?: string } | null) => void,
  ) => GasRunner;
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
    {
      code: "HH-B-001",
      name: "Bia Carlsberg Keg",
      uom: "Lít",
      dept: "BÀN",
      itemGroup: "Bia các loại",
    },
    {
      code: "HH-B-002",
      name: "Bia Heineken 0.0",
      uom: "Lon (320ml)",
      dept: "BÀN",
      itemGroup: "Bia các loại",
    },
    {
      code: "NL-RCQ-001",
      name: "Bầu Canh",
      uom: "Kg",
      dept: "BẾP",
      itemGroup: "Củ quả",
    },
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

const MOCK_SUMMARY_DATA: TransferSummaryResponse = {
  ok: true,
  rows: [
    {
      date: "2026-12-24",
      period: "2026-12",
      dept: "BÀN",
      code: "HH-B-001",
      name: "Bia Carlsberg Keg",
      unit: "Lít",
      qty: 10,
      amount: 350000,
      srcCode: "CP-BAN-01",
      srcName: "CP Bàn Chính",
      dstCode: "CP-HUY-01",
      dstName: "CP Hủy Hàng",
      reason: "HỦY HÀNG",
      staff: "Lan",
    },
    {
      date: "2026-12-24",
      period: "2026-12",
      dept: "BẾP",
      code: "NL-RCQ-001",
      name: "Bầu Canh",
      unit: "Kg",
      qty: 3,
      amount: 60000,
      srcCode: "CP-BEP-01",
      srcName: "CP Bếp Chính",
      dstCode: "",
      dstName: "",
      reason: "ĂN CA",
      staff: "Lan",
    },
  ],
  byPair: [
    {
      srcCode: "CP-BAN-01",
      srcName: "CP Bàn Chính",
      dstCode: "CP-HUY-01",
      dstName: "CP Hủy Hàng",
      count: 1,
      qty: 10,
      amount: 350000,
    },
    {
      srcCode: "CP-BEP-01",
      srcName: "CP Bếp Chính",
      dstCode: "",
      dstName: "",
      count: 1,
      qty: 3,
      amount: 60000,
    },
  ],
  totals: {
    count: 2,
    qty: 13,
    amount: 410000,
  },
};

const RETRYABLE_ERROR_RE =
  /DEADLINE_EXCEEDED|Service invoked too many times|NetworkError|timed out/i;

function buildMockTransferSummary(
  filter: TransferSummaryFilter,
): TransferSummaryResponse {
  const fromDate = filter?.fromDate || "";
  const toDate = filter?.toDate || fromDate;
  const dept = (filter?.dept || "").trim().toUpperCase();
  const reason = (filter?.reason || "").trim().toLowerCase();

  const rows = MOCK_SUMMARY_DATA.rows.filter((r) => {
    if (fromDate && r.date && r.date < fromDate) return false;
    if (toDate && r.date && r.date > toDate) return false;
    if (dept && r.dept.toUpperCase() !== dept) return false;
    if (reason && !r.reason.toLowerCase().includes(reason)) return false;
    return true;
  });

  const pairMap = new Map<string, TransferPairSummary>();
  let qty = 0;
  let amount = 0;

  for (const r of rows) {
    qty += r.qty;
    amount += r.amount;
    const key = `${r.srcCode || "-"}→${r.dstCode || "-"}`;
    const cur = pairMap.get(key) || {
      srcCode: r.srcCode,
      srcName: r.srcName,
      dstCode: r.dstCode,
      dstName: r.dstName,
      count: 0,
      qty: 0,
      amount: 0,
    };
    cur.count += 1;
    cur.qty += r.qty;
    cur.amount += r.amount;
    pairMap.set(key, cur);
  }

  return {
    ok: true,
    rows,
    byPair: Array.from(pairMap.values()).sort((a, b) => b.amount - a.amount),
    totals: {
      count: rows.length,
      qty: Math.round(qty * 10000) / 10000,
      amount: Math.round(amount),
    },
  };
}

export function callGas<T>(
  fnName: string,
  args: unknown[] = [],
  retries = 1,
  delayMs = 1200,
  onRetry?: (attemptNo: number) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const g = (
      window as unknown as { google?: { script?: { run?: GasRunner } } }
    ).google;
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
        if (fnName === "getTransferSummary") {
          const filter = (args[0] || {}) as TransferSummaryFilter;
          resolve(buildMockTransferSummary(filter) as unknown as T);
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
        reject(
          new Error(`Không tìm thấy hàm GAS sau khi gắn handler: ${fnName}`),
        );
        return;
      }

      Reflect.apply(
        callable as (...fnArgs: unknown[]) => unknown,
        chained,
        args,
      );
    }

    attempt(retries, 1);
  });
}
