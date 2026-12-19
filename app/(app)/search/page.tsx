import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { getL } from "@/lib/i18n-server";
import { fmtDate } from "@/lib/format";
import { dirLabel } from "@/lib/process";
import { contactKind } from "@/lib/contacts";
import { money } from "@/lib/payments";

const FIELDS = ["code", "blNo", "bookingNo", "containerNos", "partner", "cargo", "carrier", "voyage", "hsCode", "origin", "destination", "notes"] as const;

/** Tìm kiếm chung: lô hàng (kể cả lô được chia sẻ), đối tác, báo giá, mã HS, công nợ. */
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const email = await requireEmail();
  const { L, lang } = await getL();
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const ci = { contains: q, mode: "insensitive" as const };
  const shipWhere: Prisma.ShipmentWhereInput = {
    OR: [{ userEmail: email }, { shares: { some: { email } } }],
    AND: [{ OR: [...FIELDS.map((f) => ({ [f]: ci })), { docInfo: { path: ["invoiceNo"], string_contains: q } }, { docInfo: { path: ["contractNo"], string_contains: q } }] }],
  };
  const [ships, contacts, quotes, hs, pays] = q.length < 2 ? [[], [], [], [], []] : await Promise.all([
    prisma.shipment.findMany({ where: shipWhere, orderBy: { updatedAt: "desc" }, take: 50, select: { id: true, code: true, direction: true, mode: true, origin: true, destination: true, partner: true, blNo: true, containerNos: true, cargo: true, etd: true, eta: true } }),
    prisma.contact.findMany({ where: { userEmail: email, OR: ["name", "contactName", "email", "phone", "taxId", "address", "note"].map((k) => ({ [k]: ci })) }, take: 30, orderBy: { name: "asc" } }),
    prisma.quote.findMany({ where: { userEmail: email, OR: [{ rfq: ci }, { vendor: ci }, { origin: ci }, { destination: ci }, { note: ci }] }, take: 30, orderBy: { createdAt: "desc" } }),
    prisma.hsCode.findMany({ where: { userEmail: email, OR: [{ code: { contains: q.replace(/[^0-9.]/g, "") || q } }, { description: ci }] }, take: 20, orderBy: { code: "asc" } }),
    prisma.payment.findMany({ where: { userEmail: email, OR: [{ party: ci }, { description: ci }] }, take: 30, include: { shipment: { select: { id: true, code: true } } }, orderBy: { dueDate: "asc" } }),
  ]);
  const total = ships.length + contacts.length + quotes.length + hs.length + pays.length;
  const hit = (v: string) => {
    if (!v) return v;
    const i = v.toLowerCase().indexOf(q.toLowerCase());
    return i < 0 ? v : <>{v.slice(0, i)}<mark>{v.slice(i, i + q.length)}</mark>{v.slice(i + q.length)}</>;
  };
  return (
    <>
      <div className="page-head"><div><h1>{L("Tìm kiếm", "Search")}</h1></div></div>
      <form className="inline" style={{ marginBottom: 16 }} role="search">
        <input name="q" type="search" defaultValue={q} autoFocus placeholder={L("Mã lô, số B/L/AWB, booking, container, số hóa đơn, đối tác, hàng hóa, cảng…", "Code, B/L/AWB, booking, container, invoice no., partner, cargo, port…")} aria-label={L("Từ khóa", "Keywords")} style={{ flex: 1, minWidth: 240 }} />
        <button className="btn" type="submit">{L("Tìm", "Search")}</button>
      </form>
      {q.length > 0 && q.length < 2 && <p className="muted">{L("Nhập ít nhất 2 ký tự.", "Type at least 2 characters.")}</p>}
      {q.length >= 2 && <p className="muted" role="status">{L(`${total} kết quả cho “${q}”`, `${total} result(s) for “${q}”`)}</p>}
      {ships.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2 style={{ marginTop: 0 }}>📦 {L("Lô hàng", "Shipments")} ({ships.length})</h2>
          <div style={{ overflowX: "auto" }}><table className="t">
            <thead><tr><th>{L("Mã lô", "Code")}</th><th>{L("Tuyến", "Route")}</th><th>{L("Đối tác / hàng", "Partner / cargo")}</th><th>B/L · Container</th><th>ETD → ETA</th></tr></thead>
            <tbody>{ships.map((s) => (
              <tr key={s.id}>
                <td><Link href={`/shipments/${s.id}`}><b>{hit(s.code)}</b></Link><div className="small muted">{dirLabel(s.direction, lang)} · {s.mode === "AIR" ? "✈️" : "🚢"}</div></td>
                <td className="small">{hit(s.origin) || "—"} → {hit(s.destination) || "—"}</td>
                <td className="small">{hit(s.partner) || "—"}<div className="muted">{hit(s.cargo)}</div></td>
                <td className="small">{hit(s.blNo) || "—"}<div className="muted" style={{ wordBreak: "break-word" }}>{hit(s.containerNos)}</div></td>
                <td className="small">{fmtDate(s.etd)} → {fmtDate(s.eta)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
      {contacts.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2 style={{ marginTop: 0 }}>👥 {L("Đối tác", "Contacts")} ({contacts.length})</h2>
          <ul className="check-list">{contacts.map((c) => (
            <li key={c.id}><Link href={`/contacts/${c.id}`} style={{ flex: 1 }}><b>{hit(c.name)}</b></Link><span className="small muted">{contactKind(c.kind, lang)}</span><span className="small">{hit([c.contactName, c.phone, c.email].filter(Boolean).join(" · "))}</span></li>
          ))}</ul>
        </div>
      )}
      {quotes.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2 style={{ marginTop: 0 }}>💬 {L("Báo giá", "Quotes")} ({quotes.length})</h2>
          <ul className="check-list">{quotes.map((x) => (
            <li key={x.id}><Link href={`/quotes?rfq=${encodeURIComponent(x.rfq)}`} style={{ flex: 1 }}>{hit(x.rfq)} · <b>{hit(x.vendor)}</b></Link><span className="small">{money(x.freight + x.localCharges + x.otherCharges, x.currency, lang)}</span></li>
          ))}</ul>
        </div>
      )}
      {pays.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2 style={{ marginTop: 0 }}>💵 {L("Công nợ", "Payments")} ({pays.length})</h2>
          <ul className="check-list">{pays.map((p) => (
            <li key={p.id}><Link href={`/shipments/${p.shipment.id}#congno`} style={{ flex: 1 }}>{p.shipment.code} · {hit(p.party)} {p.description && <>· {hit(p.description)}</>}</Link><span className="small">{money(p.amount, p.currency, lang)}</span><span className={`badge ${p.paidAt ? "ok" : "warn"}`}>{p.paidAt ? L("Đã TT", "Paid") : fmtDate(p.dueDate)}</span></li>
          ))}</ul>
        </div>
      )}
      {hs.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2 style={{ marginTop: 0 }}>🏷️ {L("Mã HS", "HS codes")} ({hs.length})</h2>
          <ul className="check-list">{hs.map((h) => <li key={h.id}><Link href={`/hs?q=${encodeURIComponent(h.code)}`}><b>{h.code}</b></Link><span className="small" style={{ flex: 1 }}>{hit(h.description)}</span></li>)}</ul>
        </div>
      )}
      {q.length >= 2 && total === 0 && <p className="muted">{L("Không tìm thấy. Thử từ khóa ngắn hơn, ví dụ 4 số cuối của container hoặc B/L.", "Nothing found. Try a shorter keyword, e.g. the last 4 digits of a container or B/L.")}</p>}
    </>
  );
}
