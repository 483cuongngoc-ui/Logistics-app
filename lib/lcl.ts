import type { Piece } from "./air";

export interface LclRates {
  wm: number; // kg tương đương 1 CBM khi so sánh (thường 1000 kg = 1 tấn = 1 CBM)
  minRt: number; // số RT tối thiểu tính cước (thường 1)
  rate: number; // cước biển USD/RT
  localPerRt: number; // phí địa phương tính theo RT (CFS, THC hàng lẻ…)
  perBill: number; // phí tính theo lô/vận đơn (phí chứng từ, D/O…)
  fcl: number; // tổng chi phí một container 20' để so sánh (tùy chọn, 0 = bỏ qua)
}

/** Cước hàng lẻ (LCL) theo nguyên tắc W/M: tính trên số lớn hơn giữa thể tích (CBM) và trọng lượng quy đổi. */
export function calcLcl(pieces: Piece[], r: LclRates) {
  const valid = pieces.filter((p) => p.qty > 0);
  const count = valid.reduce((s, p) => s + p.qty, 0);
  const cbm = valid.reduce((s, p) => s + (p.qty * p.l * p.w * p.h) / 1e6, 0);
  const kg = valid.reduce((s, p) => s + p.qty * p.kg, 0);
  const tons = r.wm > 0 ? kg / r.wm : 0;
  const rt = Math.max(cbm, tons);
  const byWeight = tons > cbm;
  const chargeRt = count > 0 ? Math.max(rt, r.minRt) : 0;
  const freight = chargeRt * r.rate;
  const local = chargeRt * r.localPerRt;
  const fixed = count > 0 ? r.perBill : 0;
  const total = freight + local + fixed;
  const perRt = r.rate + r.localPerRt;
  // Điểm hòa vốn: số RT mà chi phí hàng lẻ bằng chi phí nguyên container 20'
  const breakEvenRt = r.fcl > 0 && perRt > 0 ? Math.max(0, (r.fcl - r.perBill) / perRt) : null;
  return {
    count, cbm, kg, tons, rt, byWeight, chargeRt, minApplied: count > 0 && rt < r.minRt,
    freight, local, fixed, total, perKg: kg > 0 ? total / kg : 0, perCbm: cbm > 0 ? total / cbm : 0,
    breakEvenRt, fclCheaper: breakEvenRt != null && chargeRt > breakEvenRt,
  };
}
