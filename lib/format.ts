import { locale, type Lang } from "./i18n";

export const usd = (n: number, lang: Lang = "vi") =>
  n.toLocaleString(locale(lang), { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " USD";
export const vnd = (n: number, lang: Lang = "vi") => Math.round(n).toLocaleString(locale(lang)) + " ₫";
/** Ngày dạng dd/mm/yyyy cho cả hai ngôn ngữ (en-GB), tránh nhầm tháng/ngày. */
export const fmtDate = (d?: Date | null) =>
  d ? d.toLocaleDateString("en-GB", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" }) : "—";
export const inputDate = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
export const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000);
