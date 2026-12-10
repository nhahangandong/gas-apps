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
      error: res?.error || "Dữ liệu trả về không hợp lệ.",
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
    department: String(v.department || "").trim(),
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

export function submitOrderReceiveBatch(payload) {
  return callGas("submitOrderReceiveBatch", [payload], 0);
}
