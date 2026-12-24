import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { getSteps, progress, dirLabel, modeLabel, docName } from "@/lib/process";
import { fmtDate, usd, vnd, daysBetween, inputDate } from "@/lib/format";
import { logisticsCost } from "@/lib/calc";
import CostTable from "@/components/CostTable";
import ConfirmButton from "@/components/ConfirmButton";
import {
  toggleStep, setStepDate, toggleDocument, addDocument, removeDocument, deleteShipment, setDocExpiry, duplicateShipment,
  uploadAttachments, deleteAttachment, addPayment, togglePaid, markPaid, setPaymentRate, deletePayment, addEvent, deleteEvent, enableTracking, disableTracking,
  addShare, removeShare,
} from "../actions";
import { docExpiry, docExpiryText } from "@/lib/docexpiry";
import { readStepDates, todayISO } from "@/lib/steps";
import { freeTimeOf } from "@/lib/demdet";
import { getSettings } from "@/lib/settings";
import RouteMap from "@/components/RouteMap";
import { customCoords, mapData } from "@/lib/maproutes";
import FileUpload from "@/components/FileUpload";
import CopyButton from "@/components/CopyButton";
import { ACCEPT, MAX_FILE, USER_QUOTA, canInline, fmtSize } from "@/lib/files";
import { kindLabel, methodLabel, METHODS, CURRENCIES, paymentStatus, outstanding, money, sumText, paymentVnd, vndPerUnit, vndTotals } from "@/lib/payments";
import { usdTable } from "@/lib/fx";
import { roleOf, atLeast } from "@/lib/access";
import { auditLabel } from "@/lib/audit";
import { getL } from "@/lib/i18n-server";
import { num } from "@/lib/i18n";
import { carrierLinks, siteOrigin } from "@/lib/tracking";
import Extras from "./Extras";

type SP = { file?: string; share?: string; log?: string };

