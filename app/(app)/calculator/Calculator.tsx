"use client";

import { useState } from "react";
import { INCOTERMS } from "@/lib/process";
import { calcImport, INCOTERM_NOTE } from "@/lib/calc";
import { usd, vnd } from "@/lib/format";

export default function Calculator() {
  const [v, setV] = useState({ incoterm: "FOB", invoiceValue: "20000", freight: "1200", insurance: "30", otherCosts: "450", dutyRate: "10", vatRate: "10", exchangeRate: "" });
  const n = (s: string) => { const x = parseFloat(s.replace(",", ".")); return Number.isFinite(x) ? x : 0; };
  const input = { incoterm: v.incoterm, invoiceValue: n(v.invoiceValue), freight: n(v.freight), insurance: n(v.insurance), otherCosts: n(v.otherCosts), dutyRate: n(v.dutyRate), vatRate: n(v.vatRate) };
  const r = calcImport(input);
  const fx = n(v.exchangeRate);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const field = (k: keyof typeof v, label: string, hint?: string) => (
    <label>{label}<input type="number" step="any" min="0" value={v[k]} onChange={set(k)} />{hint && <span className="hint">{hint}</span>}</label>
  );
  const rows: [string, number, boolean?][] = [
    ["Trị giá tính thuế", r.customsValue, true],
    ["Thuế nhập khẩu", r.duty],
    ["Thuế GTGT", r.vat],
    ["Tổng thuế phải nộp", r.totalTax, true],
    ["Giá vốn nhập kho ước tính", r.landedCost, true],
  ];
  return (
    <div className="grid g2">
      <div className="card">
        <h2>Thông số đầu vào</h2>
        <div className="fields">
          <label>Incoterms 2020
            <select value={v.incoterm} onChange={set("incoterm")}>
              {INCOTERMS.map((i) => <option key={i.code} value={i.code}>{i.code} – {i.group}</option>)}
            </select>
          </label>
          {field("invoiceValue", "Giá trị hóa đơn (USD)")}
          {field("freight", "Cước vận tải quốc tế (USD)")}
          {field("insurance", "Phí bảo hiểm (USD)")}
          {field("otherCosts", "Chi phí khác (USD)", "Phí địa phương, vận chuyển nội địa…")}
          {field("dutyRate", "Thuế suất nhập khẩu (%)")}
          {field("vatRate", "Thuế suất GTGT (%)")}
          {field("exchangeRate", "Tỷ giá (VND/USD)", "Tùy chọn")}
        </div>
      </div>
      <div className="card">
        <h2>Kết quả</h2>
        <p className="small muted">
          {r.addFreight ? "Cước và bảo hiểm được cộng vào trị giá tính thuế." : r.addInsurance ? "Chỉ cộng phí bảo hiểm (cước đã nằm trong giá)." : "Cước và bảo hiểm đã nằm trong giá hóa đơn."}
        </p>
        <table className="t">
          <thead><tr><th>Khoản mục</th><th className="num">USD</th>{fx > 0 && <th className="num">VND</th>}</tr></thead>
          <tbody>
            {rows.map(([a, x, strong]) => (
              <tr key={a} className={strong ? "total" : undefined}><td>{a}</td><td className="num">{usd(x)}</td>{fx > 0 && <td className="num">{vnd(x * fx)}</td>}</tr>
            ))}
          </tbody>
        </table>
        {INCOTERM_NOTE[v.incoterm] && <p className="note" style={{ marginTop: 12 }}>{INCOTERM_NOTE[v.incoterm]}</p>}
        <p className="muted small">Công thức: Thuế NK = Trị giá × thuế suất; GTGT = (Trị giá + Thuế NK) × thuế suất GTGT. Chưa tính thuế TTĐB, BVMT, tự vệ, chống bán phá giá.</p>
      </div>
    </div>
  );
}
