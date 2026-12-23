import type { CatalogItem, CostGroupRule, ExceptionRule } from "./gasClient";

export function foldText(str: unknown): string {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export function compactGroup(str: unknown): string {
  return foldText(str)
    .replace(/\btp\b/g, "thuc pham")
    .replace(/\bcac loai\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

export function formatNum(n: unknown): string {
  const num = Number(n);
  if (!Number.isFinite(num)) return "";
  return num.toLocaleString("vi-VN", { maximumFractionDigits: 4 });
}

export function isInternalSaleReason(reasonText: string): boolean {
  const f = foldText(reasonText);
  return f.includes("ban hang noi bo") || f === "ban hang";
}

export function resolveCodeFromInput(selectedCode: string, rawText: string): string {
  if (selectedCode) return selectedCode.toUpperCase();
  const s = String(rawText || "").trim();
  if (!s) return "";
  const m = s.match(/\(([^)]+)\)\s*$/) || s.match(/^([A-Za-z0-9_-]+)/);
  return m ? m[1].trim().toUpperCase() : s.toUpperCase();
}

export function suggestSourceCostCode(
  item: CatalogItem | null,
  deptCode: string,
  exceptionRules: ExceptionRule[],
  costGroupRules: CostGroupRule[],
): string {
  if (!item) return "";
  const dept = (deptCode || item.dept || "").toUpperCase();
  const code = item.code.toUpperCase();
  const grpFold = foldText(item.itemGroup);
  const grpComp = compactGroup(item.itemGroup);

  const exHit = exceptionRules.find(
    (ex) =>
      ex.code === code &&
      (!ex.dept || ex.dept === "ALL" || !dept || ex.dept === dept),
  );
  if (exHit) return exHit.costCode;

  if (grpFold && dept) {
    const exactPair = costGroupRules.find(
      (r) => r.dept === dept && foldText(r.itemGroup) === grpFold,
    );
    if (exactPair) return exactPair.costCode;

    const compPair = costGroupRules.find(
      (r) =>
        r.dept === dept &&
        grpComp &&
        (compactGroup(r.itemGroup) === grpComp ||
          compactGroup(r.itemGroup).includes(grpComp) ||
          grpComp.includes(compactGroup(r.itemGroup))),
    );
    if (compPair) return compPair.costCode;
  }

  if (grpFold) {
    const exactGrp = costGroupRules.find((r) => foldText(r.itemGroup) === grpFold);
    if (exactGrp) return exactGrp.costCode;
  }

  return "";
}
