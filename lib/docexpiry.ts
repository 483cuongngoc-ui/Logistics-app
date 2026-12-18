import type { Lang } from "./i18n";
import { daysBetween } from "./format";
import { getSteps, progress } from "./process";

/**
 * Hạn hiệu lực của chứng từ (C/O, L/C, giấy phép, kiểm dịch…).
 * Ngày hết hạn do người dùng nhập theo ngày ghi trên chứng từ; ở đây chỉ đếm số ngày còn lại.
 */
export type DocLevel = "ok" | "warn" | "bad";

export function docExpiry(expiresAt: Date | null, warnDays: number, today = new Date()) {
  if (!expiresAt) return null;
  const t = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const left = daysBetween(t, expiresAt); // 0 = hết hạn cuối ngày hôm nay
  const level: DocLevel = left < 0 ? "bad" : left <= warnDays ? "warn" : "ok";
  return { left, level };
}

export const docExpiryText = (left: number, lang: Lang = "vi") =>
  lang === "en"
    ? left < 0 ? `Expired ${-left} day(s) ago` : left === 0 ? "Expires today" : `${left} day(s) left`
    : left < 0 ? `Đã hết hạn ${-left} ngày` : left === 0 ? "Hết hạn hôm nay" : `Còn ${left} ngày`;

interface ShipLike {
  id: string; code: string; direction: string; mode: string; completedSteps: number[];
  documents: { id: string; name: string; expiresAt: Date | null }[];
}

/** Chứng từ đã hoặc sắp hết hạn của các lô chưa hoàn tất, sắp xếp theo số ngày còn lại. */
export function docExpiryStatus<T extends ShipLike>(list: T[], warnDays: number, today = new Date()) {
  const out: { s: T; d: T["documents"][number]; left: number; level: DocLevel }[] = [];
  for (const s of list) {
    const pr = progress(s.completedSteps, getSteps(s.direction, s.mode).length);
    if (pr.done >= pr.total) continue;
    for (const d of s.documents) {
      const x = docExpiry(d.expiresAt, warnDays, today);
      if (x && x.level !== "ok") out.push({ s, d, ...x });
    }
  }
  return out.sort((a, b) => a.left - b.left);
}
