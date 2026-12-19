"use client";

import { useState } from "react";
import { loadPlan } from "@/lib/cargo";
import { useLang } from "@/components/I18n";
import { num } from "@/lib/i18n";

const n = (s: string) => { const x = parseFloat(String(s).replace(",", ".")); return Number.isFinite(x) && x > 0 ? x : 0; };

/** Ước tính số thùng xếp vừa container 20'/40'/40HC/45HC theo kích thước và trọng lượng thùng. */
export default function LoadCalculator() {
  const { L, lang } = useLang();
  const [v, setV] = useState({ l: "60", w: "40", h: "40", kg: "15", qty: "1500", maxStack: "" });
  const [upright, setUpright] = useState(false);
  const plan = loadPlan({ l: n(v.l), w: n(v.w), h: n(v.h), kg: n(v.kg), qty: n(v.qty), upright, maxStack: n(v.maxStack) || undefined });
  const field = (k: keyof typeof v, label: string, hint?: string) => (
    <label>{label}<input type="number" step="any" min="0" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />{hint && <span className="hint">{hint}</span>}</label>
  );
  const fits = plan.filter((p) => p.needed > 0);
  const best = fits.length ? fits.reduce((a, b) => (b.needed < a.needed || (b.needed === a.needed && b.volPct > a.volPct) ? b : a)) : null;
  const cbm = (n(v.l) * n(v.w) * n(v.h)) / 1e6;
  return (
    <div className="grid g2">
      <div className="card">
        <h2>{L("Thùng hàng", "Carton")}</h2>
        <div className="fields">
          {field("l", L("Dài (cm)", "Length (cm)"))}
          {field("w", L("Rộng (cm)", "Width (cm)"))}
          {field("h", L("Cao (cm)", "Height (cm)"))}
          {field("kg", L("Trọng lượng 1 thùng (kg)", "Weight per carton (kg)"))}
          {field("qty", L("Tổng số thùng cần xếp", "Total cartons to ship"))}
          {field("maxStack", L("Xếp chồng tối đa (tầng)", "Max stacking (layers)"), L("Bỏ trống nếu không giới hạn", "Leave empty if unlimited"))}
        </div>
        <label className="inline" style={{ marginTop: 8 }}><input type="checkbox" checked={upright} onChange={(e) => setUpright(e.target.checked)} /> {L("Hàng phải để đứng (không lật nghiêng)", "Keep upright (do not tip over)")}</label>
        <p className="small muted">{L(`Mỗi thùng ${num(cbm, lang, 3)} CBM · tổng ${num(cbm * n(v.qty), lang, 2)} CBM, ${num(n(v.kg) * n(v.qty), lang)} kg.`, `Each carton ${num(cbm, lang, 3)} CBM · total ${num(cbm * n(v.qty), lang, 2)} CBM, ${num(n(v.kg) * n(v.qty), lang)} kg.`)}</p>
      </div>
      <div className="card">
        <h2>{L("Kết quả", "Result")}</h2>
        <div style={{ overflowX: "auto" }}>
          <table className="t">
            <thead><tr><th>Container</th><th className="num">{L("Thùng / cont", "Cartons / cont.")}</th><th className="num">{L("Cách xếp D×R×C", "Layout L×W×H")}</th><th className="num">{L("Số cont cần", "Containers")}</th><th className="num">{L("Lấp đầy", "Fill")}</th></tr></thead>
            <tbody>
              {plan.map((p) => (
                <tr key={p.type} className={best?.type === p.type ? "total" : undefined}>
                  <td>{p.label}{best?.type === p.type && <> <span className="badge ok">{L("Gợi ý", "Suggested")}</span></>}</td>
                  <td className="num">{num(p.perCont, lang)}{p.limitedBy === "weight" && p.perCont > 0 && <div><span className="badge warn">{L("giới hạn tải trọng", "weight-limited")}</span></div>}</td>
                  <td className="num small">{p.layout.fit ? `${p.layout.nl}×${p.layout.nw}×${p.layout.nh}` : "—"}</td>
                  <td className="num">{p.needed || "—"}{p.needed > 1 && <div className="small muted">{L(`cont cuối ${num(p.lastQty, lang)} thùng`, `last one ${num(p.lastQty, lang)}`)}</div>}</td>
                  <td className="num small">{num(p.volPct, lang, 0)}% {L("thể tích", "vol.")}<br />{num(p.kgPct, lang, 0)}% {L("tải trọng", "payload")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted">{L("Ước tính theo cách xếp cùng một hướng cho cả khối, trừ hao 2% mỗi chiều; kích thước lòng và tải trọng container là số tham khảo (khác nhau theo hãng tàu). Thực tế còn phụ thuộc pallet, chèn lót, giới hạn tải trọng đường bộ. Nếu dưới khoảng 15 CBM, cân nhắc đi hàng lẻ (LCL).", "Estimate using a single orientation for the whole block with a 2% allowance per side; container inner sizes and payloads are typical values (vary by carrier). Real loading also depends on pallets, dunnage and road weight limits. Under ~15 CBM, consider LCL.")}</p>
      </div>
    </div>
  );
}
