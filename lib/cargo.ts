/**
 * Dòng hàng (kiện hàng), container và công cụ xếp hàng vào container.
 * Dữ liệu lưu dạng JSON trong lô hàng; mọi hàm đọc đều chịu được dữ liệu thiếu hoặc sai kiểu.
 */

export interface PackageLine {
  desc: string;      // mô tả hàng
  hs: string;        // mã HS của dòng (nếu khác mã HS chung)
  pkgs: number;      // số kiện
  pkgType: string;   // CTN, PLT, BAG, CS, DRUM…
  qty: number;       // số lượng hàng (đơn vị tính)
  unit: string;      // PCS, SET, KG, M…
  price: number;     // đơn giá (theo tiền tệ của hóa đơn)
  nw: number;        // trọng lượng tịnh cả dòng (kg)
  gw: number;        // trọng lượng cả bì cả dòng (kg)
  l: number; w: number; h: number; // kích thước một kiện (cm)
}

export interface ContainerLine {
  no: string;    // số container, VD: MSCU1234565
  type: string;  // 20GP, 40GP, 40HC, 45HC, 20RF, 40RF
  seal: string;  // số seal
  vgm: number;   // khối lượng toàn bộ đã xác minh (kg)
  pkgs: number;  // số kiện trong container
}

export const PKG_TYPES = ["CTN", "PLT", "CS", "BAG", "DRUM", "BDL", "PKG", "ROLL"];
export const UNITS = ["PCS", "SET", "KG", "MT", "M", "M2", "M3", "PR", "DOZ", "L"];

const n = (v: unknown) => {
  const x = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(",", "."));
  return Number.isFinite(x) && x >= 0 ? x : 0;
};
const s = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

export function readPackages(v: unknown): PackageLine[] {
  return arr(v).slice(0, 200).map((r) => ({
    desc: s(r.desc, 300), hs: s(r.hs, 20), pkgs: n(r.pkgs), pkgType: s(r.pkgType, 10) || "CTN",
    qty: n(r.qty), unit: s(r.unit, 10) || "PCS", price: n(r.price), nw: n(r.nw), gw: n(r.gw),
    l: n(r.l), w: n(r.w), h: n(r.h),
  })).filter((r) => r.desc || r.pkgs || r.qty);
}

export function readContainers(v: unknown): ContainerLine[] {
  return arr(v).slice(0, 100).map((r) => ({
    no: s(r.no, 15).toUpperCase().replace(/\s+/g, ""), type: s(r.type, 6).toUpperCase() || "40HC", seal: s(r.seal, 30).toUpperCase(), vgm: n(r.vgm), pkgs: n(r.pkgs),
  })).filter((r) => r.no || r.seal || r.vgm);
}

/** Thể tích một dòng (m³) = số kiện × D × R × C. */
export const lineCbm = (p: PackageLine) => (p.pkgs * p.l * p.w * p.h) / 1_000_000;

export function packageTotals(list: PackageLine[]) {
  const t = { pkgs: 0, qty: 0, amount: 0, nw: 0, gw: 0, cbm: 0, units: new Set<string>() };
  for (const p of list) {
    t.pkgs += p.pkgs; t.qty += p.qty; t.amount += p.qty * p.price; t.nw += p.nw; t.gw += p.gw; t.cbm += lineCbm(p);
    if (p.qty) t.units.add(p.unit);
  }
  return { ...t, units: [...t.units], sameUnit: t.units.size <= 1 };
}

/** Kiểm tra số container theo ISO 6346 (chữ số kiểm tra cuối). */
export function validContainerNo(no: string) {
  if (!/^[A-Z]{4}\d{7}$/.test(no)) return false;
  const val = (c: string) => {
    if (/\d/.test(c)) return Number(c);
    let v = c.charCodeAt(0) - 55; // A=10
    v += Math.floor((v - 1) / 10); // bỏ qua bội số của 11
    return v;
  };
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += val(no[i]) * 2 ** i;
  return (sum % 11) % 10 === Number(no[10]);
}

/** Kích thước lòng container (cm), tải trọng hàng tối đa (kg) — số liệu tham khảo, khác nhau theo hãng. */
export const CONTAINER_SPECS: Record<string, { l: number; w: number; h: number; payload: number; cbm: number; label: string }> = {
  "20GP": { l: 590, w: 235, h: 239, payload: 28200, cbm: 33.2, label: "20' GP" },
  "40GP": { l: 1203, w: 235, h: 239, payload: 26700, cbm: 67.7, label: "40' GP" },
  "40HC": { l: 1203, w: 235, h: 269, payload: 26500, cbm: 76.3, label: "40' HC" },
  "45HC": { l: 1355, w: 235, h: 269, payload: 27700, cbm: 86.0, label: "45' HC" },
};
export const CONTAINER_TYPES = ["20GP", "40GP", "40HC", "45HC", "20RF", "40RF", "20OT", "40OT", "20FR", "40FR"];

export interface LoadInput { l: number; w: number; h: number; kg: number; qty: number; upright?: boolean; maxStack?: number; usable?: number }

/**
 * Ước tính số thùng xếp vừa một container theo cách xếp lưới đơn giản (cùng một hướng cho cả khối),
 * thử mọi hướng xoay cho phép, trừ hao khoảng hở 2% mỗi chiều (usable = 0.98).
 * Kết quả là ước tính: thực tế phụ thuộc cách xếp xen kẽ, pallet, chèn lót và giới hạn tải trọng trục xe.
 */
export function loadPlan(i: LoadInput) {
  const usable = i.usable ?? 0.98;
  const dims = [i.l, i.w, i.h];
  // Hướng xoay: [chiều theo dài cont, theo rộng, theo cao]. Hàng "đứng" (upright) chỉ được xoay trên mặt sàn.
  const perms: [number, number, number][] = i.upright
    ? [[dims[0], dims[1], dims[2]], [dims[1], dims[0], dims[2]]]
    : [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map(([a, b, c]) => [dims[a], dims[b], dims[c]] as [number, number, number]);
  const boxCbm = (i.l * i.w * i.h) / 1_000_000;
  return Object.entries(CONTAINER_SPECS).map(([type, c]) => {
    let best = { fit: 0, nl: 0, nw: 0, nh: 0 };
    if (i.l > 0 && i.w > 0 && i.h > 0) {
      for (const [a, b, h] of perms) {
        const nl = Math.floor((c.l * usable) / a), nw = Math.floor((c.w * usable) / b);
        let nh = Math.floor((c.h * usable) / h);
        if (i.maxStack && i.maxStack > 0) nh = Math.min(nh, i.maxStack);
        const fit = nl * nw * nh;
        if (fit > best.fit) best = { fit, nl, nw, nh };
      }
    }
    const byWeight = i.kg > 0 ? Math.floor(c.payload / i.kg) : Infinity;
    const perCont = Math.min(best.fit, byWeight);
    const limitedBy: "volume" | "weight" = byWeight < best.fit ? "weight" : "volume";
    const needed = i.qty > 0 && perCont > 0 ? Math.ceil(i.qty / perCont) : 0;
    const used = Math.min(perCont, i.qty > 0 ? i.qty : perCont);
    return {
      type, label: c.label, perCont, layout: best, limitedBy, needed,
      volPct: perCont ? (used * boxCbm / c.cbm) * 100 : 0,
      kgPct: perCont && i.kg ? (used * i.kg / c.payload) * 100 : 0,
      lastQty: needed ? i.qty - (needed - 1) * perCont : 0,
    };
  });
}
