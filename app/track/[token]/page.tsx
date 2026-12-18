import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getL } from "@/lib/i18n-server";
import { fmtDate, daysBetween } from "@/lib/format";
import { getSteps, progress, dirLabel, modeLabel } from "@/lib/process";
import { readStepDates } from "@/lib/steps";
import TrackShell from "../TrackShell";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** Trang theo dõi chỉ-xem cho khách: không hiện giá trị, chi phí, công nợ, đối tác, ghi chú hay file. */
export default async function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) notFound();
  const s = await prisma.shipment.findFirst({
    where: { shareToken: token },
    select: {
      code: true, direction: true, mode: true, incoterm: true, origin: true, destination: true, cargo: true, carrier: true, voyage: true,
      blNo: true, bookingNo: true, containerNos: true, etd: true, eta: true, actualArrival: true, completedSteps: true, stepDates: true, updatedAt: true,
      events: { orderBy: [{ at: "desc" }, { createdAt: "desc" }], select: { id: true, at: true, location: true, description: true } },
    },
  });
  if (!s) notFound();
  const { L, lang } = await getL(true);
  const steps = getSteps(s.direction, s.mode, lang);
  const p = progress(s.completedSteps, steps.length, lang);
  const dates = readStepDates(s.stepDates);
  const sea = s.mode === "SEA";
  const late = s.actualArrival && s.eta ? daysBetween(s.eta, s.actualArrival) : null;

  return (
    <TrackShell title={L("Theo dõi lô hàng", "Shipment tracking")}>
      <div className="page-head" style={{ marginTop: 16 }}>
        <div>
          <h1 style={{ marginBottom: 4 }}>{s.code}</h1>
          <div className="small">{sea ? "🚢" : "✈️"} {modeLabel(s.mode, lang)} · {dirLabel(s.direction, lang)} · {s.origin || "—"} → {s.destination || "—"}</div>
        </div>
        <span className={`badge ${p.done >= p.total ? "ok" : ""}`}>{p.label} · {p.pct}%</span>
      </div>

      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="card kpi"><div className="l">ETD</div><div className="v" style={{ fontSize: 20 }}>{fmtDate(s.etd)}</div></div>
        <div className="card kpi"><div className="l">ETA</div><div className="v" style={{ fontSize: 20 }}>{fmtDate(s.eta)}</div></div>
        <div className="card kpi"><div className="l">{L("Đến thực tế", "Actual arrival")}</div><div className="v" style={{ fontSize: 20 }}>{fmtDate(s.actualArrival)}</div>
          {late != null && <span className={`badge ${late <= 0 ? "ok" : "bad"}`}>{late <= 0 ? L("Đúng hạn", "On time") : L(`Trễ ${late} ngày`, `${late} day(s) late`)}</span>}</div>
        <div className="card kpi"><div className="l">{L("Tiến độ", "Progress")}</div><div className="v" style={{ fontSize: 20 }}>{p.done}/{p.total}</div><div className="bar"><span style={{ width: p.pct + "%" }} /></div></div>
      </div>

      <div className="grid g2" style={{ alignItems: "start" }}>
        <div className="card">
          <h2>{L("Hành trình", "Tracking events")}</h2>
          {s.events.length === 0 ? <p className="muted small">{L("Chưa có cập nhật hành trình.", "No tracking updates yet.")}</p> : (
            <ul className="timeline">
              {s.events.map((e) => (
                <li key={e.id}><div><b>{fmtDate(e.at)}</b>{e.location && <span className="muted"> · {e.location}</span>}</div><div>{e.description}</div></li>
              ))}
            </ul>
          )}
          <h2 style={{ marginTop: 20 }}>{L("Thông tin vận chuyển", "Transport details")}</h2>
          <dl className="dl">
            <dt>{L("Hàng hóa", "Cargo")}</dt><dd>{s.cargo || "—"}</dd>
            <dt>Incoterms</dt><dd>{s.incoterm}</dd>
            <dt>{L("Hãng vận chuyển", "Carrier")}</dt><dd>{s.carrier || "—"}</dd>
            <dt>{sea ? L("Tàu / chuyến", "Vessel / voyage") : L("Chuyến bay", "Flight")}</dt><dd>{s.voyage || "—"}</dd>
            <dt>{sea ? "B/L" : "AWB"}</dt><dd>{s.blNo || "—"}</dd>
            <dt>Booking</dt><dd>{s.bookingNo || "—"}</dd>
            {sea && <><dt>{L("Container", "Containers")}</dt><dd style={{ wordBreak: "break-word" }}>{s.containerNos || "—"}</dd></>}
          </dl>
        </div>
        <div className="card">
          <h2>{L("Các bước", "Milestones")}</h2>
          <ol className="steps">
            {steps.map((t, i) => {
              const done = s.completedSteps.includes(i + 1);
              const d = dates[String(i + 1)];
              return (
                <li key={i}>
                  <div className={`step ${done ? "done" : ""}`}><span className="n">{done ? "✓" : i + 1}</span><span className="txt">{t}{done && d && <span className="small muted"> · {fmtDate(new Date(d + "T00:00:00Z"))}</span>}</span></div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      <p className="small muted" style={{ textAlign: "center", marginTop: 16 }}>
        {L(`Cập nhật lần cuối ${fmtDate(s.updatedAt)}. Thông tin do bên gửi hàng cập nhật; ngày giờ thực tế theo thông báo của hãng vận chuyển.`, `Last updated ${fmtDate(s.updatedAt)}. Information is maintained by the shipper; actual times follow the carrier's notices.`)}
      </p>
    </TrackShell>
  );
}
