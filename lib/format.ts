export const usd = (n: number) =>
  n.toLocaleString("vi-VN", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " USD";
export const vnd = (n: number) => Math.round(n).toLocaleString("vi-VN") + " ₫";
export const fmtDate = (d?: Date | null) =>
  d ? d.toLocaleDateString("vi-VN", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" }) : "—";
export const inputDate = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
export const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000);
