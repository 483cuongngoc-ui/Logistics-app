import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { getSteps, progress, DIRECTION_LABEL, MODE_LABEL } from "@/lib/process";
import { fmtDate, usd, daysBetween, inputDate } from "@/lib/format";
import { logisticsCost } from "@/lib/calc";
import CostTable from "@/components/CostTable";
import ConfirmButton from "@/components/ConfirmButton";
import { toggleStep, setStepDate, toggleDocument, addDocument, removeDocument, deleteShipment, setDocExpiry, duplicateShipment, uploadAttachments, deleteAttachment, addPayment, togglePaid, deletePayment } from "../actions";
import { docExpiry, docExpiryText } from "@/lib/docexpiry";
import { readStepDates } from "@/lib/steps";
import { freeTimeOf } from "@/lib/demdet";
import { getSettings } from "@/lib/settings";
import RouteMap from "@/components/RouteMap";
import { customCoords, mapData } from "@/lib/maproutes";
import FileUpload from "@/components/FileUpload";
import { ACCEPT, MAX_FILE, USER_QUOTA, canInline, fmtSize } from "@/lib/files";
import { KIND_LABEL, METHODS, CURRENCIES, paymentStatus, outstanding, money, sumText } from "@/lib/payments";

const FILE_MSG: Record<string, { cls: string; text: string }> = {
  "chon-file": { cls: "warn", text: "Hãy chọn ít nhất một file." },
  "qua-lon": { cls: "bad", text: `Có file vượt ${fmtSize(MAX_FILE)}. Hãy nén PDF hoặc scan ở độ phân giải thấp hơn.` },
  "het-dung-luong": { cls: "bad", text: `Đã dùng hết dung lượng ${fmtSize(USER_QUOTA)} cho tài khoản. Hãy xóa bớt file cũ.` },
  "qua-nhieu": { cls: "bad", text: "Mỗi lô tối đa 30 file." },
  "sai-dinh-dang": { cls: "bad", text: "Chỉ nhận PDF, PNG, JPG, WEBP, XLSX, DOCX, và nội dung phải đúng với đuôi file." },
};

