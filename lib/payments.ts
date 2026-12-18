import { daysBetween } from "./format";

export const KIND_LABEL: Record<string, string> = { PAYABLE: "Phải trả", RECEIVABLE: "Phải thu" };
export const METHODS = ["T/T", "L/C", "D/P", "D/A", "CAD", "Tiền mặt", "Bù trừ", "Khác"];
export const CURRENCIES = ["USD", "VND", "EUR", "CNY", "JPY", "KRW", "SGD", "THB"];

export interface PaymentLike {
  id: string; kind: string; party: string; description: string; amount: number; currency: string;
  method: string; dueDate: Date | null; paidAt: Date | null;
}

export type PayLevel = "ok" | "warn" | "bad" | "paid";

/** Trạng thái một khoản: đã thanh toán, quá hạn, sắp đến hạn (≤ warnDays) hoặc còn xa. */
export function paymentStatus(p: Pick<PaymentLike, "dueDate" | "paidAt">, warnDays: number, today = new Date()) {
  if (p.paidAt) return { level: "paid" as PayLevel, left: null as number | null, text: "Đã thanh toán" };
  if (!p.dueDate) return { level: "ok" as PayLevel, left: null, text: "Chưa có hạn" };
  const t = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const left = daysBetween(t, p.dueDate);
  const level: PayLevel = left < 0 ? "bad" : left <= warnDays ? "warn" : "ok";
  const text = left < 0 ? `Quá hạn ${-left} ngày` : left === 0 ? "Đến hạn hôm nay" : `Còn ${left} ngày`;
  return { level, left, text };
}

/** Tổng còn nợ theo chiều (phải trả / phải thu) và loại tiền. */
export function outstanding(list: PaymentLike[]) {
  const out: Record<string, Record<string, number>> = { PAYABLE: {}, RECEIVABLE: {} };
  for (const p of list) {
    if (p.paidAt) continue;
    const m = (out[p.kind] ??= {});
    m[p.currency] = (m[p.currency] ?? 0) + p.amount;
  }
  return out;
}

export const money = (n: number, cur: string) =>
  n.toLocaleString("vi-VN", { maximumFractionDigits: cur === "VND" || cur === "JPY" || cur === "KRW" ? 0 : 2 }) + " " + cur;

export const sumText = (m: Record<string, number>) =>
  Object.entries(m).filter(([, v]) => v).map(([c, v]) => money(v, c)).join(" + ") || "0";

/** Các khoản chưa thanh toán đã quá hạn hoặc sắp đến hạn, sắp xếp theo hạn. */
export function duePayments<T extends PaymentLike>(list: T[], warnDays: number, today = new Date()) {
  return list
    .map((p) => ({ p, ...paymentStatus(p, warnDays, today) }))
    .filter((x) => x.level === "bad" || x.level === "warn")
    .sort((a, b) => (a.left ?? 0) - (b.left ?? 0));
}
