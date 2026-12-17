import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { getSteps, progress } from "@/lib/process";
import { logisticsCost } from "@/lib/calc";
import { usd, fmtDate, daysBetween } from "@/lib/format";
import { createSampleData, deleteSampleData } from "../shipments/actions";
import ConfirmButton from "@/components/ConfirmButton";
import { groupCost, routeOf, type GroupRow } from "@/lib/reports";

function CostTable({ rows }: { rows: GroupRow[] }) {
  const top = rows.slice(0, 6);
  return (
    <table className="t">
      <thead><tr><th>Nhóm</th><th>Lô</th><th className="num">Chi phí</th><th className="num">% giá trị</th></tr></thead>
      <tbody>
        {top.map((g) => (
          <tr key={g.label}>
            <td className="small">{g.label}</td>
            <td className="small">{g.count}</td>
            <td className="small num">{usd(g.cost)}</td>
            <td className="small num"><span className={`badge ${g.ratio > 10 ? "warn" : ""}`}>{g.ratio.toFixed(1)}%</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Bars({ rows, fmt }: { rows: { label: string; value: number }[]; fmt: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="chart">
      {rows.map((r) => (
        <div className="row" key={r.label}>
          <span>{r.label}</span>
          <div className="track"><div className="fill" style={{ width: `${(r.value / max) * 100}%` }} /></div>
          <span className="val">{fmt(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

export default async function Dashboard() {
  const email = await requireEmail();
  const list = await prisma.shipment.findMany({ where: { userEmail: email }, include: { documents: { select: { received: true } } } });

  if (list.length === 0) {
    return (
      <div className="card empty">
        <h1>Chào mừng đến Logistics Hub</h1>
        <p className="muted">Bạn chưa có lô hàng nào. Tạo lô hàng thật hoặc tải dữ liệu mẫu (giả định) để xem dashboard hoạt động.</p>
        <div className="inline" style={{ justifyContent: "center" }}>
          <Link className="btn" href="/shipments/new">+ Tạo lô hàng</Link>
          <form action={createSampleData}><button className="btn ghost" type="submit">Tải dữ liệu mẫu</button></form>
        </div>
      </div>
    );
  }

  const withP = list.map((s) => ({ s, p: progress(s.completedSteps, getSteps(s.direction, s.mode).length) }));
  const done = withP.filter((x) => x.p.done >= x.p.total).length;
  const arrived = list.filter((s) => s.actualArrival && s.eta);
  const onTime = arrived.filter((s) => daysBetween(s.eta!, s.actualArrival!) <= 0).length;
  const leads = list.filter((s) => s.actualArrival && s.etd).map((s) => daysBetween(s.etd!, s.actualArrival!));
  const leadSea = list.filter((s) => s.mode === "SEA" && s.actualArrival && s.etd).map((s) => daysBetween(s.etd!, s.actualArrival!));
  const leadAir = list.filter((s) => s.mode === "AIR" && s.actualArrival && s.etd).map((s) => daysBetween(s.etd!, s.actualArrival!));
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const totalLog = list.reduce((a, s) => a + logisticsCost(s), 0);
  const totalVal = list.reduce((a, s) => a + s.invoiceValue, 0);
  const missingDocs = list.reduce((a, s) => a + s.documents.filter((d) => !d.received).length, 0);
  const hasSample = list.some((s) => s.isSample);

  // Chi phí logistics theo tháng (theo ETD), 6 tháng gần nhất
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1));
    return { key: `${d.getUTCFullYear()}-${d.getUTCMonth()}`, label: `T${d.getUTCMonth() + 1}/${String(d.getUTCFullYear()).slice(2)}`, value: 0 };
  });
  for (const s of list) {
    if (!s.etd) continue;
    const m = months.find((x) => x.key === `${s.etd!.getUTCFullYear()}-${s.etd!.getUTCMonth()}`);
    if (m) m.value += logisticsCost(s);
  }
  const byMode = [
    { label: "🚢 Biển", value: list.filter((s) => s.mode === "SEA").length },
    { label: "✈️ Không", value: list.filter((s) => s.mode === "AIR").length },
  ];
  const byDir = [
    { label: "Nhập khẩu", value: list.filter((s) => s.direction === "IMPORT").length },
    { label: "Xuất khẩu", value: list.filter((s) => s.direction === "EXPORT").length },
  ];
  const byRoute = groupCost(list, routeOf);
  const byPartner = groupCost(list, (s) => s.partner);
  const byIncoterm = groupCost(list, (s) => s.incoterm);
  const today = new Date();
  const upcoming = list
    .filter((s) => s.eta && !s.actualArrival && daysBetween(today, s.eta) >= -3 && daysBetween(today, s.eta) <= 14)
    .sort((a, b) => a.eta!.getTime() - b.eta!.getTime());

  return (
    <>
      <div className="page-head">
        <div><h1>Dashboard</h1><p className="muted">Tổng quan {list.length} lô hàng{hasSample && " (có dữ liệu mẫu giả định)"}</p></div>
        <div className="inline">
          {hasSample && (
            <form action={deleteSampleData}><ConfirmButton className="btn ghost" message="Xóa toàn bộ dữ liệu mẫu?">Xóa dữ liệu mẫu</ConfirmButton></form>
          )}
          <Link className="btn" href="/shipments/new">+ Tạo lô hàng</Link>
        </div>
      </div>

      <div className="grid g4">
        <div className="card kpi"><div className="l">Tổng số lô hàng</div><div className="v">{list.length}</div><div className="small muted">{done} hoàn tất · {list.length - done} đang xử lý</div></div>
        <div className="card kpi"><div className="l">Tỷ lệ giao đúng hạn (OTD)</div><div className="v">{arrived.length ? Math.round((onTime / arrived.length) * 100) + "%" : "—"}</div><div className="small muted">{onTime}/{arrived.length} lô đã đến có ETA</div></div>
        <div className="card kpi"><div className="l">Lead time trung bình</div><div className="v">{leads.length ? avg(leads).toFixed(1) + " ngày" : "—"}</div><div className="small muted">Biển {leadSea.length ? avg(leadSea).toFixed(1) : "—"} · Không {leadAir.length ? avg(leadAir).toFixed(1) : "—"} ngày</div></div>
        <div className="card kpi"><div className="l">Chi phí logistics / giá trị hàng</div><div className="v">{totalVal ? ((totalLog / totalVal) * 100).toFixed(1) + "%" : "—"}</div><div className="small muted">{usd(totalLog)} / {usd(totalVal)}</div></div>
      </div>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card"><h2>Chi phí logistics theo tháng (theo ETD)</h2><Bars rows={months} fmt={usd} /></div>
        <div className="card">
          <h2>Cơ cấu lô hàng</h2>
          <h3 className="muted small">Theo phương thức</h3>
          <Bars rows={byMode} fmt={(n) => `${n} lô`} />
          <h3 className="muted small" style={{ marginTop: 14 }}>Theo chiều hàng</h3>
          <Bars rows={byDir} fmt={(n) => `${n} lô`} />
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="page-head" style={{ marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>Phân tích chi phí logistics</h2>
          <a className="btn ghost" href="/api/export">⬇ Xuất Excel</a>
        </div>
        <p className="small muted">Chi phí logistics = cước + bảo hiểm + chi phí khác. Tỷ lệ trên 10% giá trị hàng được đánh dấu vàng để xem lại.</p>
        <div className="grid g3">
          <div><h3 className="small muted">Theo tuyến</h3><CostTable rows={byRoute} /></div>
          <div><h3 className="small muted">Theo đối tác</h3><CostTable rows={byPartner} /></div>
          <div><h3 className="small muted">Theo Incoterm</h3><CostTable rows={byIncoterm} /></div>
        </div>
      </div>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Sắp đến (14 ngày tới)</h2>
          {upcoming.length === 0 ? <p className="muted">Không có lô hàng nào sắp đến.</p> : (
            <table className="t"><tbody>
              {upcoming.map((s) => {
                const d = daysBetween(today, s.eta!);
                return (
                  <tr key={s.id}>
                    <td><Link href={`/shipments/${s.id}`}>{s.code}</Link><div className="small muted">{s.destination}</div></td>
                    <td className="small">{fmtDate(s.eta)}</td>
                    <td><span className={`badge ${d < 0 ? "bad" : d <= 3 ? "warn" : ""}`}>{d < 0 ? `Quá ETA ${-d} ngày` : d === 0 ? "Hôm nay" : `Còn ${d} ngày`}</span></td>
                  </tr>
                );
              })}
            </tbody></table>
          )}
        </div>
        <div className="card">
          <h2>Cần xử lý</h2>
          <p><span className="badge warn">{missingDocs}</span> chứng từ chưa có trên tất cả lô hàng</p>
          <table className="t"><tbody>
            {withP.filter((x) => x.p.done < x.p.total).slice(0, 6).map(({ s, p }) => (
              <tr key={s.id}>
                <td><Link href={`/shipments/${s.id}`}>{s.code}</Link></td>
                <td style={{ width: "45%" }}><div className="bar"><span style={{ width: p.pct + "%" }} /></div></td>
                <td className="small muted">{p.done}/{p.total}</td>
              </tr>
            ))}
          </tbody></table>
        </div>
      </div>
    </>
  );
}
