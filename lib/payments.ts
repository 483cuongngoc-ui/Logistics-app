import { locale, type Lang } from "./i18n";
import { daysBetween } from "./format";

export const KIND_LABEL: Record<string, string> = { PAYABLE: "Phải trả", RECEIVABLE: "Phải thu" };
export const kindLabel = (k: string, lang: Lang = "vi") => (lang === "en" ? ({ PAYABLE: "Payable", RECEIVABLE: "Receivable" } as Record<string, string>)[k] ?? k : KIND_LABEL[k] ?? k);
/** Tên phương thức để hiển thị (giá trị lưu là tiếng Việt cho vài phương thức). */
export const methodLabel = (m: string, lang: Lang = "vi") => (lang === "en" ? ({ "Tiền mặt": "Cash", "Bù trừ": "Netting", "Khác": "Other" } as Record<string, string>)[m] ?? m : m);
export const METHODS = ["T/T", "L/C", "D/P", "D/A", "CAD", "Tiền mặt", "Bù trừ", "Khác"];
export const CURRENCIES = ["USD", "VND", "EUR", "CNY", "JPY", "KRW", "SGD", "THB"];

export interface PaymentLike {
  id: string; kind: string; party: string; description: string; amount: number; currency: string;
  method: string; dueDate: Date | null; paidAt: Date | null;
}

export type PayLevel = "ok" | "warn" | "bad" | "paid";

/** Trạng thái một khoản: đã thanh toán, quá hạn, sắp đến hạn (≤ warnDays) hoặc còn xa. */
export function paymentStatus(p: Pick<PaymentLike, "dueDate" | "paidAt">, warnDays: number, today = new Date(), lang: Lang = "vi") {
  const en = lang === "en";
  if (p.paidAt) return { level: "paid" as PayLevel, left: null as number | null, text: en ? "Paid" : "Đã thanh toán" };
  if (!p.dueDate) return { level: "ok" as PayLevel, left: null, text: en ? "No due date" : "Chưa có hạn" };
  const t = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const left = daysBetween(t, p.dueDate);
  const level: PayLevel = left < 0 ? "bad" : left <= warnDays ? "warn" : "ok";
  const text = en
    ? left < 0 ? `${-left} day(s) overdue` : left === 0 ? "Due today" : `${left} day(s) left`
    : left < 0 ? `Quá hạn ${-left} ngày` : left === 0 ? "Đến hạn hôm nay" : `Còn ${left} ngày`;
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

export const money = (n: number, cur: string, lang: Lang = "vi") =>
  n.toLocaleString(locale(lang), { maximumFractionDigits: cur === "VND" || cur === "JPY" || cur === "KRW" ? 0 : 2 }) + " " + cur;

export const sumText = (m: Record<string, number>, lang: Lang = "vi") =>
  Object.entries(m).filter(([, v]) => v).map(([c, v]) => money(v, c, lang)).join(" + ") || "0";

/** Các khoản chưa thanh toán đã quá hạn hoặc sắp đến hạn, sắp xếp theo hạn. */
export function duePayments<T extends PaymentLike>(list: T[], warnDays: number, today = new Date(), lang: Lang = "vi") {
  return list
    .map((p) => ({ p, ...paymentStatus(p, warnDays, today, lang) }))
    .filter((x) => x.level === "bad" || x.level === "warn")
    .sort((a, b) => (a.left ?? 0) - (b.left ?? 0));
}
