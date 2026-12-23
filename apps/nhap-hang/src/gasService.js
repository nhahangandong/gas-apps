import { callGas } from "./gasClient.js";

export function buildVendorKey(vendor, idx) {
  const code = String(vendor?.code || "").trim();
  const name = String(vendor?.name || "").trim();
  return code ? `${code}__${name}__${idx}` : `__${name}__${idx}`;
}

export function formatVoucherDateCompact(dateIso) {
  const clean = String(dateIso || "").trim();
  const digits = clean.replace(/\D/g, "");
  if (digits.length >= 8) return digits.slice(0, 8);
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

export function buildVoucherCode(dateIso, sequence = 1) {
  const ymd = formatVoucherDateCompact(dateIso);
  const seqNum = Math.max(1, parseInt(sequence, 10) || 1);
  const seqStr = String(seqNum).padStart(2, "0");
  return `MH${ymd}${seqStr}`;
}

export async function fetchDailyOrderReceiveData(date, forceRefresh = false) {
  const res = await callGas("getDailyOrderReceiveData", [
    date,
    Boolean(forceRefresh),
  ]);
  if (!res || res.ok === false) {
    return {
      ok: false,
      error: (res && res.error) || "Dữ liệu trả về không hợp lệ.",
      date,
      nextSequence: 1,
      suggestedVoucherCode: buildVoucherCode(date, 1),
      items: [],
      vendors: [],
      costGroups: [],
    };
  }

  const rawVendors = Array.isArray(res.vendors) ? res.vendors : [];
  const vendors = rawVendors.map((v, idx) => ({
    code: String(v.code || "").trim(),
    name: String(v.name || "").trim(),
    group: String(v.group || "").trim(),
    warehouse: String(v.warehouse || v.department || "").trim(),
    department: String(v.department || v.warehouse || "").trim(),
    note: String(v.note || "").trim(),
    _key: buildVendorKey(v, idx),
  }));

  const resolvedDate = res.date || date;
  const nextSequence = Math.max(1, parseInt(res.nextSequence, 10) || 1);
  const suggestedVoucherCode =
    String(res.suggestedVoucherCode || "").trim() ||
    buildVoucherCode(resolvedDate, nextSequence);

  return {
    ok: true,
    date: resolvedDate,
    nextSequence,
    suggestedVoucherCode,
    items: Array.isArray(res.items) ? res.items : [],
    vendors,
    costGroups: Array.isArray(res.costGroups) ? res.costGroups : [],
  };
}

export function buildOrderReceiveBatchPayload({
  date,
  voucherCode,
  mode,
  staffName,
  pendingEntries,
}) {
  const distinctSuppliers = Array.from(
    new Set(
      pendingEntries
        .map((e) => String(e.supplierName || e.supplierCode || "").trim())
        .filter(Boolean),
    ),
  );
  const firstEntryWithVendor = pendingEntries.find(
    (e) => e.supplierName || e.supplierCode,
  );
  const cleanVoucherCode = String(voucherCode || "")
    .trim()
    .toUpperCase();

  const enrichedEntries = pendingEntries.map((entry) => {
    const entryVoucher = String(
      entry.maPhieu || entry.voucherCode || cleanVoucherCode || "",
    )
      .trim()
      .toUpperCase();
    return {
      ...entry,
      maPhieu: entryVoucher,
      voucherCode: entryVoucher,
    };
  });

  return {
    payload: {
      date,
      maPhieu: cleanVoucherCode,
      voucherCode: cleanVoucherCode,
      mode: String(mode || "").toLowerCase(),
      staffName,
      supplierCode:
        distinctSuppliers.length === 1 && firstEntryWithVendor
          ? firstEntryWithVendor.supplierCode
          : "",
      supplierName: distinctSuppliers.length === 1 ? distinctSuppliers[0] : "",
      departmentScope: "",
      costGroupCode: "",
      orderDate: date,
      entries: enrichedEntries,
    },
    distinctSuppliers,
    voucherCode: cleanVoucherCode,
  };
}

export function submitOrderReceiveBatch(payload) {
  return callGas("submitOrderReceiveBatch", [payload], 0);
}
