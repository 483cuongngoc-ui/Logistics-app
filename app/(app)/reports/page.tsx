import Link from "next/link";
import { requireEmail } from "@/lib/session";
import { monthlyReport } from "@/lib/monthly";
import { fmtDate, usd, vnd } from "@/lib/format";
import { usdTable } from "@/lib/fx";
import { kindLabel, methodLabel, money } from "@/lib/payments";
import { getL } from "@/lib/i18n-server";
import { num } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { pnl, readBudget } from "@/lib/pnl";

export async function generateMetadata() {
  const { L } = await getL();
  return { title: `${L("Báo cáo tháng", "Monthly report")} · Logistics Hub` };
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const email = await requireEmail();
  const { m } = await searchParams;
  const { L, lang } = await getL();
  const vi = (n: number, d: number) => num(n, lang, d);
  const usdL = (n: number) => usd(n, lang);
  const vndL = (n: number) => vnd(n, lang);
  const chg = (v: number | null) =>
    v == null ? <span className="small muted">{L("chưa có tháng trước", "no previous month")}</span> : <span className={`small ${v > 0 ? "bad-t" : "ok-t"}`}>{v >= 0 ? "▲" : "▼"} {vi(Math.abs(v), 1)}% {L("so với tháng trước", "vs last month")}</span>;
  const rep = await monthlyReport(email, m, lang);
  const { kpi, range } = rep;
  const fxt = await usdTable().catch(() => null);
  const pnlRows = (await prisma.shipment.findMany({
    where: { userEmail: email, etd: { gte: range.from, lt: range.to } },
    select: { id: true, code: true, budget: true, exchangeRate: true, payments: { select: { kind: true, amount: true, currency: true, paidAt: true, vndRate: true } } },
    orderBy: { etd: "asc" },
  })).map((x) => ({ ...x, p: pnl(readBudget(x.budget), x.payments, fxt, x.exchangeRate) })).filter((x) => x.p.hasData);
  const pnlTotal = pnlRows.reduce((a, x) => ({ estP: a.estP + x.p.estProfit, actRev: a.actRev + x.p.actRev.vnd, actCost: a.actCost + x.p.actCost.vnd, actP: a.actP + x.p.actProfit }), { estP: 0, actRev: 0, actCost: 0, actP: 0 });
  const q = `?m=${range.key}`;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{L("Báo cáo tháng", "Monthly report")}</h1>
          <p className="muted">{range.label} · {L("tính theo các lô có ETD (ngày đi dự kiến) trong tháng", "shipments with ETD in the month")}</p>
        </div>
        <div className="inline" style={{ flexWrap: "wrap" }}>
          <form className="inline" action="/reports">
            <input type="month" name="m" defaultValue={range.key} aria-label={L("Chọn tháng", "Choose month")} style={{ width: "auto" }} />
            <button className="btn ghost" type="submit">{L("Xem", "View")}</button>
          </form>
          <a className="btn" href={`/api/reports/docx${q}`}>⬇ Word</a>
          <a className="btn" href={`/api/reports/xlsx${q}`}>⬇ Excel</a>
        </div>
      </div>

      {kpi.count === 0 ? (
        <div className="card"><p className="muted" style={{ margin: 0 }}>{L(`Không có lô hàng nào có ETD trong ${range.label.toLowerCase()}. Chọn tháng khác hoặc nhập ETD cho lô hàng.`, `No shipments with ETD in ${range.label}. Choose another month or enter ETDs.`)}</p></div>
      ) : (
        <>
          <div className="grid g4">
            <div className="card kpi"><div className="l">{L("Số lô", "Shipments")}</div><div className="v">{kpi.count}</div><div className="small muted">{L("NK", "Imp")} {kpi.imports} · {L("XK", "Exp")} {kpi.exports} · {L("biển", "sea")} {kpi.sea} · {L("không", "air")} {kpi.air}</div>{chg(kpi.countChange)}</div>
            <div className="card kpi"><div className="l">{L("Chi phí logistics", "Logistics cost")}</div><div className="v">{usdL(kpi.cost)}</div><div className="small muted">{vi(kpi.ratio, 1)}% {L("giá trị hàng", "of cargo value")} · {usdL(kpi.avgCost)}/{L("lô", "shipment")}</div>{chg(kpi.costChange)}</div>
            <div className="card kpi"><div className="l">{L("Đúng hạn (ETA)", "On time (ETA)")}</div><div className="v">{kpi.onTimeRate == null ? "—" : vi(kpi.onTimeRate, 0) + "%"}</div><div className="small muted">{L(`${kpi.arrived} lô đã đến`, `${kpi.arrived} arrived`)}{kpi.avgLate != null && L(` · trễ TB ${vi(kpi.avgLate, 1)} ngày`, ` · avg delay ${vi(kpi.avgLate, 1)} day(s)`)}</div></div>
            <div className="card kpi"><div className="l">{L("Thuế NK + GTGT (ước tính)", "Import duty + VAT (est.)")}</div><div className="v">{usdL(kpi.duty + kpi.vat)}</div><div className="small muted">{L("NK", "Duty")} {usdL(kpi.duty)} · {L("GTGT", "VAT")} {usdL(kpi.vat)}</div></div>
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <h2>{L("Nhận xét nhanh", "Highlights")}</h2>
            <ul style={{ margin: 0 }}>
              {rep.notes.length ? rep.notes.map((n) => <li key={n}>{n}</li>) : <li>{L("Không có điểm bất thường.", "Nothing unusual.")}</li>}
              <li>{L("Chứng từ đã đủ:", "Documents received:")} {kpi.docsRate == null ? "—" : vi(kpi.docsRate, 0) + "%"} · {L("lô hoàn tất:", "completed:")} {kpi.done}/{kpi.count} · {L("vượt free time:", "over free time:")} {kpi.overFree}.</li>
            </ul>
          </div>

          <div className="grid g3" style={{ marginTop: 16 }}>
            {rep.groups.map((g) => (
              <div className="card" key={g.title} style={{ overflowX: "auto" }}>
                <h2>{g.title}</h2>
                <table className="t">
                  <thead><tr><th></th><th className="num">{L("Lô", "Qty")}</th><th className="num">{L("Chi phí", "Cost")}</th><th className="num">{L("% giá trị", "% value")}</th></tr></thead>
                  <tbody>{g.rows.map((x) => <tr key={x.label}><td className="small">{x.label}</td><td className="num">{x.count}</td><td className="num">{usdL(x.cost)}</td><td className="num">{vi(x.ratio, 1)}%</td></tr>)}</tbody>
                </table>
              </div>
            ))}
          </div>

          <div className="card" style={{ marginTop: 16, overflowX: "auto" }}>
            <h2>{L("Danh sách lô hàng", "Shipments")}</h2>
            <table className="t">
              <thead><tr><th>{L("Mã lô", "Code")}</th><th>{L("Loại", "Type")}</th><th className="hide-sm">{L("Tuyến", "Route")}</th><th>ETD</th><th>{L("Đến thực tế", "Arrived")}</th><th className="num">{L("Giá trị", "Value")}</th><th className="num">{L("Chi phí", "Cost")}</th><th>{L("Tiến độ", "Progress")}</th></tr></thead>
              <tbody>
                {rep.rows.map((x) => (
                  <tr key={x.id}>
                    <td><Link href={`/shipments/${x.id}`}>{x.code}</Link></td>
                    <td className="small">{x.direction} · {x.mode}</td>
                    <td className="small hide-sm">{x.route || "—"}</td>
                    <td className="small">{fmtDate(x.etd)}</td>
                    <td className="small">{fmtDate(x.actualArrival)}{x.lateDays != null && x.lateDays > 0 && <span className="badge bad"> +{x.lateDays}</span>}</td>
                    <td className="num">{usdL(x.invoiceValue)}</td>
                    <td className="num">{usdL(x.logCost)}</td>
                    <td className="small">{x.progress}% · {x.status}</td>
                  </tr>
                ))}
                <tr className="total"><td colSpan={5}>{L("Tổng", "Total")}</td><td className="num">{usdL(kpi.value)}</td><td className="num">{usdL(kpi.cost)}</td><td></td></tr>
              </tbody>
            </table>
          </div>
        </>
      )}

      {pnlRows.length > 0 && (
        <div className="card" style={{ marginTop: 16, overflowX: "auto" }}>
          <h2>{L("Lãi/lỗ theo lô", "P&L by shipment")}</h2>
          <p className="small muted" style={{ marginTop: 0 }}>{L("Thực tế từ công nợ (phải thu − phải trả), quy đổi VND: khoản đã thanh toán theo tỷ giá chốt ngày thanh toán, còn lại tạm tính theo tỷ giá hôm nay.", "Actuals from payments (receivable − payable) in VND: paid items at the rate locked on the payment date, the rest at today's rate.")}</p>
          <table className="t">
            <thead><tr><th>{L("Lô", "Shipment")}</th><th className="num">{L("Lãi dự toán", "Budget profit")}</th><th className="num">{L("Doanh thu", "Revenue")}</th><th className="num">{L("Chi phí", "Cost")}</th><th className="num">{L("Lãi thực tế", "Actual profit")}</th><th className="num">{L("Biên", "Margin")}</th></tr></thead>
            <tbody>
              {pnlRows.map((x) => (
                <tr key={x.id}><td><Link href={`/shipments/${x.id}#laiLo`}>{x.code}</Link></td><td className="num">{vndL(x.p.estProfit)}</td><td className="num">{vndL(x.p.actRev.vnd)}</td><td className="num">{vndL(x.p.actCost.vnd)}</td>
                  <td className="num"><span className={`badge ${x.p.actProfit < 0 ? "bad" : "ok"}`}>{vndL(x.p.actProfit)}</span></td><td className="num">{x.p.actMargin == null ? "—" : vi(x.p.actMargin, 1) + "%"}</td></tr>
              ))}
              <tr className="total"><td>{L("Tổng", "Total")}</td><td className="num">{vndL(pnlTotal.estP)}</td><td className="num">{vndL(pnlTotal.actRev)}</td><td className="num">{vndL(pnlTotal.actCost)}</td><td className="num">{vndL(pnlTotal.actP)}</td><td className="num">{pnlTotal.actRev ? vi((pnlTotal.actP / pnlTotal.actRev) * 100, 1) + "%" : "—"}</td></tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="card" style={{ marginTop: 16, overflowX: "auto" }}>
        <h2>{L("Thanh toán trong tháng", "Payments this month")}</h2>
        <p className="small muted" style={{ marginTop: 0 }}>{L(`Các khoản có hạn hoặc đã thanh toán trong ${range.label.toLowerCase()}.`, `Items due or paid in ${range.label}.`)}</p>
        {rep.pays.length === 0 ? <p className="small muted" style={{ margin: 0 }}>{L("Không có khoản nào.", "None.")}</p> : (
          <table className="t">
            <thead><tr><th>{L("Lô", "Shipment")}</th><th>{L("Loại", "Type")}</th><th>{L("Đối tượng / nội dung", "Party / description")}</th><th className="num">{L("Số tiền", "Amount")}</th><th>{L("Hạn", "Due")}</th><th>{L("Trạng thái", "Status")}</th></tr></thead>
            <tbody>{rep.pays.map((p, i) => (
              <tr key={i}><td>{p.code}</td><td className="small">{kindLabel(p.kind, lang)}</td><td className="small">{[p.party, p.description, p.method && methodLabel(p.method, lang)].filter(Boolean).join(" · ")}</td>
                <td className="num">{money(p.amount, p.currency, lang)}</td><td className="small">{fmtDate(p.dueDate)}</td>
                <td><span className={`badge ${p.status.level === "paid" ? "ok" : p.status.level}`}>{p.paidAt ? L(`Đã TT ${fmtDate(p.paidAt)}`, `Paid ${fmtDate(p.paidAt)}`) : p.status.text}</span></td></tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
