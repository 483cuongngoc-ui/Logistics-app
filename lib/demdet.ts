import type { Lang } from "./i18n";
import { daysBetween } from "./format";
import { readStepDates, stepDate, STEP_RELEASED, STEP_EMPTY_RETURNED } from "./steps";

/**
 * Theo dõi thời gian miễn phí (free time) cho hàng nhập:
 * - Đường biển: DEM/DET gộp (combined free time), tính từ ngày tàu đến đến khi trả container rỗng.
 * - Hàng không: thời gian lưu kho miễn phí tại kho hàng không, đến khi nhận hàng.
 * Số ngày miễn phí khác nhau theo hãng tàu, hợp đồng và cảng; giá trị mặc định chỉ là giả định.
 */
export interface FreeOpt { freeSea: number; freeAir: number; warnDays: number }

export function freeTimeFromNotes(notes: string): number | null {
  const m = notes.match(/free\s*time\s*[:=]?\s*(\d{1,3})/i);
  return m ? Number(m[1]) : null;
}

export interface FreeTimeInput {
  id: string; code: string; direction: string; mode: string; destination: string;
  eta: Date | null; actualArrival: Date | null; completedSteps: number[]; stepDates: unknown; notes: string;
}

const utcDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** Tình trạng free time của một lô; null nếu không áp dụng (hàng xuất hoặc chưa đến). */
export function freeTimeOf<T extends FreeTimeInput>(s: T, opt: FreeOpt, today = new Date(), lang: Lang = "vi") {
  if (s.direction !== "IMPORT") return null;
  const t = utcDay(today);
  const sea = s.mode === "SEA";
  const start = s.actualArrival ?? s.eta;
  if (!start || start > t) return null;
  const steps = new Set(s.completedSteps);
  const dates = readStepDates(s.stepDates);
  const endStep = sea ? STEP_EMPTY_RETURNED : STEP_RELEASED;
  const finished = steps.has(endStep);
  const endDate = finished ? stepDate(dates, endStep) : null;
  const released = steps.has(STEP_RELEASED);
  const releasedAt = released ? stepDate(dates, STEP_RELEASED) : null;
  const custom = freeTimeFromNotes(s.notes);
  const free = custom ?? (sea ? opt.freeSea : opt.freeAir);
  const until = endDate ?? (finished ? null : t); // đã xong nhưng không ghi ngày → không tính được
  const used = until ? daysBetween(start, until) + 1 : null; // ngày đến tính là ngày thứ nhất
  const left = used == null ? null : free - used;
  const deadline = new Date(start.getTime() + (free - 1) * 86400000);
  const phase = lang === "en"
    ? finished
      ? sea ? "Empty container returned" : "Goods collected"
      : !sea ? "Air cargo storage" : released ? "Container outside port (DET)" : "Container at port (DEM)"
    : finished
      ? sea ? "Đã trả container rỗng" : "Đã nhận hàng"
      : !sea ? "Lưu kho hàng không" : released ? "Giữ container ngoài cảng (DET)" : "Container tại cảng (DEM)";
  const level = left == null ? "ok" : left < 0 ? "bad" : left <= opt.warnDays && !finished ? "warn" : "ok";
  const releaseDays = releasedAt ? daysBetween(start, releasedAt) : null;
  return { s, start, free, custom: custom != null, used, left, deadline, phase, level, finished, releasedAt, releaseDays, estimated: !s.actualArrival };
}

/** Các lô đang tính free time (chưa kết thúc), sắp xếp theo số ngày còn lại. */
export function freeTimeStatus<T extends FreeTimeInput>(list: T[], opt: FreeOpt, today = new Date(), lang: Lang = "vi") {
  return list
    .map((s) => freeTimeOf(s, opt, today, lang))
    .filter((x): x is NonNullable<typeof x> => x != null && !x.finished)
    .sort((a, b) => (a.left ?? 0) - (b.left ?? 0));
}
