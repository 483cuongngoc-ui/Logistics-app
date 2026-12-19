import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/session";
import { getL } from "@/lib/i18n-server";
import { CONTACT_KINDS, contactKind } from "@/lib/contacts";
import ContactForm from "./ContactForm";

export default async function ContactsPage({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string; msg?: string }> }) {
  const email = await requireOwner();
  const { L, lang } = await getL();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const kind = (CONTACT_KINDS as readonly string[]).includes(sp.kind ?? "") ? sp.kind! : "";
  const list = await prisma.contact.findMany({
    where: {
      userEmail: email, ...(kind ? { kind } : {}),
      ...(q ? { OR: ["name", "contactName", "email", "phone", "taxId", "country", "address"].map((k) => ({ [k]: { contains: q, mode: "insensitive" as const } })) } : {}),
    },
    orderBy: [{ kind: "asc" }, { name: "asc" }],
    include: { _count: { select: { shipperOf: true, consigneeOf: true } } },
    take: 500,
  });
  const msg = sp.msg ?? "";
  const note = msg === "saved" ? { cls: "ok", text: L("Đã lưu đối tác.", "Contact saved.") }
    : msg === "deleted" ? { cls: "ok", text: L("Đã xóa đối tác.", "Contact deleted.") }
    : msg === "name" ? { cls: "bad", text: L("Cần nhập tên công ty.", "Company name is required.") }
    : msg === "max" ? { cls: "bad", text: L("Danh bạ tối đa 2.000 đối tác.", "At most 2,000 contacts.") } : null;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{L("Danh bạ đối tác", "Contacts")}</h1>
          <p className="muted">{L("Lưu shipper, consignee, forwarder, hãng tàu, đại lý hải quan… một lần; chọn lại khi lập lô và tự in lên Invoice, Packing List, SLI.", "Save shippers, consignees, forwarders, carriers, brokers… once; pick them on shipments and they print on the Invoice, Packing List and SLI.")}</p>
        </div>
      </div>
      {note && <p><span className={`badge ${note.cls}`} role="status">{note.text}</span></p>}
      <div className="grid g2" style={{ alignItems: "start" }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>{L("Thêm đối tác", "Add a contact")}</h2>
          <ContactForm lang={lang} />
        </div>
        <div className="card">
          <form className="inline" style={{ marginBottom: 12 }}>
            <input name="q" defaultValue={q} placeholder={L("Tìm tên, MST, email, điện thoại…", "Search name, tax ID, email, phone…")} aria-label={L("Tìm đối tác", "Search contacts")} />
            <select name="kind" defaultValue={kind} aria-label={L("Vai trò", "Role")}>
              <option value="">{L("Tất cả vai trò", "All roles")}</option>
              {CONTACT_KINDS.map((k) => <option key={k} value={k}>{contactKind(k, lang)}</option>)}
            </select>
            <button className="btn ghost" type="submit">{L("Lọc", "Filter")}</button>
          </form>
          {list.length === 0 ? <p className="muted">{q || kind ? L("Không có đối tác phù hợp.", "No matching contacts.") : L("Chưa có đối tác nào.", "No contacts yet.")}</p> : (
            <div style={{ overflowX: "auto" }}>
              <table className="t">
                <thead><tr><th>{L("Tên", "Name")}</th><th>{L("Vai trò", "Role")}</th><th>{L("Liên hệ", "Contact")}</th><th className="num">{L("Lô", "Shipments")}</th></tr></thead>
                <tbody>
                  {list.map((c) => (
                    <tr key={c.id}>
                      <td><Link href={`/contacts/${c.id}`}><b>{c.name}</b></Link>{c.country && <div className="small muted">{c.country}</div>}</td>
                      <td className="small">{contactKind(c.kind, lang)}</td>
                      <td className="small">{[c.contactName, c.phone, c.email].filter(Boolean).join(" · ") || "—"}</td>
                      <td className="num">{c._count.shipperOf + c._count.consigneeOf}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
