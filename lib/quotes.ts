export const quoteTotal = (q: { freight: number; localCharges: number; otherCharges: number }) => q.freight + q.localCharges + q.otherCharges;

/** Nhóm báo giá theo yêu cầu (rfq); trong nhóm, đánh dấu báo giá rẻ nhất và nhanh nhất (so trong cùng loại tiền). */
export function groupQuotes<T extends { rfq: string; currency: string; freight: number; localCharges: number; otherCharges: number; transitDays: number | null; status: string; validUntil: Date | null }>(list: T[], today = new Date()) {
  const groups = new Map<string, T[]>();
  for (const q of list) groups.set(q.rfq, [...(groups.get(q.rfq) ?? []), q]);
  return [...groups.entries()].map(([rfq, qs]) => {
    const live = qs.filter((q) => q.status !== "REJECTED");
    const cheapest = new Map<string, number>();
    for (const q of live) { const t = quoteTotal(q); if (!cheapest.has(q.currency) || t < cheapest.get(q.currency)!) cheapest.set(q.currency, t); }
    const fastest = Math.min(...live.map((q) => q.transitDays ?? Infinity));
    const rows = [...qs].sort((a, b) => (a.currency === b.currency ? quoteTotal(a) - quoteTotal(b) : a.currency.localeCompare(b.currency))).map((q) => ({
      q, total: quoteTotal(q),
      cheapest: q.status !== "REJECTED" && cheapest.get(q.currency) === quoteTotal(q) && live.length > 1,
      fastest: q.status !== "REJECTED" && q.transitDays != null && q.transitDays === fastest && live.length > 1,
      expired: !!q.validUntil && q.validUntil < new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())),
    }));
    return { rfq, rows, chosen: qs.find((q) => q.status === "CHOSEN") ?? null, mixed: new Set(qs.map((q) => q.currency)).size > 1 };
  });
}
