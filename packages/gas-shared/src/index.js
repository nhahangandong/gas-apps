export function callGas(fnName, ...args) {
  return new Promise((resolve, reject) => {
    const runner = globalThis.google?.script?.run;
    if (!runner) {
      reject(new Error(`google.script.run khong kha dung khi goi "${fnName}"`));
      return;
    }
    runner
      .withSuccessHandler(resolve)
      .withFailureHandler((err) =>
        reject(err instanceof Error ? err : new Error(String(err))),
      )
      [fnName](...args);
  });
}

export function buildSchemaIndex(rows = []) {
  const map = new Map();
  for (const r of rows) {
    if (!r || !r.col_key) continue;
    map.set(String(r.col_key).trim(), r);
  }
  return map;
}

export function formatNumber(value, fractionDigits = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  return new Intl.NumberFormat("vi-VN", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(num);
}

export * from "./format.js";
export * from "./dateAndNumber.js";
export * from "./viewport.js";
