import type { Lang } from "./i18n";
import { PLACES, placeCode } from "./ports";

export const TRIP_STATUSES = ["PLANNED", "ENROUTE", "DONE", "CANCELLED"] as const;
const TRIP_LABEL: Record<string, [string, string]> = {
  PLANNED: ["Đã lên kế hoạch", "Planned"],
  ENROUTE: ["Đang chạy", "En route"],
  DONE: ["Hoàn thành", "Done"],
  CANCELLED: ["Đã hủy", "Cancelled"],
};
export const tripStatus = (s: string, lang: Lang = "vi") => (TRIP_LABEL[s] ?? TRIP_LABEL.PLANNED)[lang === "en" ? 1 : 0];
export const isTripStatus = (s: string) => (TRIP_STATUSES as readonly string[]).includes(s);

/** Số chỗ 20ft một container chiếm trên xe: 20' = 1, 40'/45' = 2. */
export const slotsOfType = (type: string) => (/^20/.test(type.trim()) ? 1 : 2);

/** Vị trí từ chuỗi "lat, lon" hoặc mã cảng/sân bay có sẵn (VD "Cát Lái (VNCLI)"). */
export function parseLocation(text: string): { lat: number; lon: number } | null {
  const t = text.trim();
  const m = t.match(/^(-?\d{1,2}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)$/);
  if (m) {
    const lat = parseFloat(m[1].replace(",", ".")), lon = parseFloat(m[2].replace(",", "."));
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon };
  }
  const code = placeCode(t);
  const p = code ? PLACES[code] : undefined;
  return p ? { lat: p.lat, lon: p.lon } : null;
}

export interface TruckIn { id: string; capacityKg: number; slots: number; available: boolean }
export interface TripIn { id: string; slots: number; weightKg: number; day: string; pickup: string; truckId: string | null }
export type Unassigned = { tripId: string; reason: "weight" | "slots" | "fleet" };

/**
 * Ghép tự động (first-fit decreasing) theo từng ngày: mỗi xe chạy một chuyến mỗi ngày, chở tối đa `slots` chỗ 20ft
 * và `capacityKg`. Container nặng xếp trước; ưu tiên xe đã có chuyến cùng điểm lấy hàng trong ngày (gộp chuyến),
 * nếu không thì mở xe nhỏ nhất còn vừa (best fit). Chuyến đã có xe được giữ nguyên và chiếm chỗ của xe đó.
 * Đây là heuristic, không đảm bảo tối ưu.
 */
export function autoAssign(trucks: TruckIn[], trips: TripIn[]) {
  const assign: { tripId: string; truckId: string }[] = [];
  const unassigned: Unassigned[] = [];
  const days = [...new Set(trips.map((t) => t.day))];
  for (const day of days) {
    const dayTrips = trips.filter((t) => t.day === day);
    const load = new Map<string, { slots: number; kg: number; pickups: Set<string> }>();
    const use = (truckId: string, t: TripIn) => {
      const l = load.get(truckId) ?? { slots: 0, kg: 0, pickups: new Set<string>() };
      l.slots += t.slots; l.kg += t.weightKg; l.pickups.add(t.pickup.trim().toLowerCase());
      load.set(truckId, l);
    };
    for (const t of dayTrips) if (t.truckId) use(t.truckId, t);
    const pending = dayTrips.filter((t) => !t.truckId).sort((a, b) => b.weightKg - a.weightKg || b.slots - a.slots);
    for (const t of pending) {
      const fits = (tr: TruckIn) => {
        const l = load.get(tr.id);
        return tr.available && (l?.slots ?? 0) + t.slots <= tr.slots && (l?.kg ?? 0) + t.weightKg <= tr.capacityKg;
      };
      const usable = trucks.filter(fits);
      const pk = t.pickup.trim().toLowerCase();
      const pick =
        usable.filter((tr) => pk && load.get(tr.id)?.pickups.has(pk)).sort((a, b) => a.capacityKg - b.capacityKg)[0] ??
        usable.filter((tr) => !load.has(tr.id)).sort((a, b) => a.capacityKg - b.capacityKg)[0] ??
        usable.sort((a, b) => a.capacityKg - b.capacityKg)[0];
      if (pick) { use(pick.id, t); assign.push({ tripId: t.id, truckId: pick.id }); continue; }
      const avail = trucks.filter((tr) => tr.available);
      unassigned.push({
        tripId: t.id,
        reason: !avail.length ? "fleet" : !avail.some((tr) => tr.capacityKg >= t.weightKg && tr.slots >= t.slots) ? (avail.some((tr) => tr.slots >= t.slots) ? "weight" : "slots") : "fleet",
      });
    }
  }
  return { assign, unassigned };
}
