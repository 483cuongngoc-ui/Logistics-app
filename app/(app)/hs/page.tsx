import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { getL } from "@/lib/i18n-server";
import { num } from "@/lib/i18n";
import ConfirmButton from "@/components/ConfirmButton";
import { saveHs, deleteHs, importHsFromShipments } from "./actions";

export default async function HsPage({ searchParams }: { searchParams: Promise<{ q?: string; msg?: string; edit?: string }> }) {
  const email = await requireEmail();
  const { L, lang } = await getL();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const list = await prisma.hsCode.findMany({
    where: { userEmail: email, ...(q ? { OR: [{ code: { contains: q.replace(/[^0-9.]/g, "") || q } }, { description: { contains: q, mode: "insensitive" } }, { note: { contains: q, mode: "insensitive" } }] } : {}) },
    orderBy: { code: "asc" },
    take: 500,
  });
  const edit = sp.edit ? await prisma.hsCode.findFirst({ where: { id: sp.edit, userEmail: email } }) : null;
  const msg = sp.msg ?? "";
  const note =
    msg === "saved" ? { cls: "ok", text: L("Đã lưu mã HS.", "HS code saved.") }
    : msg === "code" ? { cls: "bad", text: L("Mã HS cần ít nhất 4 chữ số.", "HS code needs at least 4 digits.") }
    : msg === "max" ? { cls: "bad", text: L("Thư viện tối đa 2.000 mã.", "The library holds at most 2,000 codes.") }
    : msg.startsWith("imported-") ? { cls: "ok", text: L(`Đã thêm ${msg.slice(9)} mã từ các lô hàng.`, `Added ${msg.slice(9)} code(s) from your shipments.`) }
    : null;
  const pct = (n: number | null) => (n == null ? "—" : num(n, lang, 0, 2) + "%");

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{L("Thư viện mã HS", "HS code library")}</h1>
          <p className="muted">{L("Lưu mã HS, mô tả và thuế suất bạn đã tra cho từng mặt hàng; khi tạo lô hàng, chọn mã sẽ tự điền thuế suất.", "Keep the HS codes, descriptions and duty rates you have looked up; picking a code in the shipment form fills in the rates.")}</p>
        </div>
        <form action={importHsFromShipments}><button className="btn ghost" type="submit">{L("Lấy mã từ các lô đã có", "Import codes from shipments")}</button></form>
      </div>
      <p className="note small">
        {L("Thuế suất do bạn tự nhập theo Biểu thuế xuất khẩu, nhập khẩu hiện hành (và biểu thuế ưu đãi đặc biệt theo từng FTA nếu có C/O). Web không cung cấp sẵn thuế suất. Tra cứu trên ", "Rates are entered by you from the current Vietnamese export/import tariff (and FTA special preferential schedules when you have a C/O); the app does not ship any rates. Look them up on ")}
        <a href="https://www.customs.gov.vn" target="_blank" rel="noopener noreferrer">customs.gov.vn</a>
        {L(" và kiểm tra hiệu lực văn bản trước khi dùng.", " and check that the legal documents are still in force.")}
      </p>
      {note && <p><span className={`badge ${note.cls}`}>{note.text}</span></p>}
      <div className="grid g2" style={{ alignItems: "start" }}>
        <div className="card" id="form">
          <h2 style={{ marginTop: 0 }}>{edit ? L(`Sửa mã ${edit.code}`, `Edit ${edit.code}`) : L("Thêm mã HS", "Add an HS code")}</h2>
          <form action={saveHs} className="f" key={edit?.id ?? "new"}>
            <div className="fields">
              <label>{L("Mã HS", "HS code")}<input name="code" required defaultValue={edit?.code} placeholder="8536.69.99" readOnly={!!edit} /></label>
              <label>{L("Mô tả hàng hóa", "Description")}<input name="description" defaultValue={edit?.description} /></label>
              <label>{L("Thuế NK (%)", "Import duty (%)")}<input name="dutyRate" inputMode="decimal" defaultValue={edit?.dutyRate ?? ""} /></label>
              <label>{L("Thuế GTGT (%)", "VAT (%)")}<input name="vatRate" inputMode="decimal" defaultValue={edit?.vatRate ?? ""} /></label>
              <label>{L("Ghi chú (nguồn tra, FTA, giấy phép…)", "Note (source, FTA, licences…)")}<input name="note" defaultValue={edit?.note} /></label>
            </div>
            <div className="inline">
              <button className="btn" type="submit">{L("Lưu", "Save")}</button>
              {edit && <Link className="btn ghost" href="/hs">{L("Hủy", "Cancel")}</Link>}
            </div>
          </form>
        </div>
        <div className="card">
          <form className="toolbar" style={{ marginBottom: 12 }}>
            <input name="q" defaultValue={q} placeholder={L("Tìm mã hoặc mô tả…", "Search code or description…")} />
            <button className="btn ghost" type="submit">{L("Tìm", "Search")}</button>
            {q && <Link className="btn ghost" href="/hs">{L("Xóa", "Clear")}</Link>}
          </form>
          {list.length === 0 ? (
            <p className="muted small">{q ? L("Không có mã nào khớp.", "No matching codes.") : L("Chưa có mã nào.", "No codes yet.")}</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="t">
                <thead><tr><th>{L("Mã HS", "HS code")}</th><th>{L("Mô tả", "Description")}</th><th className="num">{L("NK", "Duty")}</th><th className="num">{L("GTGT", "VAT")}</th><th></th></tr></thead>
                <tbody>
                  {list.map((h) => (
                    <tr key={h.id}>
                      <td><b>{h.code}</b></td>
                      <td className="small">{h.description || "—"}{h.note && <div className="muted">{h.note}</div>}</td>
                      <td className="num small">{pct(h.dutyRate)}</td>
                      <td className="num small">{pct(h.vatRate)}</td>
                      <td>
                        <div className="inline" style={{ gap: 4, flexWrap: "nowrap" }}>
                          <Link className="btn ghost sm" href={`/hs?edit=${h.id}#form`}>{L("Sửa", "Edit")}</Link>
                          <form action={deleteHs.bind(null, h.id)}><ConfirmButton className="x" message={L(`Xóa mã ${h.code}?`, `Delete ${h.code}?`)}>×</ConfirmButton></form>
                        </div>
                      </td>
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
