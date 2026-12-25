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

export interface TransferSummaryFilter {
  fromDate: string;
  toDate: string;
  dept: string;
  reason: string;
}
