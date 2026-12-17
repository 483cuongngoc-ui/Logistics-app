/** Ngày hoàn thành từng bước, lưu dạng { "13": "2026-12-20" }. */
export type StepDates = Record<string, string>;

export function readStepDates(v: unknown): StepDates {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: StepDates = {};
  for (const [k, d] of Object.entries(v as Record<string, unknown>)) {
    if (/^\d+$/.test(k) && typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) out[k] = d;
  }
  return out;
}

export const stepDate = (dates: StepDates, step: number): Date | null =>
  dates[String(step)] ? new Date(dates[String(step)] + "T00:00:00Z") : null;

export const todayISO = () => new Date().toISOString().slice(0, 10);

// Thứ tự bước (bắt đầu từ 1) trong getSteps("IMPORT", …)
export const STEP_RELEASED = 13; // thông quan, lấy container ra khỏi cảng / nhận hàng tại kho hàng không
export const STEP_EMPTY_RETURNED = 15; // trả container rỗng (chỉ đường biển)
