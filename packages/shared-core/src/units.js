import { roundQty, formatQty } from "./format.js";

export function getItemUnits(item, fallbackUnit = "") {
  if (Array.isArray(item?.units) && item.units.length > 0) {
    return item.units;
  }
  const baseLabel = String(item?.baseUnit || fallbackUnit || "").trim();
  return [{ label: baseLabel, factor: 1, isBase: true }];
}

export function getDefaultUnitIndex(item, mode = "ORDER", fallbackUnit = "") {
  const units = getItemUnits(item, fallbackUnit);
  if (String(mode || "").toUpperCase() === "RECEIVE") {
    const idx = units.findIndex((u) => Boolean(u?.isDefault));
    return idx >= 0 ? idx : 0;
  }
  const baseIdx = units.findIndex((u) => Boolean(u?.isBase));
  return baseIdx >= 0 ? baseIdx : 0;
}

export function getUnitFactor(unit, decimals = 4, minFactor = 0.0001) {
  const rawFactor = Number(unit?.factor ?? 1);
  const rounded = roundQty(rawFactor, decimals);
  return Math.max(rounded || 1, minFactor);
}

export function calcConvertedQty(qty, factor = 1, decimals = 4) {
  const nQty = Number(qty);
  if (!isFinite(nQty) || nQty <= 0) return 0;
  const safeFactor = Math.max(roundQty(factor, decimals) || 1, 0.0001);
  return roundQty(nQty * safeFactor, decimals);
}

export function calcReverseUnitQty(baseQty, factor = 1, decimals = 4) {
  const nBase = Number(baseQty);
  if (!isFinite(nBase) || nBase <= 0) return 0;
  const safeFactor = Math.max(roundQty(factor, decimals) || 1, 0.0001);
  return roundQty(nBase / safeFactor, decimals);
}

export function calcLineTotal(qty, unitPrice, decimals = 4) {
  const nQty = Number(qty);
  const nPrice = Number(unitPrice);
  if (!isFinite(nQty) || nQty <= 0 || !isFinite(nPrice) || nPrice <= 0) {
    return 0;
  }
  return roundQty(nQty * nPrice, decimals);
}

export function formatConversionHint(convertedQty, baseUnit = "", decimals = 4) {
  const cleanUnit = String(baseUnit || "").trim();
  const qtyText = formatQty(convertedQty, decimals);
  return cleanUnit ? `Quy đổi: ${qtyText} ${cleanUnit}` : `Quy đổi: ${qtyText}`;
}
