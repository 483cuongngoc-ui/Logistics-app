import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/session";
import { getL } from "@/lib/i18n-server";
import { calendarEvents, kindLabel, KIND_COLOR, type CalKind } from "@/lib/calendar";
import { fmtDate } from "@/lib/format";
import { siteOrigin } from "@/lib/tracking";
import CopyButton from "@/components/CopyButton";
import ConfirmButton from "@/components/ConfirmButton";
import { resetIcsToken, disableIcs } from "./actions";

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const email = await requireOwner();
  const { L, lang } = await getL();
  const sp = await searchParams;
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const m = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : today.toISOString().slice(0, 7);
  const [y, mo] = m.split("-").map(Number);
  const first = new Date(Date.UTC(y, mo - 1, 1));
  const startOffset = (first.getUTCDay() + 6) % 7; // thứ Hai đầu tuần
  const gridStart = new Date(first.getTime() - startOffset * 86400000);
  const days = Array.from({ length: 42 }, (_, i) => new Date(gridStart.getTime() + i * 86400000));
  const prev = new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7);
  const [events, us] = await Promise.all([calendarEvents(email, lang, now), prisma.userSetting.findUnique({ where: { email }, select: { icsToken: true } })]);
  const key = (d: Date) => d.toISOString().slice(0, 10);
  const byDay = new Map<string, typeof events>();
  for (const e of events) byDay.set(key(e.date), [...(byDay.get(key(e.date)) ?? []), e]);
  const upcoming = events.filter((e) => e.date >= today && e.date.getTime() <= today.getTime() + 30 * 86400000);
  const overdue = events.filter((e) => e.date < today && e.level === "bad");
  const ics = us?.icsToken ? `${await siteOrigin()}/api/calendar/${us.icsToken}.ics` : "";
  const monthName = first.toLocaleDateString(lang === "en" ? "en-US" : "vi-VN", { month: "long", year: "numeric", timeZone: "UTC" });
  const wd = lang === "en" ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
  const kinds: CalKind[] = ["cutoff", "etd", "eta", "free", "doc", "pay", "lc", "quote"];
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{L("Lịch công việc", "Calendar")}</h1>
          <p className="muted">{L("Mọi mốc cần nhớ của các lô hàng ở một chỗ: cut-off, ETD/ETA, hết free time, chứng từ hết hạn, hạn thanh toán, hạn L/C, hạn báo giá.", "Every key date of your shipments in one place: cut-off, ETD/ETA, free time end, document expiry, payment due, L/C dates, quote validity.")}</p>
        </div>
      </div>
      <div className="legend small" style={{ marginBottom: 12 }}>
        {kinds.map((k) => <span key={k} className="cal-key"><i style={{ background: KIND_COLOR[k] }} />{kindLabel(k, lang)}</span>)}
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="inline" style={{ justifyContent: "space-between", marginBottom: 8 }}>
          <Link className="btn ghost sm" href={`?m=${prev}`}>← {L("Tháng trước", "Previous")}</Link>
          <h2 style={{ margin: 0, textTransform: "capitalize" }}>{monthName}</h2>
          <div className="inline"><Link className="btn ghost sm" href="/calendar">{L("Hôm nay", "Today")}</Link><Link className="btn ghost sm" href={`?m=${next}`}>{L("Tháng sau", "Next")} →</Link></div>
        </div>
        <div className="cal">
          {wd.map((d) => <div key={d} className="cal-h">{d}</div>)}
          {days.map((d) => {
            const list = byDay.get(key(d)) ?? [];
            const out = d.getUTCMonth() !== mo - 1;
            return (
              <div key={key(d)} className={`cal-d${out ? " out" : ""}${key(d) === key(today) ? " today" : ""}`}>
                <div className="cal-n">{d.getUTCDate()}</div>
                {list.slice(0, 4).map((e) => (
                  <Link key={e.id} href={e.href} className={`cal-e ${e.level}`} style={{ borderColor: KIND_COLOR[e.kind] }} title={`${kindLabel(e.kind, lang)}: ${e.title}`}>
                    <i style={{ background: KIND_COLOR[e.kind] }} />{e.title}
                  </Link>
                ))}
                {list.length > 4 && <div className="small muted">+{list.length - 4}</div>}
              </div>
            );
          })}
        </div>
      </div>
      <div className="grid g2" style={{ alignItems: "start" }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>{L("30 ngày tới", "Next 30 days")}</h2>
          {overdue.length > 0 && <p><span className="badge bad">{L(`${overdue.length} mốc đã quá hạn`, `${overdue.length} overdue item(s)`)}</span></p>}
          {upcoming.length === 0 ? <p className="muted">{L("Không có mốc nào trong 30 ngày tới.", "Nothing in the next 30 days.")}</p> : (
            <ul className="check-list">
              {upcoming.map((e) => (
                <li key={e.id}>
                  <span className="small" style={{ minWidth: 84 }}>{fmtDate(e.date)}</span>
                  <span className="badge" style={{ background: KIND_COLOR[e.kind], color: "#fff" }}>{kindLabel(e.kind, lang)}</span>
                  <Link href={e.href} style={{ flex: 1 }}>{e.title}</Link>
                  {e.level !== "ok" && <span className={`badge ${e.level}`}>!</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card" id="ics">
          <h2 style={{ marginTop: 0 }}>{L("Đưa lịch vào điện thoại / Google Calendar", "Add to your phone / Google Calendar")}</h2>
          {ics ? (
            <>
              <p className="small">{L("Link lịch riêng của bạn (giữ bí mật, ai có link đều xem được tên lô và ngày):", "Your private calendar link (keep it secret; anyone with it can see shipment codes and dates):")}</p>
              <div className="inline"><input readOnly value={ics} aria-label={L("Link lịch", "Calendar link")} style={{ flex: 1, minWidth: 200 }} /><CopyButton text={ics} label={L("Chép", "Copy")} /></div>
              <p className="inline" style={{ marginTop: 8 }}><a className="btn" href={ics.replace(/^https?:/, "webcal:")}>{L("Thêm vào lịch iPhone", "Add to iPhone Calendar")}</a></p>
              <ol className="small">
                <li>{L("iPhone: bấm nút trên → Đăng ký (Subscribe). Lịch tự cập nhật vài giờ một lần, có nhắc trước 1 ngày.", "iPhone: tap the button above → Subscribe. It refreshes every few hours, with a reminder 1 day ahead.")}</li>
                <li>{L("Google Calendar (máy tính): Lịch khác (+) → Từ URL → dán link → Thêm lịch.", "Google Calendar (desktop): Other calendars (+) → From URL → paste the link → Add calendar.")}</li>
              </ol>
              <div className="inline">
                <form action={resetIcsToken}><ConfirmButton className="btn ghost sm" message={L("Đổi link mới? Lịch đã đăng ký bằng link cũ sẽ ngừng cập nhật.", "Create a new link? Calendars subscribed with the old link stop updating.")}>{L("Đổi link", "New link")}</ConfirmButton></form>
                <form action={disableIcs}><ConfirmButton className="btn danger sm" message={L("Tắt link lịch?", "Turn off the calendar link?")}>{L("Tắt link", "Turn off")}</ConfirmButton></form>
              </div>
            </>
          ) : (
            <>
              <p className="small">{L("Tạo một link lịch riêng (iCal) để các mốc trên tự hiện trong lịch iPhone hoặc Google Calendar.", "Create a private calendar (iCal) link so these dates show up in your iPhone or Google Calendar.")}</p>
              <form action={resetIcsToken}><button className="btn" type="submit">{L("Tạo link lịch", "Create calendar link")}</button></form>
            </>
          )}
        </div>
      </div>
    </>
  );
}
