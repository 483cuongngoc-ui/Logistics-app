/**
 * Lịch công việc: gom các mốc quan trọng của mọi lô hàng (cut-off, ETD, ETA, hết free time, chứng từ hết hạn,
 * hạn thanh toán, hạn L/C, hạn báo giá) để xem theo tháng và xuất file iCal (.ics) cho Google Calendar / iPhone.
 */
import { prisma } from "./db";
import { freeTimeOf } from "./demdet";
import { getSettings } from "./settings";
import { readLc } from "./paycheck";
import { docName } from "./process";
import { mkL, type Lang } from "./i18n";

export type CalKind = "cutoff" | "etd" | "eta" | "free" | "doc" | "pay" | "lc" | "quote";
export interface CalEvent { id: string; date: Date; kind: CalKind; title: string; href: string; level: "ok" | "warn" | "bad" }

export const KIND_COLOR: Record<CalKind, string> = { cutoff: "#b54708", etd: "#1f4e79", eta: "#027a48", free: "#b42318", doc: "#6941c6", pay: "#c11574", lc: "#0e7090", quote: "#475467" };

const day = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const iso = (v: string) => (v ? new Date(v + "T00:00:00Z") : null);

export function kindLabel(k: CalKind, lang: Lang) {
  const L = mkL(lang);
  return {
    cutoff: L("Cut-off", "Cut-off"), etd: "ETD", eta: "ETA", free: L("Hết free time", "Free time ends"), doc: L("Chứng từ hết hạn", "Document expires"),
    pay: L("Hạn thanh toán", "Payment due"), lc: "L/C", quote: L("Báo giá hết hạn", "Quote expires"),
  }[k];
}

export async function calendarEvents(email: string, lang: Lang, today = new Date()): Promise<CalEvent[]> {
  const L = mkL(lang);
  const [opt, ships, pays, quotes] = await Promise.all([
    getSettings(email),
    prisma.shipment.findMany({ where: { userEmail: email }, include: { documents: { where: { expiresAt: { not: null } }, select: { id: true, name: true, expiresAt: true, received: true } } } }),
    prisma.payment.findMany({ where: { userEmail: email, paidAt: null, dueDate: { not: null } }, include: { shipment: { select: { id: true, code: true } } } }),
    prisma.quote.findMany({ where: { userEmail: email, status: "OPEN", validUntil: { not: null } }, select: { id: true, rfq: true, vendor: true, validUntil: true } }),
  ]);
  const t = day(today);
  const lvl = (d: Date, warn = opt.warnDays): CalEvent["level"] => { const left = Math.round((day(d).getTime() - t.getTime()) / 86400000); return left < 0 ? "bad" : left <= warn ? "warn" : "ok"; };
  const out: CalEvent[] = [];
  for (const s of ships) {
    const href = `/shipments/${s.id}`;
    const arrived = !!s.actualArrival;
    if (s.cutoff) out.push({ id: `cut-${s.id}`, date: s.cutoff, kind: "cutoff", title: `Cut-off ${s.code}`, href, level: s.etd && s.etd < t ? "ok" : lvl(s.cutoff) });
    if (s.etd) out.push({ id: `etd-${s.id}`, date: s.etd, kind: "etd", title: `ETD ${s.code} · ${s.origin}`, href, level: "ok" });
    if (s.eta && !arrived) out.push({ id: `eta-${s.id}`, date: s.eta, kind: "eta", title: `ETA ${s.code} · ${s.destination}`, href, level: "ok" });
    if (s.actualArrival) out.push({ id: `ata-${s.id}`, date: s.actualArrival, kind: "eta", title: L(`Đã đến ${s.code}`, `Arrived ${s.code}`), href, level: "ok" });
    const ft = freeTimeOf(s, opt, today, lang);
    if (ft && !ft.finished) out.push({ id: `free-${s.id}`, date: ft.deadline, kind: "free", title: L(`Hết free time ${s.code}`, `Free time ends ${s.code}`), href, level: ft.level as CalEvent["level"] });
    for (const d of s.documents) if (d.expiresAt) out.push({ id: `doc-${d.id}`, date: d.expiresAt, kind: "doc", title: `${docName(d.name, lang)} · ${s.code}`, href, level: lvl(d.expiresAt, opt.docWarnDays) });
    const lc = readLc(s.lc);
    if (lc.no || lc.expiry) {
      const ls = iso(lc.latestShipment), ex = iso(lc.expiry);
      if (ls) out.push({ id: `lcs-${s.id}`, date: ls, kind: "lc", title: L(`L/C giao hàng chậm nhất · ${s.code}`, `L/C latest shipment · ${s.code}`), href, level: lvl(ls, 7) });
      if (ex) out.push({ id: `lce-${s.id}`, date: ex, kind: "lc", title: L(`L/C hết hạn · ${s.code}`, `L/C expiry · ${s.code}`), href, level: lvl(ex, 7) });
      if (ex && s.etd) {
        const p = new Date(Math.min(s.etd.getTime() + lc.presentationDays * 86400000, ex.getTime()));
        out.push({ id: `lcp-${s.id}`, date: p, kind: "lc", title: L(`Hạn xuất trình chứng từ L/C · ${s.code}`, `L/C presentation deadline · ${s.code}`), href, level: lvl(p, 5) });
      }
    }
  }
  for (const p of pays) if (p.dueDate) out.push({ id: `pay-${p.id}`, date: p.dueDate, kind: "pay", title: `${p.kind === "PAYABLE" ? L("Trả", "Pay") : L("Thu", "Collect")} ${p.amount.toLocaleString("en-US")} ${p.currency} · ${p.shipment.code}${p.party ? " · " + p.party : ""}`, href: `/shipments/${p.shipment.id}#congno`, level: lvl(p.dueDate, opt.docWarnDays) });
  for (const q of quotes) if (q.validUntil) out.push({ id: `quote-${q.id}`, date: q.validUntil, kind: "quote", title: `${q.rfq} · ${q.vendor}`, href: "/quotes", level: lvl(q.validUntil, 2) });
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
/** Gấp dòng dài theo chuẩn iCal (75 octet). */
const fold = (line: string) => { const out: string[] = []; let s = line; while (s.length > 74) { out.push(s.slice(0, 74)); s = " " + s.slice(74); } out.push(s); return out.join("\r\n"); };

export function toIcs(events: CalEvent[], base: string, name: string) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Logistics Hub//Calendar//VI", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(name)}`, "X-PUBLISHED-TTL:PT6H", "REFRESH-INTERVAL;VALUE=DURATION:PT6H"];
  for (const e of events) {
    const end = new Date(day(e.date).getTime() + 86400000);
    lines.push("BEGIN:VEVENT", `UID:${e.id}@logistics-hub`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(day(e.date))}`, `DTEND;VALUE=DATE:${ymd(end)}`,
      `SUMMARY:${esc(e.title)}`, `URL:${base}${e.href}`, `DESCRIPTION:${esc(base + e.href)}`, "TRANSP:TRANSPARENT");
    if (e.kind !== "etd" && e.kind !== "eta") lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.title)}`, "TRIGGER:-P1D", "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
