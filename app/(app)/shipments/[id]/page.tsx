import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { getSteps, progress, DIRECTION_LABEL, MODE_LABEL } from "@/lib/process";
import { fmtDate, usd, daysBetween, inputDate } from "@/lib/format";
import { logisticsCost } from "@/lib/calc";
import CostTable from "@/components/CostTable";
import ConfirmButton from "@/components/ConfirmButton";
import { toggleStep, setStepDate, toggleDocument, addDocument, removeDocument, deleteShipment, setDocExpiry, duplicateShipment } from "../actions";
import { docExpiry, docExpiryText } from "@/lib/docexpiry";
import { readStepDates } from "@/lib/steps";
import { freeTimeOf } from "@/lib/demdet";
import { getSettings } from "@/lib/settings";
import RouteMap from "@/components/RouteMap";
import { customCoords, mapData } from "@/lib/maproutes";

export default async function ShipmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const email = await requireEmail();
  const s = await prisma.shipment.findFirst({
    where: { id, userEmail: email },
    include: { documents: { orderBy: { sortOrder: "asc" } } },
  });
  if (!s) notFound();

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
    </>
  );
}
