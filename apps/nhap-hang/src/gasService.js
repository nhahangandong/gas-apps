import { callGas } from "./gasClient.js";

export function buildVendorKey(vendor, idx) {
  const code = String(vendor?.code || "").trim();
  const name = String(vendor?.name || "").trim();
  return code ? `${code}__${name}__${idx}` : `__${name}__${idx}`;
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

  return {
    ok: true,
    date: res.date || date,
    items: Array.isArray(res.items) ? res.items : [],
    vendors,
    costGroups: Array.isArray(res.costGroups) ? res.costGroups : [],
  };
}

export function buildOrderReceiveBatchPayload({
  date,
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

  return {
    payload: {
      date,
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
      entries: pendingEntries,
    },
    distinctSuppliers,
  };
}

export function submitOrderReceiveBatch(payload) {
  return callGas("submitOrderReceiveBatch", [payload], 0);
}
