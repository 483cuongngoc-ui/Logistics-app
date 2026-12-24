import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { isOwnerAccount } from "@/lib/allow";
import { getSteps, progress, docName } from "@/lib/process";
import { getL } from "@/lib/i18n-server";
import { mkL, num, type Lang } from "@/lib/i18n";
import { logisticsCost } from "@/lib/calc";
import { usd, vnd, fmtDate, daysBetween } from "@/lib/format";
import { usdTable } from "@/lib/fx";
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
import { duePayments, outstanding, sumText, money, kindLabel, methodLabel, vndTotals } from "@/lib/payments";

function CostTable({ rows, lang }: { rows: GroupRow[]; lang: Lang }) {
  const top = rows.slice(0, 6);
  const L = mkL(lang);
  return (
    <table className="t">
      <thead><tr><th>{L("Nhóm", "Group")}</th><th>{L("Lô", "Qty")}</th><th className="num">{L("Chi phí", "Cost")}</th><th className="num">{L("% giá trị", "% value")}</th></tr></thead>
      <tbody>
        {top.map((g) => (
          <tr key={g.label}>
            <td className="small">{g.label}</td>
            <td className="small">{g.count}</td>
            <td className="small num">{usd(g.cost, lang)}</td>
            <td className="small num"><span className={`badge ${g.ratio > 10 ? "warn" : ""}`}>{num(g.ratio, lang, 1)}%</span></td>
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

const mailMsgs = (L: (vi: string, en: string) => string): Record<string, { cls: string; text: string }> => ({
  sent: { cls: "ok", text: L("Đã gửi email thử tới hộp thư của bạn. Nếu không thấy, hãy xem thư mục Spam.", "A test email was sent to your inbox. If you can't see it, check the Spam folder.") },
  none: { cls: "ok", text: L("Hiện không có lô nào sắp hết free time hay chứng từ sắp hết hạn nên không có gì để gửi.", "No shipment is near the end of free time and no document is expiring, so there is nothing to send.") },
  nocfg: { cls: "warn", text: L("Máy chủ chưa được cấu hình gửi email (SMTP).", "The server is not set up to send email (SMTP).") },
  error: { cls: "bad", text: L("Gửi email thất bại. Kiểm tra lại cấu hình SMTP (tài khoản, mật khẩu ứng dụng).", "Sending failed. Check the SMTP settings (account, app password).") },
});

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ mail?: string }> }) {
  const { L, lang } = await getL();
  const mailMsg = mailMsgs(L)[(await searchParams).mail ?? ""];
  const f1 = (n: number) => num(n, lang, 1);
  const days = (n: number | string) => L(`${n} ngày`, `${n} day(s)`);
  const email = await requireEmail();
  const owner = isOwnerAccount(email);
  // Chạy song song các truy vấn độc lập để trang mở nhanh hơn.
  const [opt, list, payments, coords, fxt] = await Promise.all([
    getSettings(email),
    prisma.shipment.findMany({ where: { userEmail: email }, include: { documents: { select: { id: true, name: true, received: true, expiresAt: true } } } }),
    prisma.payment.findMany({ where: { userEmail: email }, include: { shipment: { select: { id: true, code: true } } } }),
    customCoords(email),
    usdTable().catch(() => null),
  ]);

  if (list.length === 0) {
    return (
      <div className="card empty">
        <h1>{L("Chào mừng đến Logistics Hub", "Welcome to Logistics Hub")}</h1>
        <p className="muted">{L("Bạn chưa có lô hàng nào. Tạo lô hàng thật hoặc tải dữ liệu mẫu (giả định) để xem dashboard hoạt động.", "You have no shipments yet. Create a real one or load sample (fictional) data to see the dashboard at work.")}</p>
        {owner ? (
          <div className="inline" style={{ justifyContent: "center" }}>
            <Link className="btn" href="/shipments/new">{L("+ Tạo lô hàng", "+ New shipment")}</Link>
            <form action={createSampleData}><button className="btn ghost" type="submit">{L("Tải dữ liệu mẫu", "Load sample data")}</button></form>
          </div>
        ) : (
          <div className="inline" style={{ justifyContent: "center" }}>
            <Link className="btn" href="/shipments#chiase">{L("Xem lô hàng được chia sẻ với tôi", "See shipments shared with me")}</Link>
          </div>
        )}
      </div>
    );
  }

  const withP = list.map((s) => ({ s, p: progress(s.completedSteps, getSteps(s.direction, s.mode).length, lang) }));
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
    return { key: `${d.getUTCFullYear()}-${d.getUTCMonth()}`, label: `${L("T", "M")}${d.getUTCMonth() + 1}/${String(d.getUTCFullYear()).slice(2)}`, value: 0 };
  });
  for (const s of list) {
    if (!s.etd) continue;
    const m = months.find((x) => x.key === `${s.etd!.getUTCFullYear()}-${s.etd!.getUTCMonth()}`);
    if (m) m.value += logisticsCost(s);
  }
  const byMode = [
    { label: L("🚢 Biển", "🚢 Sea"), value: list.filter((s) => s.mode === "SEA").length },
    { label: L("✈️ Không", "✈️ Air"), value: list.filter((s) => s.mode === "AIR").length },
  ];
  const byDir = [
    { label: L("Nhập khẩu", "Import"), value: list.filter((s) => s.direction === "IMPORT").length },
    { label: L("Xuất khẩu", "Export"), value: list.filter((s) => s.direction === "EXPORT").length },
  ];
  const byRoute = groupCost(list, routeOf);
  const byPartner = groupCost(list, (s) => s.partner);
  const byIncoterm = groupCost(list, (s) => s.incoterm);
  const today = new Date();
  const upcoming = list
    .filter((s) => s.eta && !s.actualArrival && daysBetween(today, s.eta) >= -3 && daysBetween(today, s.eta) <= 14)
    .sort((a, b) => a.eta!.getTime() - b.eta!.getTime());
  const freeTime = freeTimeStatus(list, opt, today, lang);
  const docAlerts = docExpiryStatus(list, opt.docWarnDays, today);
  const payDue = duePayments(payments, opt.docWarnDays, today, lang);
  const owe = outstanding(payments);
  const oweVnd = vndTotals(payments, fxt);
  const overdue = freeTime.filter((x) => x.level === "bad").length;
  const nearDue = freeTime.filter((x) => x.level === "warn").length;
  // Thời gian giải phóng hàng (từ ngày đến tới khi thông quan, lấy hàng) và thời gian hoàn tất trả rỗng / nhận hàng
  const ftAll = list.map((s) => freeTimeOf(s, opt, today, lang)).filter((x) => x != null);
  const releaseDays = ftAll.map((x) => x.releaseDays).filter((n): n is number => n != null);
  const cycleDays = ftAll.filter((x) => x.finished && x.used != null).map((x) => x.used!);
  const overrun = ftAll.filter((x) => x.finished && x.left != null && x.left < 0);
  const geo = mapData(withP.map(({ s, p }) => ({ ...s, done: p.done >= p.total })), coords.map);

  return (
    <>
      <div className="page-head">
        <div><h1>Dashboard</h1><p className="muted">{L(`Tổng quan ${list.length} lô hàng`, `Overview of ${list.length} shipment(s)`)}{hasSample && L(" (có dữ liệu mẫu giả định)", " (includes fictional sample data)")}</p></div>
        <div className="inline">
          {hasSample && (
            <form action={deleteSampleData}><ConfirmButton className="btn ghost" message={L("Xóa toàn bộ dữ liệu mẫu?", "Delete all sample data?")}>{L("Xóa dữ liệu mẫu", "Delete sample data")}</ConfirmButton></form>
          )}
          {owner && <Link className="btn" href="/shipments/new">{L("+ Tạo lô hàng", "+ New shipment")}</Link>}
        </div>
      </div>

      <div className="grid g4">
        <div className="card kpi"><div className="l">{L("Tổng số lô hàng", "Total shipments")}</div><div className="v">{list.length}</div><div className="small muted">{L(`${done} hoàn tất · ${list.length - done} đang xử lý`, `${done} completed · ${list.length - done} in progress`)}</div></div>
        <div className="card kpi"><div className="l">{L("Tỷ lệ giao đúng hạn (OTD)", "On-time delivery (OTD)")}</div><div className="v">{arrived.length ? Math.round((onTime / arrived.length) * 100) + "%" : "—"}</div><div className="small muted">{L(`${onTime}/${arrived.length} lô đã đến có ETA`, `${onTime}/${arrived.length} arrived with an ETA`)}</div></div>
        <div className="card kpi"><div className="l">{L("Lead time trung bình", "Average lead time")}</div><div className="v">{leads.length ? days(f1(avg(leads))) : "—"}</div><div className="small muted">{L("Biển", "Sea")} {leadSea.length ? f1(avg(leadSea)) : "—"} · {L("Không", "Air")} {leadAir.length ? f1(avg(leadAir)) : "—"} {L("ngày", "days")}</div></div>
        <div className="card kpi"><div className="l">{L("Chi phí logistics / giá trị hàng", "Logistics cost / cargo value")}</div><div className="v">{totalVal ? f1((totalLog / totalVal) * 100) + "%" : "—"}</div><div className="small muted">{usd(totalLog, lang)} / {usd(totalVal, lang)}</div></div>
      </div>

      <div className="card" id="bando" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>{L("Bản đồ tuyến vận chuyển", "Route map")}</h2>
        <p className="small muted" style={{ marginTop: 0 }}>
          {L("Mỗi đường là một tuyến từ nơi đi tới nơi đến; đường càng đậm càng nhiều lô. Bấm vào điểm hoặc tuyến để xem lô hàng. Vị trí lấy theo mã cảng (UN/LOCODE, ví dụ VNCLI) hoặc mã sân bay (IATA, ví dụ SGN) ghi trong ngoặc ở ô Nơi đi / Nơi đến; tọa độ gần đúng.",
             "Each line is a route from origin to destination; thicker lines carry more shipments. Click a point or route to see its shipments. Locations come from the port code (UN/LOCODE, e.g. VNCLI) or airport code (IATA, e.g. SGN) written in brackets in Origin / Destination; coordinates are approximate.")}
        </p>
        <RouteMap items={geo.items} />
        {(geo.missing.length > 0 || coords.rows.length > 0) && (
          <details style={{ marginTop: 12 }} open={geo.missing.length > 0}>
            <summary className="small"><b>{L("Điểm chưa có tọa độ", "Places without coordinates")} ({geo.missing.length})</b>{coords.rows.length > 0 && L(` · tọa độ tự nhập (${coords.rows.length})`, ` · custom coordinates (${coords.rows.length})`)}</summary>
            {geo.missing.length > 0 && (
              <table className="t" style={{ marginTop: 8 }}>
                <thead><tr><th>{L("Nơi đi / nơi đến", "Origin / destination")}</th><th>{L("Lô", "Shipments")}</th><th>{L("Cách xử lý", "Fix")}</th></tr></thead>
                <tbody>
                  {geo.missing.map((m) => (
                    <tr key={m.code ?? m.text}>
                      <td className="small">{m.text}</td>
                      <td className="small">{m.shipments.slice(0, 5).join(", ")}{m.shipments.length > 5 && ` … (+${m.shipments.length - 5})`}</td>
                      <td className="small">
                        {m.code ? (
                          <form action={savePlaceCoord} className="inline" style={{ alignItems: "center", flexWrap: "wrap" }}>
                            <input type="hidden" name="code" value={m.code} />
                            <input name="lat" placeholder={L("Vĩ độ (VD 10.76)", "Latitude (e.g. 10.76)")} inputMode="decimal" required style={{ width: 130 }} />
                            <input name="lon" placeholder={L("Kinh độ (VD 106.79)", "Longitude (e.g. 106.79)")} inputMode="decimal" required style={{ width: 140 }} />
                            <button className="btn ghost sm" type="submit">{L("Lưu tọa độ", "Save")} {m.code}</button>
                          </form>
                        ) : (
                          <span className="muted">{L("Thiếu mã: sửa lô, ghi thêm mã trong ngoặc, ví dụ “Cát Lái (VNCLI)”.", "No code: edit the shipment and add the code in brackets, e.g. “Cat Lai (VNCLI)”.")}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {coords.rows.length > 0 && (
              <div className="small" style={{ marginTop: 8 }}>
                {L("Tọa độ tự nhập:", "Custom coordinates:")}{" "}
                {coords.rows.map((r) => (
                  <form key={r.code} action={deletePlaceCoord} style={{ display: "inline-flex", alignItems: "center", gap: 4, marginRight: 12 }}>
                    <input type="hidden" name="code" value={r.code} />
                    <span>{r.code} ({r.lat}, {r.lon})</span>
                    <button className="btn ghost sm" type="submit" title={L(`Xóa tọa độ ${r.code}`, `Delete ${r.code}`)}>×</button>
                  </form>
                ))}
              </div>
            )}
            <p className="small muted" style={{ marginBottom: 0 }}>{L("Tra tọa độ: mở Google Maps, nhấp chuột phải vào cảng/sân bay, chọn dòng số đầu tiên để chép “vĩ độ, kinh độ”.", "To find coordinates: open Google Maps, right-click the port/airport and click the first line of numbers to copy “latitude, longitude”.")}</p>
          </details>
        )}
      </div>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card"><h2>{L("Chi phí logistics theo tháng (theo ETD)", "Logistics cost by month (by ETD)")}</h2><Bars rows={months} fmt={(n) => usd(n, lang)} /></div>
        <div className="card">
          <h2>{L("Cơ cấu lô hàng", "Shipment mix")}</h2>
          <h3 className="muted small">{L("Theo phương thức", "By mode")}</h3>
          <Bars rows={byMode} fmt={(n) => L(`${n} lô`, `${n}`)} />
          <h3 className="muted small" style={{ marginTop: 14 }}>{L("Theo chiều hàng", "By direction")}</h3>
          <Bars rows={byDir} fmt={(n) => L(`${n} lô`, `${n}`)} />
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }} id="demdet">
        <div className="page-head" style={{ marginBottom: 8 }}>
          <div>
            <h2 style={{ margin: 0 }}>{L("Cảnh báo hạn DEM/DET và lưu kho", "DEM/DET and storage alerts")}</h2>
            <p className="small muted" style={{ margin: "4px 0 0" }}>
              {L("Lô hàng nhập đã đến nhưng chưa trả container rỗng (đường biển) hoặc chưa nhận hàng khỏi kho (hàng không).", "Import shipments that arrived but whose empty container is not returned (sea) or cargo not collected from the warehouse (air).")}
              {" "}{overdue > 0 && <span className="badge bad">{L(`${overdue} lô quá hạn`, `${overdue} overdue`)}</span>}{" "}{nearDue > 0 && <span className="badge warn">{L(`${nearDue} lô sắp hết hạn`, `${nearDue} due soon`)}</span>}
            </p>
          </div>
          <form className="small" action={saveSettings} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <label style={LBL}>{L("Free time biển", "Sea free time")} <input name="freeSea" type="number" min="0" max="90" defaultValue={opt.freeSea} style={{ width: 64, padding: "4px 6px" }} /> {L("ngày", "days")}</label>
            <label style={LBL}>{L("Kho hàng không", "Air warehouse")} <input name="freeAir" type="number" min="0" max="30" defaultValue={opt.freeAir} style={{ width: 56, padding: "4px 6px" }} /> {L("ngày", "days")}</label>
            <label style={LBL}>{L("Báo trước", "Warn")} <input name="warnDays" type="number" min="0" max="30" defaultValue={opt.warnDays} style={{ width: 56, padding: "4px 6px" }} /> {L("ngày", "days ahead")}</label>
            <label style={LBL}><input name="emailAlerts" type="checkbox" defaultChecked={opt.emailAlerts} style={{ width: "auto" }} /> {L("Email nhắc mỗi sáng", "Morning reminder email")}</label>
            <button className="btn ghost sm" type="submit">{L("Lưu cài đặt", "Save settings")}</button>
            {opt.emailAlerts && <button className="btn ghost sm" type="submit" formAction={sendTestAlert}>{L("Gửi email thử", "Send test email")}</button>}
          </form>
        </div>
        {mailMsg && <p className="small" role="status" style={{ margin: "0 0 8px" }}><span className={`badge ${mailMsg.cls}`}>Email</span> {mailMsg.text}</p>}
        {freeTime.length === 0 ? <p className="muted">{L("Không có lô hàng nhập nào đang tính thời gian miễn phí.", "No import shipment is currently using free time.")}</p> : (
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <thead><tr><th>{L("Lô hàng", "Shipment")}</th><th>{L("Giai đoạn", "Phase")}</th><th>{L("Ngày đến", "Arrival")}</th><th className="num">Free time</th><th className="num">{L("Đã dùng", "Used")}</th><th>{L("Hạn cuối", "Deadline")}</th><th>{L("Trạng thái", "Status")}</th></tr></thead>
              <tbody>
                {freeTime.map((x) => (
                  <tr key={x.s.id}>
                    <td><Link href={`/shipments/${x.s.id}`}>{x.s.code}</Link><div className="small muted">{x.s.destination}</div></td>
                    <td className="small">{x.phase}</td>
                    <td className="small">{fmtDate(x.start)}{x.estimated && <div className="muted">{L("(theo ETA)", "(by ETA)")}</div>}</td>
                    <td className="small num">{days(x.free)}{x.custom && <div className="muted">{L("(theo ghi chú)", "(from notes)")}</div>}</td>
                    <td className="small num">{x.used == null ? "—" : days(x.used)}</td>
                    <td className="small">{fmtDate(x.deadline)}</td>
                    <td><span className={`badge ${x.level}`}>{x.left == null ? "—" : x.left < 0 ? L(`Quá hạn ${-x.left} ngày`, `${-x.left} day(s) overdue`) : x.left === 0 ? L("Hết hạn hôm nay", "Due today") : L(`Còn ${x.left} ngày`, `${x.left} day(s) left`)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(releaseDays.length > 0 || cycleDays.length > 0) && (
          <p className="small" style={{ marginTop: 8 }}>
            {L("Thời gian giải phóng hàng TB (từ ngày đến tới khi thông quan, lấy hàng):", "Average release time (arrival to clearance and pickup):")} <b>{releaseDays.length ? days(f1(avg(releaseDays))) : "—"}</b> ({releaseDays.length})
            {" · "}{L("Tổng thời gian dùng free time TB:", "Average free time used:")} <b>{cycleDays.length ? days(f1(avg(cycleDays))) : "—"}</b> ({L(`${cycleDays.length} lô đã xong`, `${cycleDays.length} finished`)})
            {overrun.length > 0 && <>{" · "}<span className="badge bad">{L(`${overrun.length} lô đã vượt free time`, `${overrun.length} exceeded free time`)}</span></>}
          </p>
        )}
        <p className="small muted" style={{ marginTop: 8 }}>
          {L(`Free time mặc định (${DEFAULT_SETTINGS.freeSea} ngày biển, ${DEFAULT_SETTINGS.freeAir} ngày kho hàng không) là số liệu giả định: số thật tùy hãng tàu, hợp đồng và cảng/kho. Đặt riêng cho từng lô bằng cách ghi “Free time: 14” vào Ghi chú. Ngày đến tính là ngày thứ nhất. Đánh dấu bước “Trả container rỗng” (biển) hoặc “Thông quan, nhận hàng” (hàng không) là xong để tắt cảnh báo; ngày hoàn thành từng bước sửa được trong trang lô hàng.`,
             `Default free time (${DEFAULT_SETTINGS.freeSea} days sea, ${DEFAULT_SETTINGS.freeAir} days air warehouse) is an assumption: real values depend on the carrier, contract and port/warehouse. Set it per shipment by writing “Free time: 14” in Notes. The arrival day counts as day one. Mark the “Return empty container” (sea) or “Clear customs, collect cargo” (air) step done to stop the alert; step dates can be edited on the shipment page.`)}
          {opt.emailAlerts && !mailConfigured() && <> <b>{L("Lưu ý:", "Note:")}</b> {L("máy chủ chưa được cấu hình gửi email nên chưa gửi được thư nhắc.", "the server is not set up to send email, so reminders cannot be sent yet.")}</>}
        </p>
      </div>

      <div className="card" style={{ marginTop: 16 }} id="congno">
        <h2 style={{ margin: 0 }}>{L("Công nợ đến hạn", "Payments due")}</h2>
        <p className="small muted" style={{ margin: "4px 0 8px" }}>
          {L("Còn phải trả:", "Payable outstanding:")} <b>{sumText(owe.PAYABLE, lang)}</b>{Object.keys(owe.PAYABLE).some((c) => c !== "VND" && owe.PAYABLE[c]) && <> (≈ {vnd(oweVnd.PAYABLE.open, lang)})</>} · {L("Còn phải thu:", "Receivable outstanding:")} <b>{sumText(owe.RECEIVABLE, lang)}</b>{Object.keys(owe.RECEIVABLE).some((c) => c !== "VND" && owe.RECEIVABLE[c]) && <> (≈ {vnd(oweVnd.RECEIVABLE.open, lang)})</>}.
          {" "}{L("Số ≈ VND tạm tính theo tỷ giá hôm nay.", "≈ VND is at today's rate.")}
          {" "}{L(`Danh sách dưới đây là các khoản chưa thanh toán đã quá hạn hoặc còn ≤ ${opt.docWarnDays} ngày.`, `Below are unpaid items that are overdue or due within ${opt.docWarnDays} day(s).`)}
          {" "}{payDue.filter((x) => x.level === "bad").length > 0 && <span className="badge bad">{L(`${payDue.filter((x) => x.level === "bad").length} khoản quá hạn`, `${payDue.filter((x) => x.level === "bad").length} overdue`)}</span>}
        </p>
        {payDue.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>{payments.length ? L("Không có khoản nào sắp đến hạn.", "Nothing is due soon.") : L("Chưa có khoản công nợ nào. Thêm ở thẻ “Công nợ & thanh toán” trong trang chi tiết lô hàng.", "No payments yet. Add them in the “Payments” card on a shipment page.")}</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <thead><tr><th>{L("Lô hàng", "Shipment")}</th><th>{L("Loại", "Type")}</th><th>{L("Đối tượng / nội dung", "Party / description")}</th><th className="num">{L("Số tiền", "Amount")}</th><th>{L("Hạn", "Due")}</th><th>{L("Trạng thái", "Status")}</th></tr></thead>
              <tbody>
                {payDue.map((x) => (
                  <tr key={x.p.id}>
                    <td><Link href={`/shipments/${x.p.shipment.id}#congno`}>{x.p.shipment.code}</Link></td>
                    <td><span className={`badge ${x.p.kind === "PAYABLE" ? "exp" : "imp"}`}>{kindLabel(x.p.kind, lang)}</span></td>
                    <td className="small">{[x.p.party, x.p.description, x.p.method && methodLabel(x.p.method, lang)].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="num">{money(x.p.amount, x.p.currency, lang)}</td>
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
            <h2 style={{ margin: 0 }}>{L("Chứng từ sắp hết hạn", "Expiring documents")}</h2>
            <p className="small muted" style={{ margin: "4px 0 0" }}>
              {L(`C/O, L/C, giấy phép, kiểm dịch… của các lô chưa hoàn tất, đã hết hạn hoặc còn ≤ ${opt.docWarnDays} ngày.`, `C/O, L/C, licences, quarantine… of open shipments that expired or expire within ${opt.docWarnDays} day(s).`)}
              {" "}{docAlerts.filter((x) => x.level === "bad").length > 0 && <span className="badge bad">{L(`${docAlerts.filter((x) => x.level === "bad").length} đã hết hạn`, `${docAlerts.filter((x) => x.level === "bad").length} expired`)}</span>}
            </p>
          </div>
          <form className="small" action={saveDocWarn} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", maxWidth: "100%" }}>
            <label style={{ ...LBL, flexWrap: "wrap", whiteSpace: "normal" }}>{L("Báo trước", "Warn")} <input name="docWarnDays" type="number" min="0" max="180" defaultValue={opt.docWarnDays} style={{ width: 64, padding: "4px 6px" }} /> {L("ngày", "days ahead")} <span className="muted">{L("(áp dụng cả công nợ)", "(also for payments)")}</span></label>
            <button className="btn ghost sm" type="submit">{L("Lưu", "Save")}</button>
          </form>
        </div>
        {docAlerts.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>{L("Không có chứng từ nào sắp hết hạn. Nhập ngày hết hạn trong checklist chứng từ của từng lô để được cảnh báo.", "No documents expiring. Enter expiry dates in each shipment’s document checklist to get alerts.")}</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <thead><tr><th>{L("Lô hàng", "Shipment")}</th><th>{L("Chứng từ", "Document")}</th><th>{L("Ngày hết hạn", "Expires")}</th><th>{L("Trạng thái", "Status")}</th></tr></thead>
              <tbody>
                {docAlerts.map((x) => (
                  <tr key={x.d.id}>
                    <td><Link href={`/shipments/${x.s.id}`}>{x.s.code}</Link></td>
                    <td className="small">{docName(x.d.name, lang)}</td>
                    <td className="small">{fmtDate(x.d.expiresAt)}</td>
                    <td><span className={`badge ${x.level}`}>{docExpiryText(x.left, lang)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="page-head" style={{ marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>{L("Phân tích chi phí logistics", "Logistics cost analysis")}</h2>
          <a className="btn ghost" href="/api/export">{L("⬇ Xuất Excel", "⬇ Export Excel")}</a>
        </div>
        <p className="small muted">{L("Chi phí logistics = cước + bảo hiểm + chi phí khác. Tỷ lệ trên 10% giá trị hàng được đánh dấu vàng để xem lại.", "Logistics cost = freight + insurance + other costs. Ratios above 10% of cargo value are marked yellow for review.")}</p>
        <div className="grid g3">
          <div><h3 className="small muted">{L("Theo tuyến", "By route")}</h3><CostTable rows={byRoute} lang={lang} /></div>
          <div><h3 className="small muted">{L("Theo đối tác", "By partner")}</h3><CostTable rows={byPartner} lang={lang} /></div>
          <div><h3 className="small muted">{L("Theo Incoterm", "By Incoterm")}</h3><CostTable rows={byIncoterm} lang={lang} /></div>
        </div>
      </div>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>{L("Sắp đến (14 ngày tới)", "Arriving (next 14 days)")}</h2>
          {upcoming.length === 0 ? <p className="muted">{L("Không có lô hàng nào sắp đến.", "No shipments arriving soon.")}</p> : (
            <table className="t"><tbody>
              {upcoming.map((s) => {
                const d = daysBetween(today, s.eta!);
                return (
                  <tr key={s.id}>
                    <td><Link href={`/shipments/${s.id}`}>{s.code}</Link><div className="small muted">{s.destination}</div></td>
                    <td className="small">{fmtDate(s.eta)}</td>
                    <td><span className={`badge ${d < 0 ? "bad" : d <= 3 ? "warn" : ""}`}>{d < 0 ? L(`Quá ETA ${-d} ngày`, `${-d} day(s) past ETA`) : d === 0 ? L("Hôm nay", "Today") : L(`Còn ${d} ngày`, `in ${d} day(s)`)}</span></td>
                  </tr>
                );
              })}
            </tbody></table>
          )}
        </div>
        <div className="card">
          <h2>{L("Cần xử lý", "To do")}</h2>
          <p><span className="badge warn">{missingDocs}</span> {L("chứng từ chưa có trên tất cả lô hàng", "documents still missing across all shipments")}</p>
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