export default async function ShipmentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params;
  const sp = await searchParams;
  const fileMsg = sp.file ?? "";
  const email = await requireEmail();
  const { L, lang } = await getL();
  const r = await roleOf(id, email);
  if (!r) notFound();
  const canEdit = atLeast(r.role, "EDIT");
  const isOwner = r.role === "OWNER";
  // Chạy song song các truy vấn độc lập để trang mở nhanh hơn.
  const [s, agg, opt, coords, fxt] = await Promise.all([prisma.shipment.findUnique({
    where: { id },
    include: {
      documents: { orderBy: { sortOrder: "asc" } },
      attachments: { select: { id: true, name: true, size: true, createdAt: true }, orderBy: { createdAt: "desc" } },
      payments: { orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }] },
      events: { orderBy: [{ at: "desc" }, { createdAt: "desc" }] },
      shares: { orderBy: { createdAt: "asc" } },
      audits: { orderBy: { createdAt: "desc" }, take: sp.log === "all" ? 500 : 15 },
      _count: { select: { audits: true } },
    },
  }), prisma.attachment.aggregate({ where: { userEmail: r.owner }, _sum: { size: true } }), getSettings(email), customCoords(r.owner), usdTable().catch(() => null)]);
  if (!s) notFound();
  const owner = r.owner;
  const usedBytes = agg._sum.size ?? 0;
  const owe = outstanding(s.payments);
  const oweVnd = vndTotals(s.payments, fxt);
  const rateTxt = (r: number) => num(r, lang, 0, r < 100 ? 2 : 0);

  const FILE_MSG: Record<string, { cls: string; text: string }> = {
    "chon-file": { cls: "warn", text: L("Hãy chọn ít nhất một file.", "Choose at least one file.") },
    "qua-lon": { cls: "bad", text: L(`Có file vượt ${fmtSize(MAX_FILE)}. Hãy nén PDF hoặc scan ở độ phân giải thấp hơn.`, `A file exceeds ${fmtSize(MAX_FILE)}. Compress the PDF or scan at a lower resolution.`) },
    "het-dung-luong": { cls: "bad", text: L(`Đã dùng hết dung lượng ${fmtSize(USER_QUOTA)} của chủ lô. Hãy xóa bớt file cũ.`, `The owner's ${fmtSize(USER_QUOTA)} storage is full. Delete some old files.`) },
    "qua-nhieu": { cls: "bad", text: L("Mỗi lô tối đa 30 file.", "Up to 30 files per shipment.") },
    "sai-dinh-dang": { cls: "bad", text: L("Chỉ nhận PDF, PNG, JPG, WEBP, XLSX, DOCX, và nội dung phải đúng với đuôi file.", "Only PDF, PNG, JPG, WEBP, XLSX and DOCX files whose content matches the extension.") },
  };
  const fm = fileMsg.startsWith("ok-") ? { cls: "ok", text: L(`Đã tải lên ${fileMsg.slice(3)} file.`, `Uploaded ${fileMsg.slice(3)} file(s).`) } : FILE_MSG[fileMsg];
  const SHARE_MSG: Record<string, { cls: string; text: string }> = {
    ok: { cls: "ok", text: L("Đã lưu chia sẻ. Người được mời đăng nhập bằng đúng email này sẽ thấy lô trong mục “Được chia sẻ với tôi”.", "Sharing saved. The invitee will see the shipment under “Shared with me” after signing in with that email.") },
    email: { cls: "bad", text: L("Email không hợp lệ.", "Invalid email address.") },
    self: { cls: "warn", text: L("Đây là email của chính bạn.", "That is your own email.") },
    max: { cls: "bad", text: L("Mỗi lô chia sẻ tối đa 20 người.", "A shipment can be shared with at most 20 people.") },
  };
  const shareMsg = SHARE_MSG[sp.share ?? ""];

  const steps = getSteps(s.direction, s.mode, lang);
  const p = progress(s.completedSteps, steps.length, lang);
  const got = s.documents.filter((d) => d.received).length;
  const dates = readStepDates(s.stepDates);
  const ft = freeTimeOf(s, opt, new Date(), lang);
  const geo = mapData([{ ...s, done: p.done >= p.total }], coords.map);
  let arrival: { text: string; cls: string } | null = null;
  if (s.actualArrival && s.eta) {
    const late = daysBetween(s.eta, s.actualArrival);
    arrival = late <= 0 ? { text: L("Đúng hạn", "On time"), cls: "ok" } : { text: L(`Trễ ${late} ngày`, `${late} day(s) late`), cls: "bad" };
  }
  const trackUrl = s.shareToken ? `${await siteOrigin()}/track/${s.shareToken}` : "";
  const qr = trackUrl ? await QRCode.toDataURL(trackUrl, { margin: 1, width: 160 }) : "";
  const ext = carrierLinks(s);
  const sea = s.mode === "SEA";

  return (
    <>
      <div className="page-head">
        <div>
          <div className="small"><Link href="/shipments">← {L("Lô hàng", "Shipments")}</Link></div>
          <h1>{s.code} {s.isSample && <span className="badge warn">{L("Dữ liệu mẫu", "Sample data")}</span>}</h1>
          <div>
            <span className={`badge ${s.direction === "IMPORT" ? "imp" : "exp"}`}>{dirLabel(s.direction, lang)}</span>{" "}
            <span className="small">{sea ? "🚢" : "✈️"} {modeLabel(s.mode, lang)} · {s.incoterm} · {s.origin || "—"} → {s.destination || "—"}</span>
            {!isOwner && <> <span className="badge">{r.role === "EDIT" ? L("Được chia sẻ: sửa", "Shared: can edit") : L("Được chia sẻ: chỉ xem", "Shared: view only")} · {owner}</span></>}
          </div>
        </div>
        <div className="inline">
          {canEdit && <Link className="btn ghost" href={`/shipments/${s.id}/edit`}>{L("Sửa", "Edit")}</Link>}
          <form action={duplicateShipment.bind(null, s.id)}>
            <button className="btn ghost" title={L("Tạo lô mới cùng tuyến, đối tác, chi phí; bỏ ngày, tiến độ và số B/L", "Create a new shipment with the same route, partner and costs; dates, progress and B/L are cleared")}>{L("Nhân bản", "Duplicate")}</button>
          </form>
          {isOwner && (
            <form action={deleteShipment.bind(null, s.id)}>
              <ConfirmButton className="btn danger" message={L(`Xóa lô hàng ${s.code}?`, `Delete shipment ${s.code}?`)}>{L("Xóa", "Delete")}</ConfirmButton>
            </form>
          )}
        </div>
      </div>

      <nav className="jump" aria-label={L("Đi tới mục", "Jump to section")}>
        {[["quytrinh", L("Quy trình", "Process")], ["chungtu", L("In chứng từ", "Documents")], ["donghang", L("Dòng hàng", "Cargo")], ["thanhtoan", L("Thanh toán / L/C", "Payment / L/C")], ["laiLo", L("Lãi/lỗ", "P&L")], ["congno", L("Công nợ", "Payments")], ["hanhtrinh", L("Hành trình", "Tracking")], ["tep", L("File", "Files")], ["nhatky", L("Nhật ký", "History")]].map(([id, t]) => <a key={id} href={`#${id}`}>{t}</a>)}
      </nav>

      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="card kpi"><div className="l">{L("Tiến độ", "Progress")}</div><div className="v">{p.pct}%</div><div className="small muted">{p.label} · {p.done}/{p.total} {L("bước", "steps")}</div></div>
        <div className="card kpi"><div className="l">{L("Chứng từ đã có", "Documents received")}</div><div className="v">{got}/{s.documents.length}</div></div>
        <div className="card kpi"><div className="l">ETD → ETA</div><div className="v" style={{ fontSize: 18 }}>{fmtDate(s.etd)} → {fmtDate(s.eta)}</div>{arrival && <span className={`badge ${arrival.cls}`}>{arrival.text} ({fmtDate(s.actualArrival)})</span>}</div>
        <div className="card kpi"><div className="l">{L("Chi phí logistics", "Logistics cost")}</div><div className="v">{usd(logisticsCost(s), lang)}</div><div className="small muted">{L("Cước + bảo hiểm + chi phí khác", "Freight + insurance + other costs")}</div></div>
      </div>

      <div className="grid g2">
        <div className="card" id="quytrinh">
          <h2>{L(`Quy trình ${dirLabel(s.direction).toLowerCase()} – ${modeLabel(s.mode).toLowerCase()}`, `${dirLabel(s.direction, lang)} process – ${modeLabel(s.mode, lang).toLowerCase()}`)}</h2>
          {canEdit && <p className="small muted">{L("Bấm vào một bước để đánh dấu hoàn thành; ngày hoàn thành tự ghi là hôm nay và sửa được ngay bên dưới bước.", "Click a step to mark it done; today's date is recorded and can be changed below the step.")}</p>}
          <ol className="steps">
            {steps.map((t, i) => {
              const done = s.completedSteps.includes(i + 1);
              const inner = <><span className="n">{done ? "✓" : i + 1}</span><span className="txt">{t}</span></>;
              return (
                <li key={i}>
                  {canEdit ? (
                    <form action={toggleStep.bind(null, s.id, i + 1)}>
                      <button className={`step ${done ? "done" : ""}`} type="submit">{inner}</button>
                    </form>
                  ) : (
                    <div className={`step ${done ? "done" : ""}`}>{inner}</div>
                  )}
                  {done && canEdit && (
                    <form action={setStepDate.bind(null, s.id, i + 1)} className="stepdate">
                      <span className="small muted">{L("Hoàn thành ngày", "Completed on")}</span>
                      <input type="date" name="date" defaultValue={dates[String(i + 1)] ?? ""} aria-label={L(`Ngày hoàn thành bước ${i + 1}`, `Completion date of step ${i + 1}`)} />
                      <button className="btn ghost sm" type="submit">{L("Lưu ngày", "Save date")}</button>
                    </form>
                  )}
                  {done && !canEdit && dates[String(i + 1)] && <div className="small muted stepdate">{L("Hoàn thành ngày", "Completed on")} {fmtDate(new Date(dates[String(i + 1)] + "T00:00:00Z"))}</div>}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="grid" style={{ alignContent: "start" }}>
          <div className="card">
            <h2>{L("Checklist chứng từ", "Document checklist")}</h2>
            <ul className="docs">
              {s.documents.map((d) => {
                const ex = docExpiry(d.expiresAt, opt.docWarnDays);
                const label = <><span className="box">{d.received ? "✓" : ""}</span>{docName(d.name, lang)}</>;
                return (
                  <li key={d.id}>
                    {canEdit ? (
                      <>
                        <form action={toggleDocument.bind(null, s.id, d.id)} style={{ flex: 1 }}>
                          <button className={`doc ${d.received ? "on" : ""}`} type="submit">{label}</button>
                        </form>
                        <form action={removeDocument.bind(null, s.id, d.id)}>
                          <ConfirmButton className="x" message={L(`Xóa "${d.name}" khỏi checklist?`, `Remove "${docName(d.name, lang)}" from the checklist?`)}>×</ConfirmButton>
                        </form>
                        <form action={setDocExpiry.bind(null, s.id, d.id)} className="docexp">
                          <label>{L("Hết hạn", "Expires")}
                            <input type="date" name="expiresAt" defaultValue={inputDate(d.expiresAt)} aria-label={L(`Ngày hết hạn ${d.name}`, `Expiry date of ${docName(d.name, lang)}`)} />
                          </label>
                          <button className="btn ghost sm" type="submit">{L("Lưu", "Save")}</button>
                          {ex && <span className={`badge ${ex.level}`}>{docExpiryText(ex.left, lang)}</span>}
                        </form>
                      </>
                    ) : (
                      <div className={`doc ${d.received ? "on" : ""}`} style={{ flex: 1 }}>
                        {label}
                        {d.expiresAt && <span className="small muted"> · {L("hết hạn", "expires")} {fmtDate(d.expiresAt)}</span>}
                        {ex && <> <span className={`badge ${ex.level}`}>{docExpiryText(ex.left, lang)}</span></>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {canEdit && (
              <>
                <p className="small muted" style={{ margin: "8px 0 0" }}>
                  {L("Nhập ngày hết hạn cho chứng từ có thời hạn hiệu lực (C/O, L/C, giấy phép, kiểm dịch…) theo ngày ghi trên chứng từ. Web sẽ cảnh báo trước ", "Enter the expiry date for time-limited documents (C/O, L/C, licences, phytosanitary…) as printed on the document. You will be warned ")}
                  {opt.docWarnDays} {L("ngày.", "day(s) ahead.")}
                </p>
                <form action={addDocument.bind(null, s.id)} className="inline" style={{ marginTop: 12 }}>
                  <input name="name" placeholder={L("Thêm chứng từ (VD: Giấy chứng nhận kiểm dịch)", "Add a document (e.g. Phytosanitary certificate)")} required />
                  <button className="btn ghost" type="submit">{L("Thêm", "Add")}</button>
                </form>
              </>
            )}
          </div>

          {ft && (
            <div className="card">
              <h2>{sea ? L("Free time DEM/DET", "DEM/DET free time") : L("Lưu kho hàng không", "Air cargo storage")}</h2>
              <table className="t"><tbody>
                <tr><td>{L("Ngày đến", "Arrival")}{ft.estimated && L(" (theo ETA)", " (by ETA)")}</td><td className="num">{fmtDate(ft.start)}</td></tr>
                <tr><td>Free time{ft.custom && L(" (theo ghi chú)", " (from notes)")}</td><td className="num">{ft.free} {L("ngày · hạn", "days · until")} {fmtDate(ft.deadline)}</td></tr>
                {ft.releaseDays != null && <tr><td>{L("Giải phóng hàng sau", "Released after")}</td><td className="num">{ft.releaseDays} {L("ngày", "days")} ({fmtDate(ft.releasedAt)})</td></tr>}
                <tr><td>{L("Giai đoạn", "Stage")}</td><td className="num">{ft.phase}</td></tr>
                <tr className="total"><td>{L("Đã dùng", "Used")}</td><td className="num">
                  {ft.used == null ? L("Chưa ghi ngày hoàn thành", "No completion date recorded") : <>{ft.used} {L("ngày", "days")}{" "}
                    <span className={`badge ${ft.level}`}>{ft.left! < 0 ? L(`Vượt ${-ft.left!} ngày`, `${-ft.left!} day(s) over`) : ft.finished ? L("Trong hạn", "Within free time") : ft.left === 0 ? L("Hết hạn hôm nay", "Ends today") : L(`Còn ${ft.left} ngày`, `${ft.left} day(s) left`)}</span></>}
                </td></tr>
              </tbody></table>
              {ft.left != null && ft.left < 0 && <p className="small muted">{L("Số ngày vượt × đơn giá DEM/DET trong biểu phí hãng tàu (hoặc phí lưu kho) = chi phí phát sinh; nên cộng vào “Chi phí khác”.", "Days over × the DEM/DET (or storage) tariff of the carrier = extra cost; add it to “Other costs”.")}</p>}
            </div>
          )}

          <div className="card">
            <h2>{L("Thông tin lô hàng", "Shipment details")}</h2>
            <dl className="dl">
              <dt>{L("Đối tác", "Partner")}</dt><dd>{s.partner || "—"}</dd>
              <dt>{L("Hàng hóa", "Cargo")}</dt><dd>{s.cargo || "—"}</dd>
              <dt>{L("Mã HS", "HS code")}</dt><dd>{s.hsCode || "—"}</dd>
              <dt>{L("Container / trọng lượng", "Containers / weight")}</dt><dd>{s.equipment || "—"}</dd>
              <dt>{L("Hãng vận chuyển", "Carrier")}</dt><dd>{s.carrier || "—"}</dd>
              <dt>{sea ? L("Tàu / chuyến", "Vessel / voyage") : L("Chuyến bay", "Flight")}</dt><dd>{s.voyage || "—"}</dd>
              <dt>{sea ? L("Số B/L", "B/L no.") : L("Số AWB", "AWB no.")}</dt><dd>{s.blNo || "—"}</dd>
              <dt>Booking</dt><dd>{s.bookingNo || "—"}</dd>
              {sea && <><dt>{L("Số container", "Containers")}</dt><dd style={{ wordBreak: "break-word" }}>{s.containerNos || "—"}</dd></>}
              <dt>{L("Ghi chú", "Notes")}</dt><dd style={{ whiteSpace: "pre-wrap" }}>{s.notes || "—"}</dd>
            </dl>
          </div>

          <div className="card">
            <h2>{L("Tuyến vận chuyển", "Route")}</h2>
            {geo.items.length > 0 ? (
              <RouteMap items={geo.items} height={260} filters={false} />
            ) : (
              <p className="small muted" style={{ margin: 0 }}>
                {L("Chưa vẽ được bản đồ: chưa xác định được tọa độ của ", "Cannot draw the map: no coordinates for ")}
                {geo.missing.map((m) => m.text).join(", ") || L("nơi đi / nơi đến", "origin / destination")}.{" "}
                {L("Hãy ghi mã cảng hoặc sân bay trong ngoặc, ví dụ “Cát Lái (VNCLI)”, “Nội Bài (HAN)”, hoặc nhập tọa độ ở thẻ ", "Put the port or airport code in brackets, e.g. “Cat Lai (VNCLI)”, “Noi Bai (HAN)”, or enter coordinates in the ")}
                <Link href="/dashboard#bando">{L("Bản đồ tuyến", "Route map")}</Link>{L(" trên Dashboard.", " card on the Dashboard.")}
              </p>
            )}
            <p className="small" style={{ margin: "10px 0 0" }}>
              <Link href={`/calculator?${new URLSearchParams({ mode: s.mode, from: s.origin, to: s.destination, dir: s.direction, ...(s.etd ? { etd: s.etd.toISOString().slice(0, 10) } : {}) }).toString()}#eta`}>
                ⏱ {L("Ước tính thời gian giao hàng cho tuyến này", "Estimate delivery time for this route")}
              </Link>
            </p>
          </div>
        </div>
      </div>

      <div className="grid g2" style={{ marginTop: 16, alignItems: "start" }}>
        <div className="card" id="hanhtrinh">
          <h2>{L("Hành trình", "Tracking events")}</h2>
          <p className="small muted" style={{ marginTop: 0 }}>
            {L("Ghi các mốc vận chuyển (tàu chạy, chuyển tải, hàng đến, giao hàng…). Các mốc này hiện trên link theo dõi gửi khách.", "Record milestones (departed, transshipment, arrived, delivered…). They appear on the customer tracking link.")}
          </p>
          {s.events.length === 0 ? <p className="muted small">{L("Chưa có sự kiện nào.", "No events yet.")}</p> : (
            <ul className="timeline">
              {s.events.map((e) => (
                <li key={e.id}>
                  <div><b>{fmtDate(e.at)}</b>{e.location && <span className="muted"> · {e.location}</span>}</div>
                  <div className="inline" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
                    <span>{e.description}</span>
                    {canEdit && <form action={deleteEvent.bind(null, s.id, e.id)}><ConfirmButton className="x" message={L("Xóa sự kiện này?", "Delete this event?")}>×</ConfirmButton></form>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {canEdit && (
            <form action={addEvent.bind(null, s.id)} className="payform" style={{ marginTop: 12 }}>
              <input type="date" name="at" required defaultValue={new Date().toISOString().slice(0, 10)} aria-label={L("Ngày", "Date")} />
              <input name="location" placeholder={L("Địa điểm (VD: Singapore)", "Location (e.g. Singapore)")} aria-label={L("Địa điểm", "Location")} />
              <input name="description" required placeholder={L("Sự kiện (VD: Chuyển tải sang tàu ABC)", "Event (e.g. Transshipped to vessel ABC)")} aria-label={L("Sự kiện", "Event")} />
              <button className="btn ghost" type="submit">{L("Thêm", "Add")}</button>
            </form>
          )}
          <div className="small" style={{ marginTop: 12 }}>
            <b>{L("Tra cứu trên trang bên ngoài", "Look up on an external site")}:</b>{" "}
            {ext.no ? <><code>{ext.no}</code> <CopyButton text={ext.no} /></> : <span className="muted">{L("chưa có số container / B/L / AWB", "no container / B/L / AWB number yet")}</span>}
            <div style={{ marginTop: 4 }}>
              {ext.links.map((x) => <a key={x.url} href={x.url} target="_blank" rel="noopener noreferrer" style={{ marginRight: 12 }}>{x.label} ↗</a>)}
            </div>
            <p className="muted" style={{ margin: "4px 0 0" }}>{L("Web không tự lấy dữ liệu từ hãng tàu (cần tài khoản API trả phí); sao chép số, mở trang tra cứu và ghi kết quả vào Hành trình.", "The app does not pull carrier data automatically (that needs a paid API account); copy the number, open the tracking site and record the result above.")}</p>
          </div>
        </div>

        <div className="grid" style={{ alignContent: "start" }}>
          <div className="card" id="theodoi">
            <h2>{L("Link theo dõi cho khách hàng", "Customer tracking link")}</h2>
            {trackUrl ? (
              <>
                <p className="small muted" style={{ marginTop: 0 }}>
                  {L("Ai có link này đều xem được: tuyến, ETD/ETA, số B/L/container, tiến độ và hành trình. Không hiện giá trị, chi phí, công nợ, ghi chú hay file. Khách cũng có thể tự tra bằng số B/L/AWB/container tại trang ", "Anyone with this link can see the route, ETD/ETA, B/L/container numbers, progress and tracking events. Values, costs, payments, notes and files are never shown. Customers can also search by B/L/AWB/container number at ")}
                  <a href="/track" target="_blank" rel="noopener">/track</a>.
                </p>
                <div className="inline" style={{ alignItems: "flex-start", flexWrap: "wrap" }}>
                  <img src={qr} alt={L("Mã QR link theo dõi", "Tracking link QR code")} width={120} height={120} style={{ border: "1px solid var(--line)", borderRadius: 8 }} />
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <input readOnly value={trackUrl} aria-label={L("Link theo dõi", "Tracking link")} style={{ width: "100%" }} />
                    <div className="inline" style={{ marginTop: 8 }}>
                      <CopyButton text={trackUrl} label={L("Sao chép link", "Copy link")} />
                      <a className="btn ghost sm" href={trackUrl} target="_blank" rel="noopener">{L("Mở thử", "Open")}</a>
                      {isOwner && (
                        <>
                          <form action={enableTracking.bind(null, s.id)}><ConfirmButton className="btn ghost sm" message={L("Tạo link mới? Link cũ sẽ không dùng được nữa.", "Create a new link? The old one will stop working.")}>{L("Đổi link", "New link")}</ConfirmButton></form>
                          <form action={disableTracking.bind(null, s.id)}><button className="btn danger sm" type="submit">{L("Tắt link", "Disable")}</button></form>
                        </>
                      )}
                    </div>
                    <p className="small muted" style={{ marginBottom: 0 }}>{L("In mã QR lên Arrival Notice / báo giá để khách quét.", "Print the QR code on arrival notices or quotations for customers to scan.")}</p>
                  </div>
                </div>
              </>
            ) : (
              <>
                <p className="small muted" style={{ marginTop: 0 }}>{L("Tạo link chỉ-xem để gửi khách theo dõi tiến độ lô hàng mà không cần đăng nhập. Khi đã bật, khách cũng tự tra cứu được bằng số B/L/AWB/container.", "Create a view-only link so customers can follow the shipment without signing in. Once enabled, customers can also search by B/L/AWB/container number.")}</p>
                {isOwner ? (
                  <form action={enableTracking.bind(null, s.id)}><button className="btn" type="submit">{L("Bật link theo dõi", "Enable tracking link")}</button></form>
                ) : <p className="small muted">{L("Chỉ chủ lô bật được link.", "Only the owner can enable the link.")}</p>}
              </>
            )}
          </div>

          <div className="card" id="chiase">
            <h2>{L("Chia sẻ với đồng nghiệp", "Share with colleagues")}</h2>
            {shareMsg && <p><span className={`badge ${shareMsg.cls}`}>{shareMsg.text}</span></p>}
            <p className="small muted" style={{ marginTop: 0 }}>
              {L("Người được chia sẻ đăng nhập bằng Google với đúng email đó. Quyền “Sửa”: cập nhật tiến độ, chứng từ, công nợ, file, hành trình. Chỉ chủ lô xóa lô, chia sẻ và bật link khách.", "Invitees sign in with Google using that email. “Edit” can update progress, documents, payments, files and events. Only the owner can delete, share and enable the customer link.")}
            </p>
            <table className="t"><tbody>
              <tr><td className="small">{owner}</td><td><span className="badge ok">{L("Chủ lô", "Owner")}</span></td><td></td></tr>
              {s.shares.map((x) => (
                <tr key={x.id}>
                  <td className="small">{x.email}</td>
                  <td><span className="badge">{x.role === "EDIT" ? L("Sửa", "Edit") : L("Xem", "View")}</span></td>
                  <td>{(isOwner || x.email === email) && (
                    <form action={removeShare.bind(null, s.id, x.id)}>
                      <ConfirmButton className="x" message={x.email === email ? L("Rời khỏi lô này?", "Leave this shipment?") : L(`Ngừng chia sẻ với ${x.email}?`, `Stop sharing with ${x.email}?`)}>×</ConfirmButton>
                    </form>
                  )}</td>
                </tr>
              ))}
            </tbody></table>
            {isOwner && (
              <form action={addShare.bind(null, s.id)} className="payform" style={{ marginTop: 12 }}>
                <input type="email" name="email" required placeholder={L("Email đồng nghiệp", "Colleague's email")} aria-label="Email" />
                <select name="role" aria-label={L("Quyền", "Role")} defaultValue="VIEW">
                  <option value="VIEW">{L("Chỉ xem", "View only")}</option>
                  <option value="EDIT">{L("Được sửa", "Can edit")}</option>
                </select>
                <button className="btn ghost" type="submit">{L("Chia sẻ", "Share")}</button>
              </form>
            )}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>{s.direction === "IMPORT" ? L("Thuế và chi phí nhập khẩu (ước tính)", "Import duties and costs (estimate)") : L("Chi phí lô hàng xuất khẩu", "Export shipment costs")}</h2>
        {s.direction === "IMPORT" ? (
          <CostTable input={s} exchangeRate={s.exchangeRate} lang={lang} />
        ) : (
          <table className="t">
            <tbody>
              <tr><td>{L(`Giá trị hóa đơn (${s.incoterm})`, `Invoice value (${s.incoterm})`)}</td><td className="num">{usd(s.invoiceValue, lang)}</td></tr>
              <tr><td>{L("Cước vận tải quốc tế", "International freight")}</td><td className="num">{usd(s.freight, lang)}</td></tr>
              <tr><td>{L("Phí bảo hiểm", "Insurance")}</td><td className="num">{usd(s.insurance, lang)}</td></tr>
              <tr><td>{L("Chi phí khác", "Other costs")}</td><td className="num">{usd(s.otherCosts, lang)}</td></tr>
              <tr className="total"><td>{L("Tổng chi phí logistics", "Total logistics cost")}</td><td className="num">{usd(logisticsCost(s), lang)}</td></tr>
              <tr><td>{L("Chi phí logistics / giá trị hàng", "Logistics cost / cargo value")}</td><td className="num">{s.invoiceValue ? num((logisticsCost(s) / s.invoiceValue) * 100, lang, 1) + "%" : "—"}</td></tr>
            </tbody>
          </table>
        )}
      </div>

      <Extras s={s} owner={owner} canEdit={canEdit} lang={lang} fxt={fxt} />

      <div className="card" style={{ marginTop: 16 }} id="congno">
        <h2>{L("Công nợ & thanh toán", "Payables & receivables")}</h2>
        <p className="small muted" style={{ marginTop: 0 }}>
          {L("Theo dõi các khoản phải trả (cước, local charges, thuế, phí forwarder…) và phải thu (tiền hàng theo T/T, L/C…) của lô này. Khoản quá hạn hoặc còn ≤ ", "Track payables (freight, local charges, duties, forwarder fees…) and receivables (sales proceeds by T/T, L/C…) for this shipment. Items overdue or due within ")}
          {opt.docWarnDays} {L("ngày sẽ hiện trên Dashboard và trong email nhắc.", "day(s) appear on the Dashboard and in reminder emails.")}
        </p>
        {s.payments.length > 0 && (
          <p className="small muted">
            {L("Quy đổi VND: khi bấm “Đã thanh toán”, app chốt tỷ giá của ngày đó (nhập tỷ giá ngân hàng nếu có; để trống thì lấy tỷ giá tham khảo hiện tại). Khoản chưa thanh toán được tạm tính theo tỷ giá hôm nay nên con số sẽ thay đổi theo ngày.",
              "VND conversion: when you click “Mark paid”, the app locks that day's rate (enter your bank's rate if you have it; blank = current reference rate). Unpaid items are estimated at today's rate, so their VND value changes daily.")}
            {fxt ? L(` Nguồn tỷ giá tham khảo: ${fxt.source}${fxt.stale ? " (đang dùng số cũ)" : ""}.`, ` Reference rates: ${fxt.source}${fxt.stale ? " (using older data)" : ""}.`) : L(" Hiện chưa lấy được tỷ giá tham khảo.", " Reference rates are unavailable right now.")}
          </p>
        )}
        {s.payments.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <thead><tr><th>{L("Loại", "Type")}</th><th>{L("Đối tượng", "Party")}</th><th>{L("Nội dung", "Description")}</th><th>{L("Phương thức", "Method")}</th><th className="num">{L("Số tiền", "Amount")}</th><th className="num">{L("Quy đổi VND", "In VND")}</th><th>{L("Hạn", "Due")}</th><th>{L("Trạng thái", "Status")}</th><th></th></tr></thead>
              <tbody>
                {s.payments.map((x) => {
                  const st = paymentStatus(x, opt.docWarnDays, new Date(), lang);
                  const cv = paymentVnd(x, fxt);
                  const live = x.currency !== "VND" ? vndPerUnit(x.currency, fxt) : null;
                  return (
                    <tr key={x.id}>
                      <td><span className={`badge ${x.kind === "PAYABLE" ? "exp" : "imp"}`}>{kindLabel(x.kind, lang)}</span></td>
                      <td className="small">{x.party || "—"}</td>
                      <td className="small">{x.description || "—"}</td>
                      <td className="small">{methodLabel(x.method, lang) || "—"}</td>
                      <td className="num">{money(x.amount, x.currency, lang)}</td>
                      <td className="num">
                        {cv.vnd == null ? <span className="small muted">{L("chưa có tỷ giá", "no rate")}</span> : <>{cv.basis === "live" ? "≈ " : ""}{vnd(cv.vnd, lang)}</>}
                        {cv.basis === "locked" && <div className="small muted">{L("TG", "Rate")} {rateTxt(cv.rate!)} · {x.rateSource === "MANUAL" ? L("nhập tay", "manual") : L(`tự động${x.rateAt ? " " + fmtDate(x.rateAt) : ""}`, `auto${x.rateAt ? " " + fmtDate(x.rateAt) : ""}`)}</div>}
                        {cv.basis === "live" && <div className="small muted">{x.paidAt ? L("TT chưa chốt tỷ giá – tạm tính hôm nay", "Paid, rate not locked – today's rate") : L("tạm tính tỷ giá hôm nay", "at today's rate")} {rateTxt(cv.rate!)}</div>}
                      </td>
                      <td className="small">{fmtDate(x.dueDate)}</td>
                      <td><span className={`badge ${st.level === "paid" ? "ok" : st.level}`}>{x.paidAt ? L(`Đã TT ${fmtDate(x.paidAt)}`, `Paid ${fmtDate(x.paidAt)}`) : st.text}</span></td>
                      <td>
                        {canEdit && (
                          <div className="payact">
                            {x.paidAt ? (
                              <>
                                <form action={togglePaid.bind(null, s.id, x.id)}><button className="btn ghost sm" type="submit">{L("Bỏ đánh dấu", "Unmark")}</button></form>
                                {x.currency !== "VND" && (
                                  <details className="payrate">
                                    <summary className="small">{L("Sửa tỷ giá", "Edit rate")}</summary>
                                    <form action={setPaymentRate.bind(null, s.id, x.id)} className="payact">
                                      <input name="rate" inputMode="decimal" aria-label={L("Tỷ giá VND", "VND rate")} placeholder={live ? rateTxt(live) : "VND / " + x.currency} defaultValue={x.rateSource === "MANUAL" && x.vndRate ? String(x.vndRate) : ""} />
                                      <button className="btn ghost sm" type="submit">{L("Lưu", "Save")}</button>
                                    </form>
                                    <div className="small muted">{L("Nhập tỷ giá trên giấy báo ngân hàng; để trống = tỷ giá tham khảo hiện tại.", "Enter the rate on the bank advice; blank = current reference rate.")}</div>
                                  </details>
                                )}
                              </>
                            ) : (
                              <form action={markPaid.bind(null, s.id, x.id)} className="payact">
                                <input type="date" name="paidAt" defaultValue={todayISO()} aria-label={L("Ngày thanh toán", "Payment date")} />
                                {x.currency !== "VND" && <input name="rate" inputMode="decimal" aria-label={L(`Tỷ giá VND/${x.currency} (để trống = tự động)`, `VND/${x.currency} rate (blank = auto)`)} title={L("Tỷ giá ngày thanh toán (VD tỷ giá ngân hàng). Để trống = lấy tỷ giá tham khảo hiện tại.", "Rate on the payment date (e.g. your bank's). Blank = current reference rate.")} placeholder={live ? L("TG ", "Rate ") + rateTxt(live) : L("Tỷ giá", "Rate")} />}
                                <button className="btn ghost sm" type="submit">{L("Đã thanh toán", "Mark paid")}</button>
                              </form>
                            )}
                            <form action={deletePayment.bind(null, s.id, x.id)}><ConfirmButton className="x" message={L("Xóa khoản này?", "Delete this item?")}>×</ConfirmButton></form>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                <tr className="total"><td colSpan={4}>{L("Còn phải trả", "Outstanding payables")}</td><td className="num">{sumText(owe.PAYABLE, lang)}</td><td className="num">≈ {vnd(oweVnd.PAYABLE.open, lang)}</td><td colSpan={3}></td></tr>
                <tr className="total"><td colSpan={4}>{L("Còn phải thu", "Outstanding receivables")}</td><td className="num">{sumText(owe.RECEIVABLE, lang)}</td><td className="num">≈ {vnd(oweVnd.RECEIVABLE.open, lang)}</td><td colSpan={3}></td></tr>
                <tr><td colSpan={5} className="small">{L("Đã trả / đã thu (VND theo tỷ giá ngày thanh toán)", "Paid out / received (VND at payment-date rates)")}</td><td className="num small">{vnd(oweVnd.PAYABLE.paid, lang)} / {vnd(oweVnd.RECEIVABLE.paid, lang)}</td><td colSpan={3}></td></tr>
              </tbody>
            </table>
          </div>
        )}
        {canEdit && (
          <form action={addPayment.bind(null, s.id)} className="payform" style={{ marginTop: 12 }}>
            <select name="kind" aria-label={L("Loại", "Type")} defaultValue={s.direction === "IMPORT" ? "PAYABLE" : "RECEIVABLE"}>
              <option value="PAYABLE">{kindLabel("PAYABLE", lang)}</option><option value="RECEIVABLE">{kindLabel("RECEIVABLE", lang)}</option>
            </select>
            <input name="party" placeholder={L("Đối tượng (VD: hãng tàu, khách hàng)", "Party (e.g. carrier, customer)")} aria-label={L("Đối tượng", "Party")} />
            <input name="description" placeholder={L("Nội dung (VD: cước O/F, đặt cọc 30%)", "Description (e.g. ocean freight, 30% deposit)")} aria-label={L("Nội dung", "Description")} />
            <select name="method" aria-label={L("Phương thức", "Method")} defaultValue="T/T">{METHODS.map((m) => <option key={m} value={m}>{methodLabel(m, lang)}</option>)}</select>
            <input name="amount" inputMode="decimal" placeholder={L("Số tiền", "Amount")} aria-label={L("Số tiền", "Amount")} required />
            <select name="currency" aria-label={L("Loại tiền", "Currency")} defaultValue="USD">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
            <label className="small">{L("Hạn", "Due")} <input type="date" name="dueDate" aria-label={L("Hạn thanh toán", "Due date")} /></label>
            <button className="btn ghost" type="submit">{L("Thêm khoản", "Add item")}</button>
          </form>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }} id="tep">
        <h2>{L("File đính kèm", "Attachments")}</h2>
        <p className="small muted" style={{ marginTop: 0 }}>
          {L(`Lưu bản scan B/L, invoice, packing list, C/O, tờ khai… (PDF, ảnh, Excel, Word; mỗi file ≤ ${fmtSize(MAX_FILE)}). Đã dùng ${fmtSize(usedBytes)} / ${fmtSize(USER_QUOTA)} (dung lượng của chủ lô). Chỉ chủ lô và người được chia sẻ xem được các file này.`,
            `Store scans of the B/L, invoice, packing list, C/O, customs declaration… (PDF, images, Excel, Word; ≤ ${fmtSize(MAX_FILE)} each). Used ${fmtSize(usedBytes)} / ${fmtSize(USER_QUOTA)} (owner's storage). Only the owner and people the shipment is shared with can open these files.`)}
        </p>
        {fm && <p><span className={`badge ${fm.cls}`}>{fm.text}</span></p>}
        {s.attachments.length > 0 && (
          <ul className="files">
            {s.attachments.map((a) => (
              <li key={a.id}>
                <a href={`/api/files/${a.id}${canInline(a.name) ? "?view=1" : ""}`} target="_blank" rel="noopener">📎 {a.name}</a>
                <span className="small muted">{fmtSize(a.size)} · {fmtDate(a.createdAt)}</span>
                <a className="btn ghost sm" href={`/api/files/${a.id}`}>{L("Tải về", "Download")}</a>
                {canEdit && <form action={deleteAttachment.bind(null, s.id, a.id)}><ConfirmButton className="x" message={L(`Xóa file "${a.name}"?`, `Delete file "${a.name}"?`)}>×</ConfirmButton></form>}
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <form action={uploadAttachments.bind(null, s.id)} style={{ marginTop: 12 }}>
            <FileUpload accept={ACCEPT} maxBytes={MAX_FILE} maxLabel={fmtSize(MAX_FILE)} />
          </form>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }} id="nhatky">
        <h2>{L("Nhật ký thay đổi", "Change history")}</h2>
        {s.audits.length === 0 ? <p className="muted small">{L("Chưa có thay đổi nào được ghi lại.", "No changes recorded yet.")}</p> : (
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <thead><tr><th>{L("Thời gian", "Time")}</th><th>{L("Người thực hiện", "By")}</th><th>{L("Thao tác", "Action")}</th></tr></thead>
              <tbody>
                {s.audits.map((a) => (
                  <tr key={a.id}>
                    <td className="small" style={{ whiteSpace: "nowrap" }}>{a.createdAt.toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                    <td className="small">{a.actor}</td>
                    <td className="small">{auditLabel(a.action, lang)}{a.detail && <span className="muted">: {a.action.startsWith("step_") && /^\d+$/.test(a.detail) ? `${a.detail}. ${steps[Number(a.detail) - 1] ?? ""}` : a.detail}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {s._count.audits > s.audits.length && <p className="small"><Link href={`/shipments/${s.id}?log=all#nhatky`}>{L(`Xem tất cả ${s._count.audits} dòng`, `Show all ${s._count.audits} entries`)}</Link></p>}
        <p className="small muted" style={{ marginBottom: 0 }}>{L("Giờ Việt Nam (UTC+7). Nhật ký bắt đầu ghi từ khi có tính năng này.", "Vietnam time (UTC+7). History is recorded from when this feature was added.")}</p>
      </div>
    </>
  );
}
