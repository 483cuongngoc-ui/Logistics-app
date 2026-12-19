import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/session";
import { getL } from "@/lib/i18n-server";
import { contactKind } from "@/lib/contacts";
import { fmtDate, usd } from "@/lib/format";
import { dirLabel } from "@/lib/process";
import ConfirmButton from "@/components/ConfirmButton";
import ContactForm from "../ContactForm";
import { deleteContact } from "../actions";

export default async function ContactPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  const { id } = await params;
  const email = await requireOwner();
  const { L, lang } = await getL();
  const c = await prisma.contact.findFirst({ where: { id, userEmail: email } });
  if (!c) notFound();
  const ships = await prisma.shipment.findMany({
    where: { userEmail: email, OR: [{ shipperId: id }, { consigneeId: id }, { partner: { equals: c.name, mode: "insensitive" } }, { carrier: { equals: c.name, mode: "insensitive" } }] },
    orderBy: [{ etd: "desc" }, { createdAt: "desc" }],
    select: { id: true, code: true, direction: true, origin: true, destination: true, etd: true, invoiceValue: true, freight: true, shipperId: true, consigneeId: true },
    take: 200,
  });
  const total = ships.reduce((a, s) => ({ value: a.value + s.invoiceValue, freight: a.freight + s.freight }), { value: 0, freight: 0 });
  const saved = (await searchParams).msg === "saved";
  return (
    <>
      <div className="page-head">
        <div>
          <div className="small"><Link href="/contacts">← {L("Danh bạ đối tác", "Contacts")}</Link></div>
          <h1>{c.name}</h1>
          <span className="badge">{contactKind(c.kind, lang)}</span>
        </div>
        <form action={deleteContact.bind(null, c.id)}>
          <ConfirmButton className="btn danger" message={L(`Xóa ${c.name}? Các lô đã gắn đối tác này vẫn giữ nguyên, chỉ bỏ liên kết.`, `Delete ${c.name}? Linked shipments stay; only the link is removed.`)}>{L("Xóa", "Delete")}</ConfirmButton>
        </form>
      </div>
      {saved && <p><span className="badge ok" role="status">{L("Đã lưu đối tác.", "Contact saved.")}</span></p>}
      <div className="grid g2" style={{ alignItems: "start" }}>
        <div className="card"><h2 style={{ marginTop: 0 }}>{L("Thông tin", "Details")}</h2><ContactForm c={c} lang={lang} back={`/contacts/${c.id}`} /></div>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>{L("Lịch sử lô hàng", "Shipment history")}</h2>
          <div className="grid g2" style={{ marginBottom: 12 }}>
            <div className="kpi"><div className="l">{L("Số lô", "Shipments")}</div><div className="v">{ships.length}</div></div>
            <div className="kpi"><div className="l">{L("Tổng giá trị hàng", "Total cargo value")}</div><div className="v" style={{ fontSize: 18 }}>{usd(total.value, lang)}</div></div>
          </div>
          {ships.length === 0 ? <p className="muted">{L("Chưa có lô nào gắn với đối tác này (theo shipper/consignee, tên đối tác hoặc hãng vận chuyển).", "No shipments linked yet (as shipper/consignee, partner name or carrier).")}</p> : (
            <table className="t">
              <thead><tr><th>{L("Mã lô", "Code")}</th><th>{L("Vai trò", "Role")}</th><th>{L("Tuyến", "Route")}</th><th>ETD</th></tr></thead>
              <tbody>{ships.map((s) => (
                <tr key={s.id}>
                  <td><Link href={`/shipments/${s.id}`}>{s.code}</Link><div className="small muted">{dirLabel(s.direction, lang)}</div></td>
                  <td className="small">{s.shipperId === id ? "Shipper" : s.consigneeId === id ? "Consignee" : L("Đối tác / hãng", "Partner / carrier")}</td>
                  <td className="small">{s.origin || "—"} → {s.destination || "—"}</td>
                  <td className="small">{fmtDate(s.etd)}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
