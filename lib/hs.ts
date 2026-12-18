/** Chuẩn hóa mã HS: giữ số và dấu chấm (vd 8536.69.99). */
export const cleanHs = (v: string) => v.replace(/[^0-9.]/g, "").replace(/\.{2,}/g, ".").replace(/^\.|\.$/g, "").slice(0, 16);
export interface HsOption { code: string; description: string; dutyRate: number | null; vatRate: number | null }
