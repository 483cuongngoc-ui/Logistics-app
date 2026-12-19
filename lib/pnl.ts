/**
 * Lãi/lỗ từng lô: dự toán (người dùng nhập) so với thực tế (lấy từ công nợ: phải thu = doanh thu, phải trả = chi phí).
 * Quy đổi về USD: USD giữ nguyên, VND chia tỷ giá của lô; loại tiền khác chưa quy đổi được thì tách riêng.
 */
import { calcImport } from "./calc";

export interface BudgetLine { type: "REV" | "COST"; label: string; amount: number; currency: string }

export function readBudget(v: unknown): BudgetLine[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 100).flatMap((r) => {
    if (!r || typeof r !== "object") return [];
    const o = r as Record<string, unknown>;
    const amount = parseFloat(String(o.amount ?? "").replace(",", "."));
    if (!Number.isFinite(amount) || amount < 0) return [];
    return [{ type: o.type === "REV" ? "REV" : "COST", label: String(o.label ?? "").trim().slice(0, 120), amount, currency: String(o.currency ?? "USD").toUpperCase().slice(0, 3) || "USD" } as BudgetLine];
  });
}

/** Dự toán gợi ý từ chi phí đã nhập trên lô (dùng khi chưa có dự toán). */
export function suggestBudget(s: { direction: string; incoterm: string; invoiceValue: number; freight: number; insurance: number; otherCosts: number; dutyRate: number; vatRate: number }, en = false): BudgetLine[] {
  const out: BudgetLine[] = [];
  if (s.freight) out.push({ type: "COST", label: en ? "Freight" : "Cước vận tải", amount: s.freight, currency: "USD" });
  if (s.insurance) out.push({ type: "COST", label: en ? "Insurance" : "Bảo hiểm", amount: s.insurance, currency: "USD" });
  if (s.otherCosts) out.push({ type: "COST", label: en ? "Local charges & trucking" : "Phí local, vận chuyển nội địa", amount: s.otherCosts, currency: "USD" });
  if (s.direction === "IMPORT" && s.dutyRate) out.push({ type: "COST", label: en ? "Import duty" : "Thuế nhập khẩu", amount: Math.round(calcImport(s).duty * 100) / 100, currency: "USD" });
  return out;
}

export function toUsd(amount: number, currency: string, fx: number): number | null {
  if (currency === "USD") return amount;
  if (currency === "VND" && fx > 0) return amount / fx;
  return null;
}

interface Money { amount: number; currency: string }
function total(list: Money[], fx: number) {
  let usd = 0;
  const other: Record<string, number> = {};
  for (const m of list) {
    const u = toUsd(m.amount, m.currency, fx);
    if (u == null) other[m.currency] = (other[m.currency] ?? 0) + m.amount;
    else usd += u;
  }
  return { usd, other };
}

export function pnl(budget: BudgetLine[], payments: { kind: string; amount: number; currency: string }[], fx: number) {
  const estRev = total(budget.filter((b) => b.type === "REV"), fx);
  const estCost = total(budget.filter((b) => b.type === "COST"), fx);
  const actRev = total(payments.filter((p) => p.kind === "RECEIVABLE"), fx);
  const actCost = total(payments.filter((p) => p.kind === "PAYABLE"), fx);
  const estProfit = estRev.usd - estCost.usd;
  const actProfit = actRev.usd - actCost.usd;
  const unconverted = [estRev, estCost, actRev, actCost].some((t) => Object.keys(t.other).length > 0);
  return {
    estRev, estCost, actRev, actCost, estProfit, actProfit,
    estMargin: estRev.usd ? (estProfit / estRev.usd) * 100 : null,
    actMargin: actRev.usd ? (actProfit / actRev.usd) * 100 : null,
    costVariance: actCost.usd - estCost.usd,
    unconverted,
    hasData: budget.length > 0 || payments.length > 0,
  };
}