export default async function ShipmentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ file?: string }> }) {
  const { id } = await params;
  const fileMsg = (await searchParams).file ?? "";
  const email = await requireEmail();
  const s = await prisma.shipment.findFirst({
    where: { id, userEmail: email },
    include: {
      documents: { orderBy: { sortOrder: "asc" } },
      attachments: { select: { id: true, name: true, size: true, createdAt: true }, orderBy: { createdAt: "desc" } },
      payments: { orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }] },
    },
  });
  if (!s) notFound();
  const usedBytes = (await prisma.attachment.aggregate({ where: { userEmail: email }, _sum: { size: true } }))._sum.size ?? 0;
  const owe = outstanding(s.payments);
  const fm = fileMsg.startsWith("ok-") ? { cls: "ok", text: `Đã tải lên ${fileMsg.slice(3)} file.` } : FILE_MSG[fileMsg];

  const steps = getSteps(s.direction, s.mode);
  const p = progress(s.completedSteps, steps.length);
  const got = s.documents.filter((d) => d.received).length;
  const dates = readStepDates(s.stepDates);
  const opt = await getSettings(email);
  const ft = freeTimeOf(s, opt);
  const geo = mapData([{ ...s, done: p.done >= p.total }], (await customCoords(email)).map);
  let arrival: { text: string; cls: string } | null = null;
  if (s.actualArrival && s.eta) {
    const late = daysBetween(s.eta, s.actualArrival);
    arrival = late <= 0 ? { text: "Đúng hạn", cls: "ok" } : { text: `Trễ ${late} ngày`, cls: "bad" };
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="small"><Link href="/shipments">← Lô hàng</Link></div>
          <h1>{s.code} {s.isSample && <span className="badge warn">Dữ liệu mẫu</span>}</h1>
          <div>
            <span className={`badge ${s.direction === "IMPORT" ? "imp" : "exp"}`}>{DIRECTION_LABEL[s.direction]}</span>{" "}
            <span className="small">{s.mode === "SEA" ? "🚢" : "✈️"} {MODE_LABEL[s.mode]} · {s.incoterm} · {s.origin || "—"} → {s.destination || "—"}</span>
          </div>
        </div>
        <div className="inline">
          <Link className="btn ghost" href={`/shipments/${s.id}/edit`}>Sửa</Link>
          <form action={duplicateShipment.bind(null, s.id)}>
            <button className="btn ghost" title="Tạo lô mới cùng tuyến, đối tác, chi phí; bỏ ngày, tiến độ và số B/L">Nhân bản</button>
          </form>
          <form action={deleteShipment.bind(null, s.id)}>
            <ConfirmButton className="btn danger" message={`Xóa lô hàng ${s.code}?`}>Xóa</ConfirmButton>
          </form>
        </div>
      </div>

      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="card kpi"><div className="l">Tiến độ</div><div className="v">{p.pct}%</div><div className="small muted">{p.label} · {p.done}/{p.total} bước</div></div>
        <div className="card kpi"><div className="l">Chứng từ đã có</div><div className="v">{got}/{s.documents.length}</div></div>
        <div className="card kpi"><div className="l">ETD → ETA</div><div className="v" style={{ fontSize: 18 }}>{fmtDate(s.etd)} → {fmtDate(s.eta)}</div>{arrival && <span className={`badge ${arrival.cls}`}>{arrival.text} ({fmtDate(s.actualArrival)})</span>}</div>
        <div className="card kpi"><div className="l">Chi phí logistics</div><div className="v">{usd(logisticsCost(s))}</div><div className="small muted">Cước + bảo hiểm + chi phí khác</div></div>
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>Quy trình {DIRECTION_LABEL[s.direction].toLowerCase()} – {MODE_LABEL[s.mode].toLowerCase()}</h2>
          <p className="small muted">Bấm vào một bước để đánh dấu hoàn thành; ngày hoàn thành tự ghi là hôm nay và sửa được ngay bên dưới bước.</p>
          <ol className="steps">
            {steps.map((t, i) => {
              const done = s.completedSteps.includes(i + 1);
              return (
                <li key={i}>
                  <form action={toggleStep.bind(null, s.id, i + 1)}>
                    <button className={`step ${done ? "done" : ""}`} type="submit">
                      <span className="n">{done ? "✓" : i + 1}</span><span className="txt">{t}</span>
                    </button>
                  </form>
                  {done && (
                    <form action={setStepDate.bind(null, s.id, i + 1)} className="stepdate">
                      <span className="small muted">Hoàn thành ngày</span>
                      <input type="date" name="date" defaultValue={dates[String(i + 1)] ?? ""} aria-label={`Ngày hoàn thành bước ${i + 1}`} />
                      <button className="btn ghost sm" type="submit">Lưu ngày</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="grid" style={{ alignContent: "start" }}>
          <div className="card">
            <h2>Checklist chứng từ</h2>
            <ul className="docs">
              {s.documents.map((d) => {
                const ex = docExpiry(d.expiresAt, opt.docWarnDays);
                return (
                  <li key={d.id}>
                    <form action={toggleDocument.bind(null, s.id, d.id)} style={{ flex: 1 }}>
                      <button className={`doc ${d.received ? "on" : ""}`} type="submit">
                        <span className="box">{d.received ? "✓" : ""}</span>{d.name}
                      </button>
                    </form>
                    <form action={removeDocument.bind(null, s.id, d.id)}>
                      <ConfirmButton className="x" message={`Xóa "${d.name}" khỏi checklist?`}>×</ConfirmButton>
                    </form>
                    <form action={setDocExpiry.bind(null, s.id, d.id)} className="docexp">
                      <label>Hết hạn
                        <input type="date" name="expiresAt" defaultValue={inputDate(d.expiresAt)} aria-label={`Ngày hết hạn ${d.name}`} />
                      </label>
                      <button className="btn ghost sm" type="submit">Lưu</button>
                      {ex && <span className={`badge ${ex.level}`}>{docExpiryText(ex.left)}</span>}
                    </form>
                  </li>
                );
              })}
            </ul>
            <p className="small muted" style={{ margin: "8px 0 0" }}>
              Nhập <b>ngày hết hạn</b> cho chứng từ có thời hạn hiệu lực (C/O, L/C, giấy phép, kiểm dịch…) theo ngày ghi trên chứng từ.
              Web sẽ cảnh báo trước {opt.docWarnDays} ngày.
            </p>
            <form action={addDocument.bind(null, s.id)} className="inline" style={{ marginTop: 12 }}>
              <input name="name" placeholder="Thêm chứng từ (VD: Giấy chứng nhận kiểm dịch)" required />
              <button className="btn ghost" type="submit">Thêm</button>
            </form>
          </div>

          {ft && (
            <div className="card">
              <h2>{s.mode === "SEA" ? "Free time DEM/DET" : "Lưu kho hàng không"}</h2>
              <table className="t"><tbody>
                <tr><td>Ngày đến{ft.estimated && " (theo ETA)"}</td><td className="num">{fmtDate(ft.start)}</td></tr>
                <tr><td>Free time{ft.custom && " (theo ghi chú)"}</td><td className="num">{ft.free} ngày · hạn {fmtDate(ft.deadline)}</td></tr>
                {ft.releaseDays != null && <tr><td>Giải phóng hàng sau</td><td className="num">{ft.releaseDays} ngày ({fmtDate(ft.releasedAt)})</td></tr>}
                <tr><td>Giai đoạn</td><td className="num">{ft.phase}</td></tr>
                <tr className="total"><td>Đã dùng</td><td className="num">
                  {ft.used == null ? "Chưa ghi ngày hoàn thành" : <>{ft.used} ngày{" "}
                    <span className={`badge ${ft.level}`}>{ft.left! < 0 ? `Vượt ${-ft.left!} ngày` : ft.finished ? "Trong hạn" : ft.left === 0 ? "Hết hạn hôm nay" : `Còn ${ft.left} ngày`}</span></>}
                </td></tr>
              </tbody></table>
              {ft.left != null && ft.left < 0 && <p className="small muted">Số ngày vượt × đơn giá DEM/DET trong biểu phí hãng tàu (hoặc phí lưu kho) = chi phí phát sinh; nên cộng vào “Chi phí khác”.</p>}
            </div>
          )}

          <div className="card">
            <h2>Thông tin lô hàng</h2>
            <dl className="dl">
              <dt>Đối tác</dt><dd>{s.partner || "—"}</dd>
              <dt>Hàng hóa</dt><dd>{s.cargo || "—"}</dd>
              <dt>Mã HS</dt><dd>{s.hsCode || "—"}</dd>
              <dt>Container / trọng lượng</dt><dd>{s.equipment || "—"}</dd>
              <dt>Hãng vận chuyển</dt><dd>{s.carrier || "—"}</dd>
              <dt>{s.mode === "SEA" ? "Tàu / chuyến" : "Chuyến bay"}</dt><dd>{s.voyage || "—"}</dd>
              <dt>{s.mode === "SEA" ? "Số B/L" : "Số AWB"}</dt><dd>{s.blNo || "—"}</dd>
              <dt>Booking</dt><dd>{s.bookingNo || "—"}</dd>
              {s.mode === "SEA" && <><dt>Số container</dt><dd style={{ wordBreak: "break-word" }}>{s.containerNos || "—"}</dd></>}
              <dt>Ghi chú</dt><dd style={{ whiteSpace: "pre-wrap" }}>{s.notes || "—"}</dd>
            </dl>
          </div>

          <div className="card">
            <h2>Tuyến vận chuyển</h2>
            {geo.items.length > 0 ? (
              <RouteMap items={geo.items} height={260} filters={false} />
            ) : (
              <p className="small muted" style={{ margin: 0 }}>
                Chưa vẽ được bản đồ: chưa xác định được tọa độ của {geo.missing.map((m) => m.text).join(", ") || "nơi đi / nơi đến"}.
                Hãy ghi mã cảng hoặc sân bay trong ngoặc, ví dụ “Cát Lái (VNCLI)”, “Nội Bài (HAN)”, hoặc nhập tọa độ ở thẻ <Link href="/dashboard#bando">Bản đồ tuyến</Link> trên Dashboard.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>{s.direction === "IMPORT" ? "Thuế và chi phí nhập khẩu (ước tính)" : "Chi phí lô hàng xuất khẩu"}</h2>
        {s.direction === "IMPORT" ? (
          <CostTable input={s} exchangeRate={s.exchangeRate} />
        ) : (
          <table className="t">
            <tbody>
              <tr><td>Giá trị hóa đơn ({s.incoterm})</td><td className="num">{usd(s.invoiceValue)}</td></tr>
              <tr><td>Cước vận tải quốc tế</td><td className="num">{usd(s.freight)}</td></tr>
              <tr><td>Phí bảo hiểm</td><td className="num">{usd(s.insurance)}</td></tr>
              <tr><td>Chi phí khác</td><td className="num">{usd(s.otherCosts)}</td></tr>
              <tr className="total"><td>Tổng chi phí logistics</td><td className="num">{usd(logisticsCost(s))}</td></tr>
              <tr><td>Chi phí logistics / giá trị hàng</td><td className="num">{s.invoiceValue ? ((logisticsCost(s) / s.invoiceValue) * 100).toFixed(1) + "%" : "—"}</td></tr>
            </tbody>
          </table>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }} id="congno">
        <h2>Công nợ & thanh toán</h2>
        <p className="small muted" style={{ marginTop: 0 }}>
          Theo dõi các khoản <b>phải trả</b> (cước, local charges, thuế, phí forwarder…) và <b>phải thu</b> (tiền hàng theo T/T, L/C…) của lô này.
          Khoản quá hạn hoặc còn ≤ {opt.docWarnDays} ngày sẽ hiện trên Dashboard và trong email nhắc.
        </p>
        {s.payments.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <thead><tr><th>Loại</th><th>Đối tượng</th><th>Nội dung</th><th>Phương thức</th><th className="num">Số tiền</th><th>Hạn</th><th>Trạng thái</th><th></th></tr></thead>
              <tbody>
                {s.payments.map((p) => {
                  const st = paymentStatus(p, opt.docWarnDays);
                  return (
                    <tr key={p.id}>
                      <td><span className={`badge ${p.kind === "PAYABLE" ? "exp" : "imp"}`}>{KIND_LABEL[p.kind]}</span></td>
                      <td className="small">{p.party || "—"}</td>
                      <td className="small">{p.description || "—"}</td>
                      <td className="small">{p.method || "—"}</td>
                      <td className="num">{money(p.amount, p.currency)}</td>
                      <td className="small">{fmtDate(p.dueDate)}</td>
                      <td><span className={`badge ${st.level === "paid" ? "ok" : st.level}`}>{p.paidAt ? `Đã TT ${fmtDate(p.paidAt)}` : st.text}</span></td>
                      <td>
                        <div className="inline" style={{ gap: 4, flexWrap: "nowrap" }}>
                          <form action={togglePaid.bind(null, s.id, p.id)}><button className="btn ghost sm" type="submit">{p.paidAt ? "Bỏ đánh dấu" : "Đã thanh toán"}</button></form>
                          <form action={deletePayment.bind(null, s.id, p.id)}><ConfirmButton className="x" message="Xóa khoản này?">×</ConfirmButton></form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                <tr className="total"><td colSpan={4}>Còn phải trả</td><td className="num" colSpan={4}>{sumText(owe.PAYABLE)}</td></tr>
                <tr className="total"><td colSpan={4}>Còn phải thu</td><td className="num" colSpan={4}>{sumText(owe.RECEIVABLE)}</td></tr>
              </tbody>
            </table>
          </div>
        )}
        <form action={addPayment.bind(null, s.id)} className="payform" style={{ marginTop: 12 }}>
          <select name="kind" aria-label="Loại" defaultValue={s.direction === "IMPORT" ? "PAYABLE" : "RECEIVABLE"}>
            <option value="PAYABLE">Phải trả</option><option value="RECEIVABLE">Phải thu</option>
          </select>
          <input name="party" placeholder="Đối tượng (VD: hãng tàu, khách hàng)" aria-label="Đối tượng" />
          <input name="description" placeholder="Nội dung (VD: cước O/F, đặt cọc 30%)" aria-label="Nội dung" />
          <select name="method" aria-label="Phương thức" defaultValue="T/T">{METHODS.map((m) => <option key={m}>{m}</option>)}</select>
          <input name="amount" inputMode="decimal" placeholder="Số tiền" aria-label="Số tiền" required />
          <select name="currency" aria-label="Loại tiền" defaultValue="USD">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
          <label className="small">Hạn <input type="date" name="dueDate" aria-label="Hạn thanh toán" /></label>
          <button className="btn ghost" type="submit">Thêm khoản</button>
        </form>
      </div>

      <div className="card" style={{ marginTop: 16 }} id="tep">
        <h2>File đính kèm</h2>
        <p className="small muted" style={{ marginTop: 0 }}>
          Lưu bản scan B/L, invoice, packing list, C/O, tờ khai… (PDF, ảnh, Excel, Word; mỗi file ≤ {fmtSize(MAX_FILE)}).
          Đã dùng {fmtSize(usedBytes)} / {fmtSize(USER_QUOTA)}. Chỉ tài khoản của bạn xem được các file này.
        </p>
        {fm && <p><span className={`badge ${fm.cls}`}>{fm.text}</span></p>}
        {s.attachments.length > 0 && (
          <ul className="files">
            {s.attachments.map((a) => (
              <li key={a.id}>
                <a href={`/api/files/${a.id}${canInline(a.name) ? "?view=1" : ""}`} target="_blank" rel="noopener">📎 {a.name}</a>
                <span className="small muted">{fmtSize(a.size)} · {fmtDate(a.createdAt)}</span>
                <a className="btn ghost sm" href={`/api/files/${a.id}`}>Tải về</a>
                <form action={deleteAttachment.bind(null, s.id, a.id)}><ConfirmButton className="x" message={`Xóa file "${a.name}"?`}>×</ConfirmButton></form>
              </li>
            ))}
          </ul>
        )}
        <form action={uploadAttachments.bind(null, s.id)} style={{ marginTop: 12 }}>
          <FileUpload accept={ACCEPT} maxBytes={MAX_FILE} maxLabel={fmtSize(MAX_FILE)} />
        </form>
      </div>
    </>
  );
}
