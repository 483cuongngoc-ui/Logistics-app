import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { getSteps, progress } from "@/lib/process";
import { logisticsCost } from "@/lib/calc";
import { usd, fmtDate, daysBetween } from "@/lib/format";
import { createSampleData, deleteSampleData } from "../shipments/actions";
import ConfirmButton from "@/components/ConfirmButton";
import { groupCost, routeOf, type GroupRow } from "@/lib/reports";
import { freeTimeStatus, freeTimeOf } from "@/lib/demdet";
import { getSettings, mailConfigured, DEFAULT_SETTINGS } from "@/lib/settings";
import { saveSettings, sendTestAlert, saveDocWarn } from "../shipments/actions";
import { docExpiryStatus, docExpiryText } from "@/lib/docexpiry";
import RouteMap from "@/components/RouteMap";
import { customCoords, mapData } from "@/lib/maproutes";
import { savePlaceCoord, deletePlaceCoord } from "../shipments/actions";
import { duePayments, outstanding, sumText, money, KIND_LABEL } from "@/lib/payments";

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

const LBL = { display: "flex", flexDirection: "row", alignItems: "center", gap: 6, margin: 0, whiteSpace: "nowrap" } as const;

const MAIL_MSG: Record<string, { cls: string; text: string }> = {
  sent: { cls: "ok", text: "Đã gửi email thử tới hộp thư của bạn. Nếu không thấy, hãy xem thư mục Spam." },
  none: { cls: "ok", text: "Hiện không có lô nào sắp hết free time hay chứng từ sắp hết hạn nên không có gì để gửi." },
  nocfg: { cls: "warn", text: "Máy chủ chưa được cấu hình gửi email (SMTP)." },
  error: { cls: "bad", text: "Gửi email thất bại. Kiểm tra lại cấu hình SMTP (tài khoản, mật khẩu ứng dụng)." },
};

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ mail?: string }> }) {
  const mailMsg = MAIL_MSG[(await searchParams).mail ?? ""];
  const email = await requireEmail();
  const opt = await getSettings(email);
  const list = await prisma.shipment.findMany({ where: { userEmail: email }, include: { documents: { select: { id: true, name: true, received: true, expiresAt: true } } } });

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
  const freeTime = freeTimeStatus(list, opt, today);
  const docAlerts = docExpiryStatus(list, opt.docWarnDays, today);
  const payments = await prisma.payment.findMany({ where: { userEmail: email }, include: { shipment: { select: { id: true, code: true } } } });
  const payDue = duePayments(payments, opt.docWarnDays, today);
  const owe = outstanding(payments);
  const overdue = freeTime.filter((x) => x.level === "bad").length;
  const nearDue = freeTime.filter((x) => x.level === "warn").length;
  // Thời gian giải phóng hàng (từ ngày đến tới khi thông quan, lấy hàng) và thời gian hoàn tất trả rỗng / nhận hàng
  const ftAll = list.map((s) => freeTimeOf(s, opt, today)).filter((x) => x != null);
  const releaseDays = ftAll.map((x) => x.releaseDays).filter((n): n is number => n != null);
  const cycleDays = ftAll.filter((x) => x.finished && x.used != null).map((x) => x.used!);
  const overrun = ftAll.filter((x) => x.finished && x.left != null && x.left < 0);
  const coords = await customCoords(email);
  const geo = mapData(withP.map(({ s, p }) => ({ ...s, done: p.done >= p.total })), coords.map);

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

      <div className="card" id="bando" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Bản đồ tuyến vận chuyển</h2>
        <p className="small muted" style={{ marginTop: 0 }}>
          Mỗi đường là một tuyến từ nơi đi tới nơi đến; đường càng đậm càng nhiều lô. Bấm vào điểm hoặc tuyến để xem lô hàng.
          Vị trí lấy theo mã cảng (UN/LOCODE, ví dụ <code>VNCLI</code>) hoặc mã sân bay (IATA, ví dụ <code>SGN</code>) ghi trong ngoặc ở ô Nơi đi / Nơi đến; tọa độ gần đúng.
        </p>
        <RouteMap items={geo.items} />
        {(geo.missing.length > 0 || coords.rows.length > 0) && (
          <details style={{ marginTop: 12 }} open={geo.missing.length > 0}>
            <summary className="small"><b>Điểm chưa có tọa độ ({geo.missing.length})</b>{coords.rows.length > 0 && ` · tọa độ tự nhập (${coords.rows.length})`}</summary>
            {geo.missing.length > 0 && (
              <table className="t" style={{ marginTop: 8 }}>
                <thead><tr><th>Nơi đi / nơi đến</th><th>Lô</th><th>Cách xử lý</th></tr></thead>
                <tbody>
                  {geo.missing.map((m) => (
                    <tr key={m.code ?? m.text}>
                      <td className="small">{m.text}</td>
                      <td className="small">{m.shipments.slice(0, 5).join(", ")}{m.shipments.length > 5 && ` … (+${m.shipments.length - 5})`}</td>
                      <td className="small">
                        {m.code ? (
                          <form action={savePlaceCoord} className="inline" style={{ alignItems: "center", flexWrap: "wrap" }}>
                            <input type="hidden" name="code" value={m.code} />
                            <input name="lat" placeholder="Vĩ độ (VD 10.76)" inputMode="decimal" required style={{ width: 130 }} />
                            <input name="lon" placeholder="Kinh độ (VD 106.79)" inputMode="decimal" required style={{ width: 140 }} />
                            <button className="btn ghost sm" type="submit">Lưu tọa độ {m.code}</button>
                          </form>
                        ) : (
                          <span className="muted">Thiếu mã: sửa lô, ghi thêm mã trong ngoặc, ví dụ “Cát Lái (VNCLI)”.</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {coords.rows.length > 0 && (
              <div className="small" style={{ marginTop: 8 }}>
                Tọa độ tự nhập:{" "}
                {coords.rows.map((r) => (
                  <form key={r.code} action={deletePlaceCoord} style={{ display: "inline-flex", alignItems: "center", gap: 4, marginRight: 12 }}>
                    <input type="hidden" name="code" value={r.code} />
                    <span>{r.code} ({r.lat}, {r.lon})</span>
                    <button className="btn ghost sm" type="submit" title={`Xóa tọa độ ${r.code}`}>×</button>
                  </form>
                ))}
              </div>
            )}
            <p className="small muted" style={{ marginBottom: 0 }}>Tra tọa độ: mở Google Maps, nhấp chuột phải vào cảng/sân bay, chọn dòng số đầu tiên để chép “vĩ độ, kinh độ”.</p>
          </details>
        )}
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

      <div className="card" style={{ marginTop: 16 }} id="demdet">
        <div className="page-head" style={{ marginBottom: 8 }}>
          <div>
            <h2 style={{ margin: 0 }}>Cảnh báo hạn DEM/DET và lưu kho</h2>
            <p className="small muted" style={{ margin: "4px 0 0" }}>
              Lô hàng nhập đã đến nhưng chưa trả container rỗng (đường biển) hoặc chưa nhận hàng khỏi kho (hàng không).
              {" "}{overdue > 0 && <span className="badge bad">{overdue} lô quá hạn</span>}{" "}{nearDue > 0 && <span className="badge warn">{nearDue} lô sắp hết hạn</span>}
            </p>
          </div>
          <form className="small" action={saveSettings} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <label style={LBL}>Free time biển <input name="freeSea" type="number" min="0" max="90" defaultValue={opt.freeSea} style={{ width: 64, padding: "4px 6px" }} /> ngày</label>
            <label style={LBL}>Kho hàng không <input name="freeAir" type="number" min="0" max="30" defaultValue={opt.freeAir} style={{ width: 56, padding: "4px 6px" }} /> ngày</label>
            <label style={LBL}>Báo trước <input name="warnDays" type="number" min="0" max="30" defaultValue={opt.warnDays} style={{ width: 56, padding: "4px 6px" }} /> ngày</label>
            <label style={LBL}><input name="emailAlerts" type="checkbox" defaultChecked={opt.emailAlerts} style={{ width: "auto" }} /> Email nhắc mỗi sáng</label>
            <button className="btn ghost sm" type="submit">Lưu cài đặt</button>
            {opt.emailAlerts && <button className="btn ghost sm" type="submit" formAction={sendTestAlert}>Gửi email thử</button>}
          </form>
        </div>
        {mailMsg && <p className="small" role="status" style={{ margin: "0 0 8px" }}><span className={`badge ${mailMsg.cls}`}>Email</span> {mailMsg.text}</p>}
        {freeTime.length === 0 ? <p className="muted">Không có lô hàng nhập nào đang tính thời gian miễn phí.</p> : (
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <thead><tr><th>Lô hàng</th><th>Giai đoạn</th><th>Ngày đến</th><th className="num">Free time</th><th className="num">Đã dùng</th><th>Hạn cuối</th><th>Trạng thái</th></tr></thead>
              <tbody>
                {freeTime.map((x) => (
                  <tr key={x.s.id}>
                    <td><Link href={`/shipments/${x.s.id}`}>{x.s.code}</Link><div className="small muted">{x.s.destination}</div></td>
                    <td className="small">{x.phase}</td>
                    <td className="small">{fmtDate(x.start)}{x.estimated && <div className="muted">(theo ETA)</div>}</td>
                    <td className="small num">{x.free} ngày{x.custom && <div className="muted">(theo ghi chú)</div>}</td>
                    <td className="small num">{x.used ?? "—"} ngày</td>
                    <td className="small">{fmtDate(x.deadline)}</td>
                    <td><span className={`badge ${x.level}`}>{x.left == null ? "—" : x.left < 0 ? `Quá hạn ${-x.left} ngày` : x.left === 0 ? "Hết hạn hôm nay" : `Còn ${x.left} ngày`}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(releaseDays.length > 0 || cycleDays.length > 0) && (
          <p className="small" style={{ marginTop: 8 }}>
            Thời gian giải phóng hàng TB (từ ngày đến tới khi thông quan, lấy hàng): <b>{releaseDays.length ? (releaseDays.reduce((a, b) => a + b, 0) / releaseDays.length).toFixed(1) + " ngày" : "—"}</b> ({releaseDays.length} lô)
            {" · "}Tổng thời gian dùng free time TB: <b>{cycleDays.length ? (cycleDays.reduce((a, b) => a + b, 0) / cycleDays.length).toFixed(1) + " ngày" : "—"}</b> ({cycleDays.length} lô đã xong)
            {overrun.length > 0 && <>{" · "}<span className="badge bad">{overrun.length} lô đã vượt free time</span></>}
          </p>
        )}
        <p className="small muted" style={{ marginTop: 8 }}>
          Free time mặc định ({DEFAULT_SETTINGS.freeSea} ngày biển, {DEFAULT_SETTINGS.freeAir} ngày kho hàng không) là số liệu giả định: số thật tùy hãng tàu, hợp đồng và cảng/kho.
          Đặt riêng cho từng lô bằng cách ghi “Free time: 14” vào Ghi chú. Ngày đến tính là ngày thứ nhất. Đánh dấu bước “Trả container rỗng” (biển) hoặc
          “Thông quan, nhận hàng” (hàng không) là xong để tắt cảnh báo; ngày hoàn thành từng bước sửa được trong trang lô hàng.
          {opt.emailAlerts && !mailConfigured() && <> <b>Lưu ý:</b> máy chủ chưa được cấu hình gửi email nên chưa gửi được thư nhắc.</>}
        </p>
      </div>

      <div className="card" style={{ marginTop: 16 }} id="congno">
        <h2 style={{ margin: 0 }}>Công nợ đến hạn</h2>
        <p className="small muted" style={{ margin: "4px 0 8px" }}>
          Còn phải trả: <b>{sumText(owe.PAYABLE)}</b> · Còn phải thu: <b>{sumText(owe.RECEIVABLE)}</b>.
          {" "}Danh sách dưới đây là các khoản chưa thanh toán đã quá hạn hoặc còn ≤ {opt.docWarnDays} ngày.
          {" "}{payDue.filter((x) => x.level === "bad").length > 0 && <span className="badge bad">{payDue.filter((x) => x.level === "bad").length} khoản quá hạn</span>}
        </p>
        {payDue.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>{payments.length ? "Không có khoản nào sắp đến hạn." : "Chưa có khoản công nợ nào. Thêm ở thẻ “Công nợ & thanh toán” trong trang chi tiết lô hàng."}</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <thead><tr><th>Lô hàng</th><th>Loại</th><th>Đối tượng / nội dung</th><th className="num">Số tiền</th><th>Hạn</th><th>Trạng thái</th></tr></thead>
              <tbody>
                {payDue.map((x) => (
                  <tr key={x.p.id}>
                    <td><Link href={`/shipments/${x.p.shipment.id}#congno`}>{x.p.shipment.code}</Link></td>
                    <td><span className={`badge ${x.p.kind === "PAYABLE" ? "exp" : "imp"}`}>{KIND_LABEL[x.p.kind]}</span></td>
                    <td className="small">{[x.p.party, x.p.description, x.p.method].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="num">{money(x.p.amount, x.p.currency)}</td>
                    <td className="small">{fmtDate(x.p.dueDate)}</td>
                    <td><span className={`badge ${x.level}`}>{x.text}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }} id="chungtu">
        <div className="page-head" style={{ marginBottom: 8, alignItems: "flex-start" }}>
          <div>
            <h2 style={{ margin: 0 }}>Chứng từ sắp hết hạn</h2>
            <p className="small muted" style={{ margin: "4px 0 0" }}>
              C/O, L/C, giấy phép, kiểm dịch… của các lô chưa hoàn tất, đã hết hạn hoặc còn ≤ {opt.docWarnDays} ngày.
              {" "}{docAlerts.filter((x) => x.level === "bad").length > 0 && <span className="badge bad">{docAlerts.filter((x) => x.level === "bad").length} đã hết hạn</span>}
            </p>
          </div>
          <form className="small" action={saveDocWarn} style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <label style={LBL}>Báo trước <input name="docWarnDays" type="number" min="0" max="180" defaultValue={opt.docWarnDays} style={{ width: 64, padding: "4px 6px" }} /> ngày <span className="muted">(áp dụng cả công nợ)</span></label>
            <button className="btn ghost sm" type="submit">Lưu</button>
          </form>
        </div>
        {docAlerts.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>Không có chứng từ nào sắp hết hạn. Nhập ngày hết hạn trong checklist chứng từ của từng lô để được cảnh báo.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <thead><tr><th>Lô hàng</th><th>Chứng từ</th><th>Ngày hết hạn</th><th>Trạng thái</th></tr></thead>
              <tbody>
                {docAlerts.map((x) => (
                  <tr key={x.d.id}>
                    <td><Link href={`/shipments/${x.s.id}`}>{x.s.code}</Link></td>
                    <td className="small">{x.d.name}</td>
                    <td className="small">{fmtDate(x.d.expiresAt)}</td>
                    <td><span className={`badge ${x.level}`}>{docExpiryText(x.left)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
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
