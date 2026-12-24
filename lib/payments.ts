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

/* ---------- Quy đổi về VND ---------- */

/** Bảng tỷ giá tối thiểu cần cho quy đổi (khớp FxTable trong lib/fx.ts: 1 USD = rates[x] đơn vị x). */
export interface RateTable { rates: Record<string, number> }

/** Số VND cho 1 đơn vị `cur` theo bảng tỷ giá; null nếu bảng không có loại tiền đó. */
export function vndPerUnit(cur: string, table: RateTable | null): number | null {
  if (cur === "VND") return 1;
  const v = table?.rates.VND, c = table?.rates[cur];
  return v && c ? v / c : null;
}

export type VndBasis = "vnd" | "locked" | "live" | "none";

/**
 * Quy đổi một khoản về VND.
 * - Đã thanh toán và có tỷ giá đã chốt: dùng tỷ giá chốt ngày thanh toán ("locked").
 * - Chưa thanh toán (hoặc đã TT nhưng chưa có tỷ giá): tạm tính theo tỷ giá hiện tại ("live").
 */
export function paymentVnd(p: { amount: number; currency: string; paidAt: Date | null; vndRate?: number | null }, table: RateTable | null): { vnd: number | null; rate: number | null; basis: VndBasis } {
  if (p.currency === "VND") return { vnd: p.amount, rate: 1, basis: "vnd" };
  if (p.paidAt && p.vndRate && p.vndRate > 0) return { vnd: p.amount * p.vndRate, rate: p.vndRate, basis: "locked" };
  const r = vndPerUnit(p.currency, table);
  return r ? { vnd: p.amount * r, rate: r, basis: "live" } : { vnd: null, rate: null, basis: "none" };
}

/** Tổng VND theo chiều: còn nợ (tạm tính tỷ giá hiện tại) và đã thanh toán (tỷ giá chốt). `missing` = có khoản không quy đổi được. */
export function vndTotals(list: (PaymentLike & { vndRate?: number | null })[], table: RateTable | null) {
  const z = () => ({ open: 0, paid: 0, missing: false });
  const out: Record<"PAYABLE" | "RECEIVABLE", ReturnType<typeof z>> = { PAYABLE: z(), RECEIVABLE: z() };
  for (const p of list) {
    const t = out[p.kind === "RECEIVABLE" ? "RECEIVABLE" : "PAYABLE"];
    const v = paymentVnd(p, table);
    if (v.vnd == null) { t.missing = true; continue; }
    if (p.paidAt) t.paid += v.vnd; else t.open += v.vnd;
  }
  return out;
}

/** Đọc tỷ giá người dùng nhập (chấp nhận 25.412, 25,412.5, 25412,5). */
export function parseRate(s: string): number | null {
  let t = s.trim().replace(/\s/g, "");
  if (!t) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, "");
  else t = t.replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) && n > 0 && n < 1e7 ? n : null;
}
