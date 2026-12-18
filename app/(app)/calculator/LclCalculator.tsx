"use client";

import { useState } from "react";
import { calcLcl } from "@/lib/lcl";
import { usd as usd0 } from "@/lib/format";
import PieceTable, { toPieces, type PieceRow } from "./PieceTable";
import { useLang } from "@/components/I18n";
import { locale } from "@/lib/i18n";

const n = (s: string) => { const x = parseFloat(String(s).replace(",", ".")); return Number.isFinite(x) ? x : 0; };

export default function LclCalculator() {
  const { L, lang } = useLang();
  const f3 = (x: number) => x.toLocaleString(locale(lang), { maximumFractionDigits: 3 });
  const usd = (x: number) => usd0(x, lang);
  const [rows, setRows] = useState<PieceRow[]>([{ qty: "20", l: "60", w: "50", h: "40", kg: "30" }]);
  const [v, setV] = useState({ wm: "1000", minRt: "1", rate: "30", localPerRt: "18", perBill: "60", fcl: "900" });
  const r = calcLcl(toPieces(rows), { wm: n(v.wm), minRt: n(v.minRt), rate: n(v.rate), localPerRt: n(v.localPerRt), perBill: n(v.perBill), fcl: n(v.fcl) });
  const field = (k: keyof typeof v, label: string, hint?: string) => (
    <label>{label}<input type="number" step="any" min="0" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />{hint && <span className="hint">{hint}</span>}</label>
  );

  return (
    <div className="grid g2">
      <div className="card">
        <h2>{L("Kiện hàng", "Pieces")}</h2>
        <PieceTable rows={rows} onChange={setRows} label={L("Hàng lẻ", "LCL")} />
        <h2 style={{ marginTop: 16 }}>{L("Biểu cước", "Rates")}</h2>
        <div className="fields">
          {field("rate", L("Cước biển (USD/RT)", "Ocean freight (USD/RT)"))}
          {field("minRt", L("Số RT tối thiểu", "Minimum RT"), L("Thường tính tối thiểu 1 RT", "Usually 1 RT minimum"))}
          {field("wm", L("Quy đổi W/M (kg = 1 CBM)", "W/M ratio (kg = 1 CBM)"), L("Thường 1000 kg (1 tấn) = 1 CBM", "Usually 1000 kg (1 tonne) = 1 CBM"))}
          {field("localPerRt", L("Phí địa phương (USD/RT)", "Local charges (USD/RT)"), L("CFS, THC hàng lẻ…", "CFS, LCL THC…"))}
          {field("perBill", L("Phí theo lô (USD)", "Per-shipment fees (USD)"), L("Phí chứng từ, D/O, vận đơn…", "Documentation, D/O, B/L fees…"))}
          {field("fcl", L("So sánh: tổng chi phí 1 cont 20' (USD)", "Compare: total cost of one 20' (USD)"), L("Để 0 nếu không cần so sánh", "Leave 0 to skip"))}
        </div>
        <p className="muted small">{L("Đơn giá mặc định là số liệu giả định để minh họa. Hãy thay bằng báo giá thực tế của forwarder hoặc người gom hàng (consolidator).", "Default rates are illustrative assumptions. Replace them with a real forwarder or consolidator quote.")}</p>
      </div>

      <div className="card">
        <h2>{L("Kết quả", "Result")}</h2>
        <div className="grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
          <div className="kpi"><div className="l">{L("Thể tích", "Volume")}</div><div className="v" style={{ fontSize: 20 }}>{f3(r.cbm)} CBM</div></div>
          <div className="kpi"><div className="l">{L("Trọng lượng", "Weight")}</div><div className="v" style={{ fontSize: 20 }}>{f3(r.tons)} {L("tấn", "t")}</div></div>
          <div className="kpi"><div className="l">{L("Tính cước (RT)", "Chargeable (RT)")}</div><div className="v" style={{ fontSize: 20 }}>{f3(r.chargeRt)} RT</div></div>
        </div>
        <p className="small muted">
          {r.count} {L("kiện", "pcs")} · {f3(r.kg)} kg ·{" "}
          {r.count > 0 && (r.minApplied
            ? <span className="badge warn">{L(`Áp dụng mức tối thiểu ${v.minRt} RT`, `Minimum ${v.minRt} RT applies`)}</span>
            : r.byWeight ? <span className="badge warn">{L("Hàng nặng: tính theo trọng lượng", "Heavy cargo: charged by weight")}</span> : <span className="badge ok">{L("Hàng nhẹ: tính theo thể tích", "Light cargo: charged by volume")}</span>)}
        </p>
        <table className="t">
          <tbody>
            <tr><td>{L("Cước biển", "Ocean freight")} ({f3(r.chargeRt)} RT × {v.rate})</td><td className="num">{usd(r.freight)}</td></tr>
            <tr><td>{L("Phí địa phương", "Local charges")} ({f3(r.chargeRt)} RT × {v.localPerRt})</td><td className="num">{usd(r.local)}</td></tr>
            <tr><td>{L("Phí theo lô", "Per-shipment fees")}</td><td className="num">{usd(r.fixed)}</td></tr>
            <tr className="total"><td>{L("Tổng chi phí ước tính", "Estimated total")}</td><td className="num">{usd(r.total)}</td></tr>
            <tr><td>{L("Chi phí trên 1 CBM", "Cost per CBM")}</td><td className="num">{r.cbm > 0 ? usd(r.perCbm) : "—"}</td></tr>
            <tr><td>{L("Chi phí trên 1 kg", "Cost per kg")}</td><td className="num">{r.kg > 0 ? usd(r.perKg) : "—"}</td></tr>
          </tbody>
        </table>
        {r.breakEvenRt != null && (
          <p className="note" style={{ marginTop: 12 }}>
            {r.fclCheaper
              ? L(`Lô này đã vượt điểm hòa vốn khoảng ${f3(r.breakEvenRt)} RT: thuê nguyên container 20' (${usd(n(v.fcl))}) có thể rẻ hơn hàng lẻ.`, `This shipment is past the break-even of about ${f3(r.breakEvenRt)} RT: a full 20' container (${usd(n(v.fcl))}) may be cheaper than LCL.`)
              : L(`Hàng lẻ đang rẻ hơn. Khi lô hàng vượt khoảng ${f3(r.breakEvenRt)} RT, nên hỏi giá nguyên container 20'.`, `LCL is cheaper. Above about ${f3(r.breakEvenRt)} RT, ask for a full 20' container quote.`)}
            {" "}{L("Container 20' có thể tích trong khoảng 33 CBM, thực tế thường xếp được khoảng 25–28 CBM.", "A 20' container holds about 33 CBM inside; in practice about 25–28 CBM is loaded.")}
          </p>
        )}
        <p className="muted small">
          {L("Công thức: CBM = Dài × Rộng × Cao (cm) × số kiện ÷ 1.000.000; RT (revenue ton) = max(CBM, tấn quy đổi), không thấp hơn mức tối thiểu. Cước và phí địa phương = RT × đơn giá. Cách làm tròn RT tùy từng hãng.",
             "Formula: CBM = L × W × H (cm) × pieces ÷ 1,000,000; RT (revenue ton) = max(CBM, converted tonnes), not below the minimum. Freight and local charges = RT × rate. RT rounding varies by carrier.")}
        </p>
      </div>
    </div>
  );
}
