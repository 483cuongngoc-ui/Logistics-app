"use client";

import { useState } from "react";
import { calcLcl } from "@/lib/lcl";
import { usd } from "@/lib/format";
import PieceTable, { toPieces, type PieceRow } from "./PieceTable";

const n = (s: string) => { const x = parseFloat(String(s).replace(",", ".")); return Number.isFinite(x) ? x : 0; };
const f3 = (x: number) => x.toLocaleString("vi-VN", { maximumFractionDigits: 3 });

export default function LclCalculator() {
  const [rows, setRows] = useState<PieceRow[]>([{ qty: "20", l: "60", w: "50", h: "40", kg: "30" }]);
  const [v, setV] = useState({ wm: "1000", minRt: "1", rate: "30", localPerRt: "18", perBill: "60", fcl: "900" });
  const r = calcLcl(toPieces(rows), { wm: n(v.wm), minRt: n(v.minRt), rate: n(v.rate), localPerRt: n(v.localPerRt), perBill: n(v.perBill), fcl: n(v.fcl) });
  const field = (k: keyof typeof v, label: string, hint?: string) => (
    <label>{label}<input type="number" step="any" min="0" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />{hint && <span className="hint">{hint}</span>}</label>
  );

  return (
    <div className="grid g2">
      <div className="card">
        <h2>Kiện hàng</h2>
        <PieceTable rows={rows} onChange={setRows} label="Hàng lẻ" />
        <h2 style={{ marginTop: 16 }}>Biểu cước</h2>
        <div className="fields">
          {field("rate", "Cước biển (USD/RT)")}
          {field("minRt", "Số RT tối thiểu", "Thường tính tối thiểu 1 RT")}
          {field("wm", "Quy đổi W/M (kg = 1 CBM)", "Thường 1000 kg (1 tấn) = 1 CBM")}
          {field("localPerRt", "Phí địa phương (USD/RT)", "CFS, THC hàng lẻ…")}
          {field("perBill", "Phí theo lô (USD)", "Phí chứng từ, D/O, vận đơn…")}
          {field("fcl", "So sánh: tổng chi phí 1 cont 20' (USD)", "Để 0 nếu không cần so sánh")}
        </div>
        <p className="muted small">Đơn giá mặc định là số liệu giả định để minh họa. Hãy thay bằng báo giá thực tế của forwarder hoặc người gom hàng (consolidator).</p>
      </div>

      <div className="card">
        <h2>Kết quả</h2>
        <div className="grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
          <div className="kpi"><div className="l">Thể tích</div><div className="v" style={{ fontSize: 20 }}>{f3(r.cbm)} CBM</div></div>
          <div className="kpi"><div className="l">Trọng lượng</div><div className="v" style={{ fontSize: 20 }}>{f3(r.tons)} tấn</div></div>
          <div className="kpi"><div className="l">Tính cước (RT)</div><div className="v" style={{ fontSize: 20 }}>{f3(r.chargeRt)} RT</div></div>
        </div>
        <p className="small muted">
          {r.count} kiện · {f3(r.kg)} kg ·{" "}
          {r.count > 0 && (r.minApplied
            ? <span className="badge warn">Áp dụng mức tối thiểu {v.minRt} RT</span>
            : r.byWeight ? <span className="badge warn">Hàng nặng: tính theo trọng lượng</span> : <span className="badge ok">Hàng nhẹ: tính theo thể tích</span>)}
        </p>
        <table className="t">
          <tbody>
            <tr><td>Cước biển ({f3(r.chargeRt)} RT × {v.rate})</td><td className="num">{usd(r.freight)}</td></tr>
            <tr><td>Phí địa phương ({f3(r.chargeRt)} RT × {v.localPerRt})</td><td className="num">{usd(r.local)}</td></tr>
            <tr><td>Phí theo lô</td><td className="num">{usd(r.fixed)}</td></tr>
            <tr className="total"><td>Tổng chi phí ước tính</td><td className="num">{usd(r.total)}</td></tr>
            <tr><td>Chi phí trên 1 CBM</td><td className="num">{r.cbm > 0 ? usd(r.perCbm) : "—"}</td></tr>
            <tr><td>Chi phí trên 1 kg</td><td className="num">{r.kg > 0 ? usd(r.perKg) : "—"}</td></tr>
          </tbody>
        </table>
        {r.breakEvenRt != null && (
          <p className="note" style={{ marginTop: 12 }}>
            {r.fclCheaper
              ? <>Lô này đã vượt điểm hòa vốn khoảng {f3(r.breakEvenRt)} RT: thuê nguyên container 20&apos; ({usd(n(v.fcl))}) có thể rẻ hơn hàng lẻ.</>
              : <>Hàng lẻ đang rẻ hơn. Khi lô hàng vượt khoảng {f3(r.breakEvenRt)} RT, nên hỏi giá nguyên container 20&apos;.</>}
            {" "}Container 20&apos; có thể tích trong khoảng 33 CBM, thực tế thường xếp được khoảng 25–28 CBM.
          </p>
        )}
        <p className="muted small">
          Công thức: CBM = Dài × Rộng × Cao (cm) × số kiện ÷ 1.000.000; RT (revenue ton) = max(CBM, tấn quy đổi), không thấp hơn mức tối thiểu.
          Cước và phí địa phương = RT × đơn giá. Cách làm tròn RT tùy từng hãng.
        </p>
      </div>
    </div>
  );
}
