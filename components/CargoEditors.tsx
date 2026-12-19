"use client";
import LinesEditor, { type Col } from "./LinesEditor";
import { mkL, num, type Lang } from "@/lib/i18n";
import { PKG_TYPES, UNITS, CONTAINER_TYPES, validContainerNo } from "@/lib/cargo";

const f = (v: string) => { const x = parseFloat((v || "").replace(",", ".")); return Number.isFinite(x) ? x : 0; };
const opts = (a: string[]) => a.map((v) => ({ value: v, label: v }));

export function PackagesEditor({ initial, lang, currency }: { initial: Record<string, unknown>[]; lang: Lang; currency: string }) {
  const L = mkL(lang);
  const cols: Col[] = [
    { key: "desc", label: L("Mô tả hàng", "Description"), width: 200, placeholder: L("VD: Áo sơ mi nam 100% cotton", "e.g. Men's cotton shirts") },
    { key: "hs", label: L("Mã HS", "HS"), width: 90 },
    { key: "pkgs", label: L("Số kiện", "Pkgs"), type: "number", width: 70 },
    { key: "pkgType", label: L("Loại kiện", "Pkg type"), type: "select", options: opts(PKG_TYPES) },
    { key: "qty", label: L("Số lượng", "Qty"), type: "number", width: 80 },
    { key: "unit", label: L("ĐVT", "Unit"), type: "select", options: opts(UNITS) },
    { key: "price", label: L(`Đơn giá (${currency})`, `Unit price (${currency})`), type: "number", width: 90 },
    { key: "nw", label: "N.W (kg)", type: "number", width: 80 },
    { key: "gw", label: "G.W (kg)", type: "number", width: 80 },
    { key: "l", label: L("Dài (cm)", "L (cm)"), type: "number", width: 64 },
    { key: "w", label: L("Rộng", "W"), type: "number", width: 64 },
    { key: "h", label: L("Cao", "H"), type: "number", width: 64 },
  ];
  return (
    <LinesEditor
      name="packages" cols={cols} initial={initial} addLabel={L("Thêm dòng hàng", "Add line")} removeLabel={L("Xóa dòng", "Remove line")}
      emptyRow={{ pkgType: "CTN", unit: "PCS" }}
      footer={(rows) => {
        const t = rows.reduce((a, r) => ({
          pkgs: a.pkgs + f(r.pkgs), qty: a.qty + f(r.qty), amt: a.amt + f(r.qty) * f(r.price), nw: a.nw + f(r.nw), gw: a.gw + f(r.gw),
          cbm: a.cbm + (f(r.pkgs) * f(r.l) * f(r.w) * f(r.h)) / 1e6,
        }), { pkgs: 0, qty: 0, amt: 0, nw: 0, gw: 0, cbm: 0 });
        return (
          <tr className="total">
            <td colSpan={2}>{L("Tổng", "Total")} · {num(t.cbm, lang, 3)} CBM</td>
            <td className="num">{num(t.pkgs, lang)}</td><td />
            <td className="num">{num(t.qty, lang)}</td><td />
            <td className="num">{num(t.amt, lang, 2)}</td>
            <td className="num">{num(t.nw, lang, 2)}</td>
            <td className="num">{num(t.gw, lang, 2)}</td>
            <td colSpan={4} />
          </tr>
        );
      }}
    />
  );
}

export function ContainersEditor({ initial, lang }: { initial: Record<string, unknown>[]; lang: Lang }) {
  const L = mkL(lang);
  const cols: Col[] = [
    { key: "no", label: L("Số container", "Container no."), width: 130, placeholder: "MSCU1234565", upper: true },
    { key: "type", label: L("Loại", "Type"), type: "select", options: opts(CONTAINER_TYPES) },
    { key: "seal", label: L("Số seal", "Seal no."), width: 110, upper: true },
    { key: "pkgs", label: L("Số kiện", "Pkgs"), type: "number", width: 70 },
    { key: "vgm", label: "VGM (kg)", type: "number", width: 90 },
  ];
  return (
    <LinesEditor
      name="containers" cols={cols} initial={initial} addLabel={L("Thêm container", "Add container")} removeLabel={L("Xóa container", "Remove container")}
      emptyRow={{ type: "40HC" }} max={100}
      footer={(rows) => {
        const bad = rows.filter((r) => r.no && !validContainerNo(r.no.replace(/\s+/g, ""))).map((r) => r.no);
        return (
          <tr>
            <td colSpan={6} className="small">
              {bad.length > 0
                ? <span className="badge warn">{L(`Số container có thể sai (chữ số kiểm tra ISO 6346): ${bad.join(", ")}`, `Container number may be wrong (ISO 6346 check digit): ${bad.join(", ")}`)}</span>
                : <span className="muted">{L("Số container được kiểm tra chữ số cuối theo ISO 6346.", "Container numbers are checked against the ISO 6346 check digit.")}</span>}
            </td>
          </tr>
        );
      }}
    />
  );
}

export function BudgetEditor({ initial, lang }: { initial: Record<string, unknown>[]; lang: Lang }) {
  const L = mkL(lang);
  const cols: Col[] = [
    { key: "type", label: L("Loại", "Type"), type: "select", options: [{ value: "COST", label: L("Chi phí", "Cost") }, { value: "REV", label: L("Doanh thu", "Revenue") }] },
    { key: "label", label: L("Khoản mục", "Item"), width: 200, placeholder: L("VD: Cước O/F, phí THC, bán hàng", "e.g. Ocean freight, THC, sales") },
    { key: "amount", label: L("Số tiền", "Amount"), type: "number", width: 110 },
    { key: "currency", label: L("Tiền", "Cur."), type: "select", options: opts(["USD", "VND", "EUR", "CNY", "JPY", "KRW", "SGD", "THB"]) },
  ];
  return <LinesEditor name="budget" cols={cols} initial={initial} addLabel={L("Thêm khoản", "Add item")} removeLabel={L("Xóa khoản", "Remove item")} emptyRow={{ type: "COST", currency: "USD" }} max={100} />;
}
