import { calcImport, logisticsCost } from "@/lib/calc";

type Row = {
  origin: string; destination: string; partner: string; incoterm: string;
  invoiceValue: number; freight: number; insurance: number; otherCosts: number;
};

export interface GroupRow {
  label: string;
  count: number;
  value: number; // giá trị hàng (USD)
  cost: number; // chi phí logistics (USD)
  ratio: number; // chi phí / giá trị, %
  avgCost: number; // chi phí bình quân mỗi lô
}

/** Gom nhóm chi phí logistics theo một khóa (tuyến, đối tác, Incoterm…), sắp xếp chi phí giảm dần. */
export function groupCost<T extends Row>(list: T[], key: (s: T) => string): GroupRow[] {
  const map = new Map<string, GroupRow>();
  for (const s of list) {
    const label = key(s) || "(chưa ghi)";
    const g = map.get(label) ?? { label, count: 0, value: 0, cost: 0, ratio: 0, avgCost: 0 };
    g.count += 1;
    g.value += s.invoiceValue;
    g.cost += logisticsCost(s);
    map.set(label, g);
  }
  return [...map.values()]
    .map((g) => ({ ...g, ratio: g.value ? (g.cost / g.value) * 100 : 0, avgCost: g.count ? g.cost / g.count : 0 }))
    .sort((a, b) => b.cost - a.cost);
}

export const routeOf = (s: Row) =>
  s.origin || s.destination ? `${s.origin || "?"} → ${s.destination || "?"}` : "";

export { calcImport };
