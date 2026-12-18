"use client";

import { useState } from "react";
import { INCOTERMS } from "@/lib/process";
import { calcImport, INCOTERM_NOTE, INCOTERM_NOTE_EN } from "@/lib/calc";
import { useLang } from "@/components/I18n";
import { usd, vnd } from "@/lib/format";

export default function Calculator() {
  const { L, lang } = useLang();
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
    [L("Trị giá tính thuế", "Customs value"), r.customsValue, true],
    [L("Thuế nhập khẩu", "Import duty"), r.duty],
    [L("Thuế GTGT", "VAT"), r.vat],
    [L("Tổng thuế phải nộp", "Total taxes"), r.totalTax, true],
    [L("Giá vốn nhập kho ước tính", "Estimated landed cost"), r.landedCost, true],
  ];
  return (
    <div className="grid g2">
      <div className="card">
        <h2>{L("Thông số đầu vào", "Inputs")}</h2>
        <div className="fields">
          <label>Incoterms 2020
            <select value={v.incoterm} onChange={set("incoterm")}>
              {INCOTERMS.map((i) => <option key={i.code} value={i.code}>{i.code} – {i.group === "Mọi phương thức" ? L(i.group, "Any mode") : L(i.group, "Sea only")}</option>)}
            </select>
          </label>
          {field("invoiceValue", L("Giá trị hóa đơn (USD)", "Invoice value (USD)"))}
          {field("freight", L("Cước vận tải quốc tế (USD)", "International freight (USD)"))}
          {field("insurance", L("Phí bảo hiểm (USD)", "Insurance (USD)"))}
          {field("otherCosts", L("Chi phí khác (USD)", "Other costs (USD)"), L("Phí địa phương, vận chuyển nội địa…", "Local charges, inland trucking…"))}
          {field("dutyRate", L("Thuế suất nhập khẩu (%)", "Import duty rate (%)"))}
          {field("vatRate", L("Thuế suất GTGT (%)", "VAT rate (%)"))}
          {field("exchangeRate", L("Tỷ giá (VND/USD)", "Exchange rate (VND/USD)"), L("Tùy chọn", "Optional"))}
        </div>
      </div>
      <div className="card">
        <h2>{L("Kết quả", "Result")}</h2>
        <p className="small muted">
          {r.addFreight ? L("Cước và bảo hiểm được cộng vào trị giá tính thuế.", "Freight and insurance are added to the customs value.") : r.addInsurance ? L("Chỉ cộng phí bảo hiểm (cước đã nằm trong giá).", "Only insurance is added (freight is in the price).") : L("Cước và bảo hiểm đã nằm trong giá hóa đơn.", "Freight and insurance are already in the invoice price.")}
        </p>
        <table className="t">
          <thead><tr><th>{L("Khoản mục", "Item")}</th><th className="num">USD</th>{fx > 0 && <th className="num">VND</th>}</tr></thead>
          <tbody>
            {rows.map(([a, x, strong]) => (
              <tr key={a} className={strong ? "total" : undefined}><td>{a}</td><td className="num">{usd(x, lang)}</td>{fx > 0 && <td className="num">{vnd(x * fx, lang)}</td>}</tr>
            ))}
          </tbody>
        </table>
        {INCOTERM_NOTE[v.incoterm] && <p className="note" style={{ marginTop: 12 }}>{lang === "en" ? INCOTERM_NOTE_EN[v.incoterm] ?? INCOTERM_NOTE[v.incoterm] : INCOTERM_NOTE[v.incoterm]}</p>}
        <p className="muted small">{L("Công thức: Thuế NK = Trị giá × thuế suất; GTGT = (Trị giá + Thuế NK) × thuế suất GTGT. Chưa tính thuế TTĐB, BVMT, tự vệ, chống bán phá giá.", "Formula: import duty = customs value × duty rate; VAT = (customs value + import duty) × VAT rate. Excise, environmental, safeguard and anti-dumping duties are not included.")}</p>
      </div>
    </div>
  );
}
