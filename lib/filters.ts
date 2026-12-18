import { getSteps, progress } from "./process";
import { logisticsCost } from "./calc";
import { daysBetween } from "./format";
import { freeTimeOf, type FreeOpt, type FreeTimeInput } from "./demdet";
import { docExpiry } from "./docexpiry";

export const STATUS_OPTIONS = [
  { value: "", label: "Mọi trạng thái", en: "All statuses" },
  { value: "chua-bat-dau", label: "Chưa bắt đầu", en: "Not started" },
  { value: "dang-xu-ly", label: "Đang xử lý", en: "In progress" },
  { value: "hoan-tat", label: "Hoàn tất", en: "Completed" },
  { value: "canh-bao", label: "Cảnh báo DEM/DET, lưu kho", en: "DEM/DET or storage warning" },
  { value: "tre", label: "Trễ so với ETA", en: "Late vs ETA" },
  { value: "thieu-chung-tu", label: "Thiếu chứng từ", en: "Missing documents" },
  { value: "ct-het-han", label: "Chứng từ sắp/đã hết hạn", en: "Documents expiring/expired" },
] as const;

export const SORT_OPTIONS = { code: "Mã lô", etd: "ETD", eta: "ETA", progress: "Tiến độ", cost: "Chi phí" } as const;
export const SORT_EN: Record<SortKey, string> = { code: "Code", etd: "ETD", eta: "ETA", progress: "Progress", cost: "Cost" };
export type SortKey = keyof typeof SORT_OPTIONS;

export interface ListParams { q: string; direction: string; mode: string; status: string; sort: SortKey; dir: "asc" | "desc" }

export function parseListParams(sp: Record<string, string | undefined>): ListParams {
  const sort = (sp.sort && sp.sort in SORT_OPTIONS ? sp.sort : "etd") as SortKey;
  const dir = sp.dir === "asc" || sp.dir === "desc" ? sp.dir : sort === "code" ? "asc" : "desc";
  const status = STATUS_OPTIONS.some((o) => o.value === sp.status) ? sp.status! : "";
  return { q: sp.q ?? "", direction: sp.direction ?? "", mode: sp.mode ?? "", status, sort, dir };
}

/** Điều kiện truy vấn cơ sở dữ liệu (tìm kiếm, chiều hàng, phương thức). */
export function shipmentWhere(email: string, p: ListParams) {
  return {
    userEmail: email,
    ...(p.direction ? { direction: p.direction } : {}),
    ...(p.mode ? { mode: p.mode } : {}),
    ...(p.q
      ? { OR: ["code", "partner", "cargo", "origin", "destination", "blNo", "bookingNo", "containerNos", "carrier", "voyage"].map((k) => ({ [k]: { contains: p.q, mode: "insensitive" as const } })) }
      : {}),
  };
}

type Item = FreeTimeInput & {
  etd: Date | null; freight: number; insurance: number; otherCosts: number;
  documents: { received: boolean; expiresAt?: Date | null }[];
};

/** Lọc theo trạng thái (tính từ tiến độ, ngày, chứng từ) và sắp xếp. */
export function filterAndSort<T extends Item>(list: T[], p: ListParams, opt: FreeOpt & { docWarnDays?: number }, today = new Date()) {
  const info = new Map(list.map((s) => {
    const pr = progress(s.completedSteps, getSteps(s.direction, s.mode).length);
    const ft = freeTimeOf(s, opt, today);
    const late = s.eta ? (s.actualArrival ? daysBetween(s.eta, s.actualArrival) > 0 : daysBetween(s.eta, today) > 0) : false;
    const docExp = pr.done < pr.total && s.documents.some((d) => (docExpiry(d.expiresAt ?? null, opt.docWarnDays ?? 7, today)?.level ?? "ok") !== "ok");
    return [s.id, { pr, ft, late, missingDocs: s.documents.some((d) => !d.received), docExp }];
  }));
  const keep = (s: T) => {
    const i = info.get(s.id)!;
    switch (p.status) {
      case "chua-bat-dau": return i.pr.done === 0;
      case "dang-xu-ly": return i.pr.done > 0 && i.pr.done < i.pr.total;
      case "hoan-tat": return i.pr.done >= i.pr.total;
      case "canh-bao": return !!i.ft && !i.ft.finished && i.ft.level !== "ok";
      case "tre": return i.late;
      case "thieu-chung-tu": return i.missingDocs;
      case "ct-het-han": return i.docExp;
      default: return true;
    }
  };
  const val = (s: T): number | string | null => {
    switch (p.sort) {
      case "code": return s.code.toLowerCase();
      case "eta": return s.eta?.getTime() ?? null;
      case "progress": return info.get(s.id)!.pr.pct;
      case "cost": return logisticsCost(s);
      default: return s.etd?.getTime() ?? null;
    }
  };
  const sign = p.dir === "asc" ? 1 : -1;
  return list.filter(keep).sort((a, b) => {
    const x = val(a), y = val(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1; // không có ngày luôn xếp cuối
    if (y == null) return -1;
    return (x < y ? -1 : x > y ? 1 : 0) * sign;
  });
}
