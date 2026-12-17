export interface Piece { qty: number; l: number; w: number; h: number; kg: number } // kg: trọng lượng 1 kiện
export interface AirRates {
  divisor: number; // cm3 / kg, IATA thường dùng 6000
  min: number; // cước tối thiểu (M)
  brackets: { from: number; rate: number }[]; // bậc trọng lượng: N (0), +45, +100, +300, +500, +1000
  fsc: number; // phụ phí nhiên liệu USD/kg tính cước
  ssc: number; // phụ phí an ninh USD/kg tính cước
  fixed: number; // phí AWB, phí kho ga… (USD/lô)
}

export const BRACKET_LABEL = (from: number) => (from === 0 ? "N (< 45 kg)" : `+${from} kg`);

/** Làm tròn lên 0,5 kg gần nhất (thông lệ IATA). */
export const roundHalf = (x: number) => Math.ceil(x * 2 - 1e-9) / 2;

export function calcAir(pieces: Piece[], r: AirRates) {
  const valid = pieces.filter((p) => p.qty > 0);
  const count = valid.reduce((s, p) => s + p.qty, 0);
  const gross = valid.reduce((s, p) => s + p.qty * p.kg, 0);
  const cbm = valid.reduce((s, p) => s + (p.qty * p.l * p.w * p.h) / 1e6, 0);
  const volume = r.divisor > 0 ? valid.reduce((s, p) => s + (p.qty * p.l * p.w * p.h) / r.divisor, 0) : 0;
  const chargeable = roundHalf(Math.max(gross, volume));
  const brackets = [...r.brackets].filter((b) => b.rate > 0).sort((a, b) => a.from - b.from);

  // Cước theo từng bậc: khai tối thiểu bằng ngưỡng bậc (break point), không thấp hơn cước tối thiểu.
  const options = brackets.map((b, i) => {
    const next = brackets[i + 1];
    const weight = Math.max(chargeable, b.from);
    const cost = Math.max(r.min, weight * b.rate);
    const natural = chargeable >= b.from && (!next || chargeable < next.from);
    return { ...b, weight, cost, natural, breakPoint: i > 0 ? (b.from * b.rate) / brackets[i - 1].rate : 0 };
  }).filter((o) => o.from <= Math.max(chargeable, 0) || o.weight > chargeable);
  const natural = options.find((o) => o.natural);
  const best = options.reduce<typeof options[number] | undefined>((a, o) => (!a || o.cost < a.cost - 1e-9 ? o : a), undefined);
  const freight = best ? best.cost : 0;
  const surcharges = chargeable * (r.fsc + r.ssc);
  const total = freight + surcharges + (chargeable > 0 ? r.fixed : 0);
  return {
    count, gross, cbm, volume, chargeable, options, natural, best, freight,
    fsc: chargeable * r.fsc, ssc: chargeable * r.ssc, fixed: chargeable > 0 ? r.fixed : 0, total,
    bulky: volume > gross, ratio: gross > 0 ? chargeable / gross : 0, perKg: gross > 0 ? total / gross : 0,
    savedByBreakPoint: natural && best && best !== natural ? natural.cost - best.cost : 0,
  };
}
