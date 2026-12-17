"use client";

import { useState } from "react";
import { calcAir, BRACKET_LABEL, type Piece } from "@/lib/air";
import { usd } from "@/lib/format";

const n = (s: string) => { const x = parseFloat(String(s).replace(",", ".")); return Number.isFinite(x) ? x : 0; };
const kg = (x: number) => x.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
type Row = Record<keyof Piece, string>;

export default function AirCalculator() {
  const [rows, setRows] = useState<Row[]>([{ qty: "10", l: "60", w: "50", h: "40", kg: "18" }]);
  const [v, setV] = useState({ divisor: "6000", min: "50", fsc: "0.80", ssc: "0.15", fixed: "40" });
  const [br, setBr] = useState([
    { from: 0, rate: "4.10" }, { from: 45, rate: "3.60" }, { from: 100, rate: "3.20" },
    { from: 300, rate: "2.90" }, { from: 500, rate: "2.70" }, { from: 1000, rate: "2.50" },
  ]);
  const pieces: Piece[] = rows.map((r) => ({ qty: n(r.qty), l: n(r.l), w: n(r.w), h: n(r.h), kg: n(r.kg) }));
  const r = calcAir(pieces, {
    divisor: n(v.divisor), min: n(v.min), fsc: n(v.fsc), ssc: n(v.ssc), fixed: n(v.fixed),
    brackets: br.map((b) => ({ from: b.from, rate: n(b.rate) })),
  });
  const setRow = (i: number, k: keyof Piece) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setRows(rows.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)));
  const setField = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const num = (value: string, onChange: (e: React.ChangeEvent<HTMLInputElement>) => void, label: string) => (
    <input type="number" step="any" min="0" value={value} onChange={onChange} aria-label={label} style={{ width: "100%", minWidth: 52, padding: "6px" }} />
  );

  return (
    <div className="grid g2">
      <div className="card">
        <h2>Kiện hàng</h2>
        <div style={{ overflowX: "auto" }}>
        <table className="t">
          <thead><tr><th className="num">Số kiện</th><th className="num">Dài (cm)</th><th className="num">Rộng</th><th className="num">Cao</th><th className="num">Kg/kiện</th><th></th></tr></thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {(["qty", "l", "w", "h", "kg"] as const).map((k) => <td key={k}>{num(row[k], setRow(i, k), `${k} dòng ${i + 1}`)}</td>)}
                <td>{rows.length > 1 && <button type="button" className="btn ghost sm" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`Xóa dòng ${i + 1}`}>✕</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <p><button type="button" className="btn ghost sm" onClick={() => setRows([...rows, { qty: "1", l: "", w: "", h: "", kg: "" }])}>+ Thêm loại kiện</button></p>

        <h2 style={{ marginTop: 16 }}>Biểu cước (USD/kg)</h2>
        <div className="fields">
          <label>Hệ số quy đổi thể tích
            <select value={v.divisor} onChange={setField("divisor")}>
              <option value="6000">6000 cm³/kg (IATA, phổ biến)</option>
              <option value="5000">5000 cm³/kg (chuyển phát nhanh)</option>
            </select>
          </label>
          <label>Cước tối thiểu M (USD/lô)<input type="number" step="any" min="0" value={v.min} onChange={setField("min")} /></label>
        </div>
        <table className="t" style={{ marginTop: 8 }}>
          <thead><tr><th>Bậc</th><th className="num">Đơn giá</th></tr></thead>
          <tbody>
            {br.map((b, i) => (
              <tr key={b.from}><td>{BRACKET_LABEL(b.from)}</td><td>{num(b.rate, (e) => setBr(br.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x))), `Đơn giá ${BRACKET_LABEL(b.from)}`)}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="fields" style={{ marginTop: 8 }}>
          <label>Phụ phí nhiên liệu FSC (USD/kg)<input type="number" step="any" min="0" value={v.fsc} onChange={setField("fsc")} /></label>
          <label>Phụ phí an ninh SSC (USD/kg)<input type="number" step="any" min="0" value={v.ssc} onChange={setField("ssc")} /></label>
          <label>Phí cố định (USD/lô)<input type="number" step="any" min="0" value={v.fixed} onChange={setField("fixed")} /><span className="hint">Phí AWB, phí soi chiếu, phí kho ga…</span></label>
        </div>
        <p className="muted small">Đơn giá mặc định là số liệu giả định để minh họa. Hãy thay bằng báo giá thực tế của hãng bay hoặc forwarder.</p>
      </div>

      <div className="card">
        <h2>Kết quả</h2>
        <div className="grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
          <div className="kpi"><div className="l">Trọng lượng thực (GW)</div><div className="v" style={{ fontSize: 20 }}>{kg(r.gross)} kg</div></div>
          <div className="kpi"><div className="l">Trọng lượng thể tích (VW)</div><div className="v" style={{ fontSize: 20 }}>{kg(r.volume)} kg</div></div>
          <div className="kpi"><div className="l">Tính cước (CW)</div><div className="v" style={{ fontSize: 20 }}>{kg(r.chargeable)} kg</div></div>
        </div>
        <p className="small muted">
          {r.count} kiện · {kg(r.cbm)} m³ · {r.chargeable > 0 && (r.bulky
            ? <span className="badge warn">Hàng cồng kềnh: tính cước theo thể tích</span>
            : <span className="badge ok">Hàng nặng: tính cước theo trọng lượng thực</span>)}
        </p>

        <table className="t">
          <thead><tr><th>Bậc</th><th className="num">Kg tính</th><th className="num">Đơn giá</th><th className="num">Cước</th></tr></thead>
          <tbody>
            {r.options.map((o) => (
              <tr key={o.from} className={o === r.best ? "total" : undefined}>
                <td>{BRACKET_LABEL(o.from)}{o === r.best && " ✓"}{o.natural && o !== r.best && <span className="muted small"> (bậc tự nhiên)</span>}</td>
                <td className="num">{kg(o.weight)}</td><td className="num">{o.rate.toFixed(2)}</td><td className="num">{usd(o.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {r.savedByBreakPoint > 0 && r.best && (
          <p className="note" style={{ marginTop: 8 }}>
            Điểm gãy (break point): khai {kg(r.best.weight)} kg ở bậc {BRACKET_LABEL(r.best.from)} rẻ hơn bậc tự nhiên {usd(r.savedByBreakPoint)}.
          </p>
        )}

        <table className="t" style={{ marginTop: 12 }}>
          <tbody>
            <tr><td>Cước hàng không</td><td className="num">{usd(r.freight)}</td></tr>
            <tr><td>Phụ phí nhiên liệu (FSC × CW)</td><td className="num">{usd(r.fsc)}</td></tr>
            <tr><td>Phụ phí an ninh (SSC × CW)</td><td className="num">{usd(r.ssc)}</td></tr>
            <tr><td>Phí cố định</td><td className="num">{usd(r.fixed)}</td></tr>
            <tr className="total"><td>Tổng chi phí ước tính</td><td className="num">{usd(r.total)}</td></tr>
            <tr><td>Chi phí trên 1 kg thực</td><td className="num">{r.gross > 0 ? usd(r.perKg) : "—"}</td></tr>
          </tbody>
        </table>
        <p className="muted small">
          Công thức: VW = Dài × Rộng × Cao (cm) × số kiện ÷ {v.divisor}; CW = max(GW, VW), làm tròn lên 0,5 kg.
          Cước = max(cước tối thiểu, CW × đơn giá bậc); chọn bậc rẻ nhất (kể cả khai lên bậc cao hơn). Phụ phí thường tính trên CW.
        </p>
      </div>
    </div>
  );
}
