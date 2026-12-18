"use client";

import { useState } from "react";
import { calcAir, BRACKET_LABEL } from "@/lib/air";
import { usd } from "@/lib/format";
import PieceTable, { toPieces, type PieceRow } from "./PieceTable";
import { useLang } from "@/components/I18n";
import { locale } from "@/lib/i18n";

const n = (s: string) => { const x = parseFloat(String(s).replace(",", ".")); return Number.isFinite(x) ? x : 0; };

export default function AirCalculator() {
  const { L, lang } = useLang();
  const kg = (x: number) => x.toLocaleString(locale(lang), { maximumFractionDigits: 2 });
  const BL = (from: number) => (lang === "en" ? BRACKET_LABEL(from).replace("Tối thiểu", "Minimum").replace("Dưới", "Under").replace("Từ", "From") : BRACKET_LABEL(from));
  const [rows, setRows] = useState<PieceRow[]>([{ qty: "10", l: "60", w: "50", h: "40", kg: "18" }]);
  const [v, setV] = useState({ divisor: "6000", min: "50", fsc: "0.80", ssc: "0.15", fixed: "40" });
  const [br, setBr] = useState([
    { from: 0, rate: "4.10" }, { from: 45, rate: "3.60" }, { from: 100, rate: "3.20" },
    { from: 300, rate: "2.90" }, { from: 500, rate: "2.70" }, { from: 1000, rate: "2.50" },
  ]);
  const pieces = toPieces(rows);
  const r = calcAir(pieces, {
    divisor: n(v.divisor), min: n(v.min), fsc: n(v.fsc), ssc: n(v.ssc), fixed: n(v.fixed),
    brackets: br.map((b) => ({ from: b.from, rate: n(b.rate) })),
  });
  const setField = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const num = (value: string, onChange: (e: React.ChangeEvent<HTMLInputElement>) => void, label: string) => (
    <input type="number" step="any" min="0" value={value} onChange={onChange} aria-label={label} style={{ width: "100%", minWidth: 52, padding: "6px" }} />
  );

  return (
    <div className="grid g2">
      <div className="card">
        <h2>{L("Kiện hàng", "Pieces")}</h2>
        <PieceTable rows={rows} onChange={setRows} label={L("Hàng không", "Air")} />

        <h2 style={{ marginTop: 16 }}>{L("Biểu cước (USD/kg)", "Rate table (USD/kg)")}</h2>
        <div className="fields">
          <label>{L("Hệ số quy đổi thể tích", "Volumetric divisor")}
            <select value={v.divisor} onChange={setField("divisor")}>
              <option value="6000">{L("6000 cm³/kg (IATA, phổ biến)", "6000 cm³/kg (IATA, common)")}</option>
              <option value="5000">{L("5000 cm³/kg (chuyển phát nhanh)", "5000 cm³/kg (express couriers)")}</option>
            </select>
          </label>
          <label>{L("Cước tối thiểu M (USD/lô)", "Minimum charge M (USD/shipment)")}<input type="number" step="any" min="0" value={v.min} onChange={setField("min")} /></label>
        </div>
        <table className="t" style={{ marginTop: 8 }}>
          <thead><tr><th>{L("Bậc", "Bracket")}</th><th className="num">{L("Đơn giá", "Rate")}</th></tr></thead>
          <tbody>
            {br.map((b, i) => (
              <tr key={b.from}><td>{BL(b.from)}</td><td>{num(b.rate, (e) => setBr(br.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x))), `${L("Đơn giá", "Rate")} ${BL(b.from)}`)}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="fields" style={{ marginTop: 8 }}>
          <label>{L("Phụ phí nhiên liệu FSC (USD/kg)", "Fuel surcharge FSC (USD/kg)")}<input type="number" step="any" min="0" value={v.fsc} onChange={setField("fsc")} /></label>
          <label>{L("Phụ phí an ninh SSC (USD/kg)", "Security surcharge SSC (USD/kg)")}<input type="number" step="any" min="0" value={v.ssc} onChange={setField("ssc")} /></label>
          <label>{L("Phí cố định (USD/lô)", "Fixed fees (USD/shipment)")}<input type="number" step="any" min="0" value={v.fixed} onChange={setField("fixed")} /><span className="hint">{L("Phí AWB, phí soi chiếu, phí kho ga…", "AWB fee, screening, terminal handling…")}</span></label>
        </div>
        <p className="muted small">{L("Đơn giá mặc định là số liệu giả định để minh họa. Hãy thay bằng báo giá thực tế của hãng bay hoặc forwarder.", "Default rates are illustrative assumptions. Replace them with a real airline or forwarder quote.")}</p>
      </div>

      <div className="card">
        <h2>{L("Kết quả", "Result")}</h2>
        <div className="grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
          <div className="kpi"><div className="l">{L("Trọng lượng thực (GW)", "Gross weight (GW)")}</div><div className="v" style={{ fontSize: 20 }}>{kg(r.gross)} kg</div></div>
          <div className="kpi"><div className="l">{L("Trọng lượng thể tích (VW)", "Volume weight (VW)")}</div><div className="v" style={{ fontSize: 20 }}>{kg(r.volume)} kg</div></div>
          <div className="kpi"><div className="l">{L("Tính cước (CW)", "Chargeable (CW)")}</div><div className="v" style={{ fontSize: 20 }}>{kg(r.chargeable)} kg</div></div>
        </div>
        <p className="small muted">
          {r.count} {L("kiện", "pcs")} · {kg(r.cbm)} m³ · {r.chargeable > 0 && (r.bulky
            ? <span className="badge warn">{L("Hàng cồng kềnh: tính cước theo thể tích", "Bulky cargo: charged by volume")}</span>
            : <span className="badge ok">{L("Hàng nặng: tính cước theo trọng lượng thực", "Dense cargo: charged by actual weight")}</span>)}
        </p>

        <table className="t">
          <thead><tr><th>{L("Bậc", "Bracket")}</th><th className="num">{L("Kg tính", "Kg charged")}</th><th className="num">{L("Đơn giá", "Rate")}</th><th className="num">{L("Cước", "Freight")}</th></tr></thead>
          <tbody>
            {r.options.map((o) => (
              <tr key={o.from} className={o === r.best ? "total" : undefined}>
                <td>{BL(o.from)}{o === r.best && " ✓"}{o.natural && o !== r.best && <span className="muted small"> {L("(bậc tự nhiên)", "(natural bracket)")}</span>}</td>
                <td className="num">{kg(o.weight)}</td><td className="num">{o.rate.toFixed(2)}</td><td className="num">{usd(o.cost, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {r.savedByBreakPoint > 0 && r.best && (
          <p className="note" style={{ marginTop: 8 }}>
            {L(`Điểm gãy (break point): khai ${kg(r.best.weight)} kg ở bậc ${BL(r.best.from)} rẻ hơn bậc tự nhiên ${usd(r.savedByBreakPoint, lang)}.`, `Break point: declaring ${kg(r.best.weight)} kg in bracket ${BL(r.best.from)} is ${usd(r.savedByBreakPoint, lang)} cheaper than the natural bracket.`)}
          </p>
        )}

        <table className="t" style={{ marginTop: 12 }}>
          <tbody>
            <tr><td>{L("Cước hàng không", "Air freight")}</td><td className="num">{usd(r.freight, lang)}</td></tr>
            <tr><td>{L("Phụ phí nhiên liệu (FSC × CW)", "Fuel surcharge (FSC × CW)")}</td><td className="num">{usd(r.fsc, lang)}</td></tr>
            <tr><td>{L("Phụ phí an ninh (SSC × CW)", "Security surcharge (SSC × CW)")}</td><td className="num">{usd(r.ssc, lang)}</td></tr>
            <tr><td>{L("Phí cố định", "Fixed fees")}</td><td className="num">{usd(r.fixed, lang)}</td></tr>
            <tr className="total"><td>{L("Tổng chi phí ước tính", "Estimated total")}</td><td className="num">{usd(r.total, lang)}</td></tr>
            <tr><td>{L("Chi phí trên 1 kg thực", "Cost per actual kg")}</td><td className="num">{r.gross > 0 ? usd(r.perKg, lang) : "—"}</td></tr>
          </tbody>
        </table>
        <p className="muted small">
          {L(`Công thức: VW = Dài × Rộng × Cao (cm) × số kiện ÷ ${v.divisor}; CW = max(GW, VW), làm tròn lên 0,5 kg. Cước = max(cước tối thiểu, CW × đơn giá bậc); chọn bậc rẻ nhất (kể cả khai lên bậc cao hơn). Phụ phí thường tính trên CW.`,
             `Formula: VW = L × W × H (cm) × pieces ÷ ${v.divisor}; CW = max(GW, VW), rounded up to 0.5 kg. Freight = max(minimum, CW × bracket rate); the cheapest bracket is chosen (including declaring a higher one). Surcharges are usually on CW.`)}
        </p>
      </div>
    </div>
  );
}
