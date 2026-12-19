import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireEmail } from "@/lib/session";
import { buildDoc, isDocType, DOC_TITLE, DOC_TYPES } from "@/lib/docgen";
import { shipmentForDoc } from "@/lib/docgen-server";
import { getL } from "@/lib/i18n-server";
import PrintButton from "@/components/PrintButton";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function PrintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string }> }) {
  const { id } = await params;
  const type = (await searchParams).type ?? "ci";
  const email = await requireEmail();
  const { L, lang } = await getL();
  if (!isDocType(type)) notFound();
  const s = await shipmentForDoc(id, email);
  if (!s) notFound();
  const m = buildDoc(type, s);
  const refCols = 3;
  return (
    <>
      <div className="page-head noprint">
        <div>
          <div className="small"><Link href={`/shipments/${id}#chungtu`}>← {s.code}</Link></div>
          <h1>{lang === "en" ? DOC_TITLE[type].en : DOC_TITLE[type].vi}</h1>
          <div className="inline small">
            {DOC_TYPES.map((t) => <Link key={t} href={`?type=${t}`} className={`btn sm ${t === type ? "" : "ghost"}`}>{lang === "en" ? DOC_TITLE[t].en : DOC_TITLE[t].vi}</Link>)}
          </div>
        </div>
        <div className="inline">
          <PrintButton label={L("In / Lưu PDF", "Print / Save PDF")} />
          <a className="btn ghost" href={`/api/docs/${id}?type=${type}`}>{L("Tải Word", "Download Word")}</a>
        </div>
      </div>
      <p className="note noprint">{L("Kiểm tra lại từng ô trước khi gửi. Ô trống: bổ sung ở mục “Bên liên quan & chứng từ”, “Dòng hàng” hoặc “Sửa” lô hàng, hoặc tải bản Word để sửa trực tiếp. Trên iPhone: bấm In → chụm 2 ngón để lưu PDF.", "Check every field before sending. Empty fields: fill them under “Parties & documents”, “Cargo lines” or Edit, or download the Word file to edit. On iPhone: Print → pinch out to save as PDF.")}</p>
      <article className="paper">
        <h2 className="paper-title">{m.title}</h2>
        <div className={`paper-grid c${m.parties.length === 3 ? 3 : 2}`}>
          {m.parties.map((p) => <div key={p.label} className="paper-box"><b>{p.label}</b><div className="pre">{p.text || " "}</div></div>)}
        </div>
        <div className={`paper-grid c${refCols}`}>
          {m.refs.map(([k, v]) => <div key={k} className="paper-box"><b>{k}</b><div className="pre">{v || " "}</div></div>)}
        </div>
        <div className="paper-scroll"><table className="paper-t">
          <thead><tr>{m.table.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{m.table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={m.table.num.includes(j) ? "num" : undefined}>{c}</td>)}</tr>)}</tbody>
          {m.table.foot && <tfoot><tr>{m.table.foot.map((c, j) => <td key={j} className={m.table.num.includes(j) ? "num" : undefined}>{c}</td>)}</tr></tfoot>}
        </table></div>
        {m.extra.map((e) => <div key={e.label} className="paper-extra"><b>{e.label}:</b><div className="pre">{e.text}</div></div>)}
        <div className="paper-sign"><b>{m.sign}</b><div className="small muted">(Signature, full name &amp; company stamp)</div></div>
      </article>
    </>
  );
}
