import Link from "next/link";
import { requireEmail } from "@/lib/session";
import { monthlyReport } from "@/lib/monthly";
import { fmtDate, usd } from "@/lib/format";
import { KIND_LABEL, money } from "@/lib/payments";

const vi = (n: number, d: number) => n.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });

const chg = (v: number | null) =>
  v == null ? <span className="small muted">chưa có tháng trước</span> : <span className={`small ${v > 0 ? "bad-t" : "ok-t"}`}>{v >= 0 ? "▲" : "▼"} {vi(Math.abs(v), 1)}% so với tháng trước</span>;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const email = await requireEmail();
  const { m } = await searchParams;
  const rep = await monthlyReport(email, m);
  const { kpi, range } = rep;
  const q = `?m=${range.key}`;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Báo cáo tháng</h1>
          <p className="muted">{range.label} · tính theo các lô có ETD (ngày đi dự kiến) trong tháng</p>
        </div>
        <div className="inline" style={{ flexWrap: "wrap" }}>
          <form className="inline" action="/reports">
            <input type="month" name="m" defaultValue={range.key} aria-label="Chọn tháng" style={{ width: "auto" }} />
            <button className="btn ghost" type="submit">Xem</button>
          </form>
          <a className="btn" href={`/api/reports/docx${q}`}>⬇ Word</a>
          <a className="btn" href={`/api/reports/xlsx${q}`}>⬇ Excel</a>
        </div>
      </div>

      {kpi.count === 0 ? (
        <div className="card"><p className="muted" style={{ margin: 0 }}>Không có lô hàng nào có ETD trong {range.label.toLowerCase()}. Chọn tháng khác hoặc nhập ETD cho lô hàng.</p></div>
      ) : (
        <>
          <div className="grid g4">
            <div className="card kpi"><div className="l">Số lô</div><div className="v">{kpi.count}</div><div className="small muted">NK {kpi.imports} · XK {kpi.exports} · biển {kpi.sea} · không {kpi.air}</div>{chg(kpi.countChange)}</div>
            <div className="card kpi"><div className="l">Chi phí logistics</div><div className="v">{usd(kpi.cost)}</div><div className="small muted">{vi(kpi.ratio, 1)}% giá trị hàng · {usd(kpi.avgCost)}/lô</div>{chg(kpi.costChange)}</div>
            <div className="card kpi"><div className="l">Đúng hạn (ETA)</div><div className="v">{kpi.onTimeRate == null ? "—" : vi(kpi.onTimeRate, 0) + "%"}</div><div className="small muted">{kpi.arrived} lô đã đến{kpi.avgLate != null && ` · trễ TB ${vi(kpi.avgLate, 1)} ngày`}</div></div>
            <div className="card kpi"><div className="l">Thuế NK + GTGT (ước tính)</div><div className="v">{usd(kpi.duty + kpi.vat)}</div><div className="small muted">NK {usd(kpi.duty)} · GTGT {usd(kpi.vat)}</div></div>
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <h2>Nhận xét nhanh</h2>
            <ul style={{ margin: 0 }}>
              {rep.notes.length ? rep.notes.map((n) => <li key={n}>{n}</li>) : <li>Không có điểm bất thường.</li>}
              <li>Chứng từ đã đủ: {kpi.docsRate == null ? "—" : vi(kpi.docsRate, 0) + "%"} · lô hoàn tất: {kpi.done}/{kpi.count} · vượt free time: {kpi.overFree} lô.</li>
            </ul>
          </div>

          <div className="grid g3" style={{ marginTop: 16 }}>
            {rep.groups.map((g) => (
              <div className="card" key={g.title} style={{ overflowX: "auto" }}>
                <h2>{g.title}</h2>
                <table className="t">
                  <thead><tr><th></th><th className="num">Lô</th><th className="num">Chi phí</th><th className="num">% giá trị</th></tr></thead>
                  <tbody>{g.rows.map((x) => <tr key={x.label}><td className="small">{x.label}</td><td className="num">{x.count}</td><td className="num">{usd(x.cost)}</td><td className="num">{vi(x.ratio, 1)}%</td></tr>)}</tbody>
                </table>
              </div>
            ))}
          </div>

          <div className="card" style={{ marginTop: 16, overflowX: "auto" }}>
            <h2>Danh sách lô hàng</h2>
            <table className="t">
              <thead><tr><th>Mã lô</th><th>Loại</th><th className="hide-sm">Tuyến</th><th>ETD</th><th>Đến thực tế</th><th className="num">Giá trị</th><th className="num">Chi phí</th><th>Tiến độ</th></tr></thead>
              <tbody>
                {rep.rows.map((x) => (
                  <tr key={x.id}>
                    <td><Link href={`/shipments/${x.id}`}>{x.code}</Link></td>
                    <td className="small">{x.direction} · {x.mode}</td>
                    <td className="small hide-sm">{x.route || "—"}</td>
                    <td className="small">{fmtDate(x.etd)}</td>
                    <td className="small">{fmtDate(x.actualArrival)}{x.lateDays != null && x.lateDays > 0 && <span className="badge bad"> +{x.lateDays}</span>}</td>
                    <td className="num">{usd(x.invoiceValue)}</td>
                    <td className="num">{usd(x.logCost)}</td>
                    <td className="small">{x.progress}% · {x.status}</td>
                  </tr>
                ))}
                <tr className="total"><td colSpan={5}>Tổng</td><td className="num">{usd(kpi.value)}</td><td className="num">{usd(kpi.cost)}</td><td></td></tr>
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="card" style={{ marginTop: 16, overflowX: "auto" }}>
        <h2>Thanh toán trong tháng</h2>
        <p className="small muted" style={{ marginTop: 0 }}>Các khoản có hạn hoặc đã thanh toán trong {range.label.toLowerCase()}.</p>
        {rep.pays.length === 0 ? <p className="small muted" style={{ margin: 0 }}>Không có khoản nào.</p> : (
          <table className="t">
            <thead><tr><th>Lô</th><th>Loại</th><th>Đối tượng / nội dung</th><th className="num">Số tiền</th><th>Hạn</th><th>Trạng thái</th></tr></thead>
            <tbody>{rep.pays.map((p, i) => (
              <tr key={i}><td>{p.code}</td><td className="small">{KIND_LABEL[p.kind]}</td><td className="small">{[p.party, p.description, p.method].filter(Boolean).join(" · ")}</td>
                <td className="num">{money(p.amount, p.currency)}</td><td className="small">{fmtDate(p.dueDate)}</td>
                <td><span className={`badge ${p.status.level === "paid" ? "ok" : p.status.level}`}>{p.paidAt ? `Đã TT ${fmtDate(p.paidAt)}` : p.status.text}</span></td></tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
