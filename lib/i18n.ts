/**
 * Đa ngôn ngữ đơn giản: mỗi chuỗi giao diện viết kèm bản tiếng Việt và tiếng Anh tại chỗ, L("Lô hàng", "Shipments").
 * Dùng được cả ở server lẫn client (không phụ thuộc next/headers).
 */
export type Lang = "vi" | "en";
export type L = (vi: string, en: string) => string;

export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: "vi", label: "Tiếng Việt", short: "VI" },
  { code: "en", label: "English", short: "EN" },
];

export const isLang = (v: unknown): v is Lang => v === "vi" || v === "en";
export const mkL = (lang: Lang): L => (vi, en) => (lang === "en" ? en : vi);
export const locale = (lang: Lang) => (lang === "en" ? "en-US" : "vi-VN");

/** Định dạng số theo ngôn ngữ (vi: 1.234,5 · en: 1,234.5). */
export const num = (n: number, lang: Lang = "vi", digits = 0, maxDigits = digits) =>
  n.toLocaleString(locale(lang), { minimumFractionDigits: digits, maximumFractionDigits: maxDigits });
