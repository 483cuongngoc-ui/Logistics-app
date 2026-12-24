/**
 * Lãi/lỗ từng lô: dự toán (người dùng nhập) so với thực tế (lấy từ công nợ: phải thu = doanh thu, phải trả = chi phí).
 * Mọi số được quy về VND (xem pnl()).
 */
import { calcImport } from "./calc";
import { paymentVnd, vndPerUnit, type RateTable } from "./payments";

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

/**
 * Quy đổi về VND. Khoản công nợ đã thanh toán dùng tỷ giá chốt ngày thanh toán; khoản chưa thanh toán và dự toán
 * dùng tỷ giá tham khảo hiện tại. Không có bảng tỷ giá thì USD dùng tỷ giá của lô (fallbackUsd). Loại tiền không quy đổi được thì tách riêng.
 */
type Pay = { kind: string; amount: number; currency: string; paidAt?: Date | null; vndRate?: number | null };
interface Money { amount: number; currency: string; paidAt?: Date | null; vndRate?: number | null }

function rateFor(currency: string, table: RateTable | null, fallbackUsd: number) {
  const r = vndPerUnit(currency, table);
  if (r) return r;
  if (currency === "USD" && fallbackUsd > 0) return fallbackUsd;
  return null;
}

function total(list: Money[], table: RateTable | null, fallbackUsd: number) {
  let vnd = 0, locked = 0;
  const other: Record<string, number> = {};
  for (const m of list) {
    const v = paymentVnd({ amount: m.amount, currency: m.currency, paidAt: m.paidAt ?? null, vndRate: m.vndRate }, null);
    if (v.basis === "vnd" || v.basis === "locked") { vnd += v.vnd!; if (v.basis === "locked") locked++; continue; }
    const r = rateFor(m.currency, table, fallbackUsd);
    if (r == null) other[m.currency] = (other[m.currency] ?? 0) + m.amount;
    else vnd += m.amount * r;
  }
  return { vnd, other, locked };
}

export function pnl(budget: BudgetLine[], payments: Pay[], table: RateTable | null, fallbackUsd = 0) {
  const estRev = total(budget.filter((b) => b.type === "REV"), table, fallbackUsd);
  const estCost = total(budget.filter((b) => b.type === "COST"), table, fallbackUsd);
  const actRev = total(payments.filter((p) => p.kind === "RECEIVABLE"), table, fallbackUsd);
  const actCost = total(payments.filter((p) => p.kind === "PAYABLE"), table, fallbackUsd);
  const estProfit = estRev.vnd - estCost.vnd;
  const actProfit = actRev.vnd - actCost.vnd;
  const unconverted = [estRev, estCost, actRev, actCost].some((t) => Object.keys(t.other).length > 0);
  return {
    estRev, estCost, actRev, actCost, estProfit, actProfit,
    estMargin: estRev.vnd ? (estProfit / estRev.vnd) * 100 : null,
    actMargin: actRev.vnd ? (actProfit / actRev.vnd) * 100 : null,
    costVariance: actCost.vnd - estCost.vnd,
    unconverted,
    lockedCount: actRev.locked + actCost.locked,
    hasData: budget.length > 0 || payments.length > 0,
  };
}
