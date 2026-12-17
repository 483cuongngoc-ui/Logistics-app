import { daysBetween } from "./format";

/**
 * Theo dõi thời gian miễn phí (free time) cho hàng nhập:
 * - Đường biển: DEM/DET gộp (combined free time), tính từ ngày tàu đến đến khi trả container rỗng.
 * - Hàng không: thời gian lưu kho miễn phí tại kho hàng không, đến khi nhận hàng.
 * Số ngày miễn phí khác nhau theo hãng tàu, hợp đồng và cảng; giá trị mặc định chỉ là giả định.
 */
export const DEFAULT_FREE = { sea: 7, air: 2, warn: 2 };

// Thứ tự bước (bắt đầu từ 1) trong getSteps("IMPORT", …)
const STEP_RELEASED = 13; // thông quan, lấy container ra khỏi cảng / nhận hàng tại kho hàng không
const STEP_EMPTY_RETURNED = 15; // trả container rỗng (chỉ đường biển)

export function freeTimeFromNotes(notes: string): number | null {
  const m = notes.match(/free\s*time\s*[:=]?\s*(\d{1,3})/i);
  return m ? Number(m[1]) : null;
}

export interface FreeTimeInput {
  id: string; code: string; direction: string; mode: string; destination: string;
  eta: Date | null; actualArrival: Date | null; completedSteps: number[]; notes: string;
}

export function freeTimeStatus(list: FreeTimeInput[], opt: { sea: number; air: number; warn: number }, today = new Date()) {
  const t = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  return list
    .filter((s) => s.direction === "IMPORT")
    .map((s) => {
      const sea = s.mode === "SEA";
      const start = s.actualArrival ?? s.eta;
      if (!start || start > t) return null; // chưa đến
      const steps = new Set(s.completedSteps);
      const finished = sea ? steps.has(STEP_EMPTY_RETURNED) : steps.has(STEP_RELEASED);
      if (finished) return null;
      const custom = freeTimeFromNotes(s.notes);
      const free = custom ?? (sea ? opt.sea : opt.air);
      const used = daysBetween(start, t) + 1; // ngày tàu/máy bay đến tính là ngày thứ nhất
      const left = free - used;
      const deadline = new Date(start.getTime() + (free - 1) * 86400000);
      const phase = !sea ? "Lưu kho hàng không" : steps.has(STEP_RELEASED) ? "Giữ container ngoài cảng (DET)" : "Container tại cảng (DEM)";
      const level = left < 0 ? "bad" : left <= opt.warn ? "warn" : "ok";
      return { s, start, free, custom: custom != null, used, left, deadline, phase, level, estimated: !s.actualArrival };
    })
    .filter((x): x is NonNullable<typeof x> => x != null)
    .sort((a, b) => a.left - b.left);
}
