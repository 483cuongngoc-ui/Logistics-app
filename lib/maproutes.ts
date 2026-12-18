import { prisma } from "@/lib/db";
import { locate, placeCode } from "@/lib/ports";
import type { MapItem } from "@/components/RouteMap";

type Ship = { id: string; code: string; mode: string; direction: string; origin: string; destination: string; done: boolean };

export type Unresolved = { text: string; code: string | null; shipments: string[] };

export async function customCoords(email: string) {
  const rows = await prisma.placeCoord.findMany({ where: { userEmail: email }, orderBy: { code: "asc" } });
  return { rows, map: new Map(rows.map((r) => [r.code, { lat: r.lat, lon: r.lon }])) };
}

/** Dữ liệu cho bản đồ: lô vẽ được, và các điểm chưa xác định được tọa độ. */
export function mapData(list: Ship[], custom: Map<string, { lat: number; lon: number }>) {
  const items: MapItem[] = [];
  const missing = new Map<string, Unresolved>();
  for (const s of list) {
    const from = locate(s.origin, custom);
    const to = locate(s.destination, custom);
    if (from && to) {
      items.push({ id: s.id, code: s.code, mode: s.mode === "AIR" ? "AIR" : "SEA", direction: s.direction, done: s.done, from, to });
      continue;
    }
    for (const [text, loc] of [[s.origin, from], [s.destination, to]] as const) {
      if (loc || !text?.trim()) continue;
      const code = placeCode(text);
      const key = code ?? text.trim();
      if (!missing.has(key)) missing.set(key, { text: text.trim(), code, shipments: [] });
      const m = missing.get(key)!;
      if (!m.shipments.includes(s.code)) m.shipments.push(s.code);
    }
  }
  return { items, missing: [...missing.values()] };
}
