import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/session";
import { getL } from "@/lib/i18n-server";
import { INCOTERMS } from "@/lib/process";
import { CURRENCIES, money } from "@/lib/payments";
import { fmtDate } from "@/lib/format";
import { groupQuotes } from "@/lib/quotes";
import ConfirmButton from "@/components/ConfirmButton";
import { addQuote, chooseQuote, deleteQuote, setQuoteStatus } from "./actions";

export default async function QuotesPage({ searchParams }: { searchParams: Promise<{ msg?: string; rfq?: string; all?: string }> }) {
  const email = await requireOwner();
  const { L, lang } = await getL();
  const sp = await searchParams;
  const [quotes, vendors] = await Promise.all([
    prisma.quote.findMany({ where: { userEmail: email }, orderBy: { createdAt: "desc" }, include: { shipment: { select: { id: true, code: true } } }, take: 1000 }),
    prisma.contact.findMany({ where: { userEmail: email, kind: { in: ["FORWARDER", "CARRIER", "TRUCKING"] } }, select: { name: true }, orderBy: { name: "asc" } }),
  ]);
  const groups = groupQuotes(quotes);
  const shown = sp.all ? groups : groups.filter((g) => !g.chosen).concat(groups.filter((g) => g.chosen).slice(0, 5));
  const last = quotes[0];
  const pre = sp.rfq ? quotes.find((q) => q.rfq === sp.rfq) ?? last : undefined;
  const msg = sp.msg === "saved" ? { cls: "ok", text: L("Đã thêm báo giá. Nhập tiếp báo giá của forwarder khác cùng tên yêu cầu để so sánh.", "Quote added. Add other forwarders' quotes under the same request name to compare.") }
    : sp.msg === "required" ? { cls: "bad", text: L("Cần nhập tên yêu cầu và đơn vị báo giá.", "Request name and vendor are required.") }
    : sp.msg === "max" ? { cls: "bad", text: L("Tối đa 3.000 báo giá.", "At most 3,000 quotes.") } : null;
  const st = (s: string) => s === "CHOSEN" ? <span className="badge ok">{L("Đã chọn", "Chosen")}</span> : s === "REJECTED" ? <span className="badge">{L("Không chọn", "Not chosen")}</span> : <span className="badge warn">{L("Đang xem xét", "Open")}</span>;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{L("Báo giá cước", "Freight quotes")}</h1>
          <p className="muted">{L("Hỏi giá nhiều forwarder/hãng tàu cho cùng một yêu cầu, so sánh tổng chi phí, thời gian vận chuyển, free time; chọn một báo giá để tạo lô hàng ngay (kèm dự toán chi phí).", "Ask several forwarders/carriers for the same request, compare total cost, transit time and free time; choose one to create the shipment (with a cost budget).")}</p>
        </div>
      </div>
      {msg && <p><span className={`badge ${msg.cls}`} role="status">{msg.text}</span></p>}
      <div className="card" style={{ marginBottom: 16 }}>
        <h2 style={{ marginTop: 0 }}>{L("Thêm báo giá", "Add a quote")}</h2>
        <form action={addQuote} className="f">
          <datalist id="rfq-list">{groups.map((g) => <option key={g.rfq} value={g.rfq} />)}</datalist>
          <datalist id="vendor-list">{vendors.map((v) => <option key={v.name} value={v.name} />)}</datalist>
          <div className="fields">
            <label>{L("Tên yêu cầu báo giá", "Request name")}<input name="rfq" list="rfq-list" required defaultValue={pre?.rfq} placeholder={L("VD: HCM-LAX 1x40HC tháng 1", "e.g. HCM-LAX 1x40HC January")} /></label>
            <label>{L("Đơn vị báo giá", "Vendor")}<input name="vendor" list="vendor-list" required placeholder={L("Forwarder / hãng tàu", "Forwarder / carrier")} /></label>
            <label>{L("Chiều", "Direction")}<select name="direction" defaultValue={pre?.direction ?? "EXPORT"}><option value="EXPORT">{L("Xuất khẩu", "Export")}</option><option value="IMPORT">{L("Nhập khẩu", "Import")}</option></select></label>
            <label>{L("Phương thức", "Mode")}<select name="mode" defaultValue={pre?.mode ?? "SEA"}><option value="SEA">{L("Đường biển", "Sea")}</option><option value="AIR">{L("Hàng không", "Air")}</option></select></label>
            <label>Incoterms<select name="incoterm" defaultValue={pre?.incoterm ?? "FOB"}>{INCOTERMS.map((i) => <option key={i.code}>{i.code}</option>)}</select></label>
            <label>{L("Nơi đi", "Origin")}<input name="origin" defaultValue={pre?.origin} placeholder="VNSGN" /></label>
            <label>{L("Nơi đến", "Destination")}<input name="destination" defaultValue={pre?.destination} placeholder="USLAX" /></label>
            <label>{L("Container / hàng", "Equipment")}<input name="equipment" defaultValue={pre?.equipment} placeholder="1x40HC / 350 kg" /></label>
            <label>{L("Loại tiền", "Currency")}<select name="currency" defaultValue={pre?.currency ?? "USD"}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label>{L("Cước chính (O/F, A/F)", "Main freight (O/F, A/F)")}<input name="freight" inputMode="decimal" /></label>
            <label>{L("Phí local (THC, D/O, Bill…)", "Local charges (THC, D/O, docs…)")}<input name="localCharges" inputMode="decimal" /></label>
            <label>{L("Phí khác (trucking, phụ phí…)", "Other (trucking, surcharges…)")}<input name="otherCharges" inputMode="decimal" /></label>
            <label>{L("Thời gian vận chuyển (ngày)", "Transit time (days)")}<input name="transitDays" inputMode="numeric" /></label>
            <label>{L("Free time (ngày)", "Free time (days)")}<input name="freeDays" inputMode="numeric" /></label>
            <label>{L("Hiệu lực đến", "Valid until")}<input name="validUntil" type="date" /></label>
            <label className="wide">{L("Ghi chú (tàu, lịch chạy, điều kiện)", "Notes (vessel, schedule, conditions)")}<input name="note" /></label>
          </div>
          <button className="btn" type="submit">{L("Thêm báo giá", "Add quote")}</button>
        </form>
      </div>
      {shown.length === 0 && <p className="muted">{L("Chưa có báo giá nào.", "No quotes yet.")}</p>}
      {shown.map((g) => (
        <div className="card" key={g.rfq} style={{ marginBottom: 16 }}>
          <h2 style={{ marginTop: 0 }}>{g.rfq} {g.chosen && <span className="badge ok">{L("Đã chọn", "Chosen")}: {g.chosen.vendor}</span>}</h2>
          {g.mixed && <p className="small muted">{L("Báo giá khác loại tiền được so sánh riêng theo từng loại tiền.", "Quotes in different currencies are compared within each currency.")}</p>}
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <thead><tr><th>{L("Đơn vị", "Vendor")}</th><th>{L("Tuyến", "Route")}</th><th className="num">{L("Cước", "Freight")}</th><th className="num">Local</th><th className="num">{L("Khác", "Other")}</th><th className="num">{L("Tổng", "Total")}</th><th className="num">{L("Ngày đi", "Transit")}</th><th className="num">Free</th><th>{L("Hiệu lực", "Valid")}</th><th>{L("Trạng thái", "Status")}</th><th></th></tr></thead>
              <tbody>
                {g.rows.map(({ q, total, cheapest, fastest, expired }) => (
                  <tr key={q.id} style={q.status === "REJECTED" ? { opacity: 0.6 } : undefined}>
                    <td><b>{q.vendor}</b>{q.note && <div className="small muted">{q.note}</div>}</td>
                    <td className="small">{q.origin || "—"} → {q.destination || "—"}<div className="muted">{q.mode === "AIR" ? "✈️" : "🚢"} {q.incoterm} · {q.equipment || "—"}</div></td>
                    <td className="num">{money(q.freight, q.currency, lang)}</td>
                    <td className="num">{money(q.localCharges, q.currency, lang)}</td>
                    <td className="num">{money(q.otherCharges, q.currency, lang)}</td>
                    <td className="num"><b>{money(total, q.currency, lang)}</b>{cheapest && <div><span className="badge ok">{L("Rẻ nhất", "Cheapest")}</span></div>}</td>
                    <td className="num">{q.transitDays ?? "—"}{fastest && <div><span className="badge imp">{L("Nhanh nhất", "Fastest")}</span></div>}</td>
                    <td className="num">{q.freeDays ?? "—"}</td>
                    <td className="small">{fmtDate(q.validUntil)}{expired && <div><span className="badge bad">{L("Hết hạn", "Expired")}</span></div>}</td>
                    <td>{st(q.status)}{q.shipment && <div className="small"><Link href={`/shipments/${q.shipment.id}`}>{q.shipment.code}</Link></div>}</td>
                    <td>
                      <div className="inline" style={{ gap: 4, flexWrap: "nowrap" }}>
                        {q.status !== "CHOSEN" && !g.chosen && <form action={chooseQuote.bind(null, q.id)}><ConfirmButton className="btn sm" message={L(`Chọn báo giá của ${q.vendor} và tạo lô hàng mới?`, `Choose ${q.vendor}'s quote and create a new shipment?`)}>{L("Chọn → tạo lô", "Choose → shipment")}</ConfirmButton></form>}
                        {q.status === "OPEN" && <form action={setQuoteStatus.bind(null, q.id, "REJECTED")}><button className="btn ghost sm" type="submit">{L("Loại", "Reject")}</button></form>}
                        {q.status === "REJECTED" && !g.chosen && <form action={setQuoteStatus.bind(null, q.id, "OPEN")}><button className="btn ghost sm" type="submit">{L("Xem lại", "Reopen")}</button></form>}
                        <form action={deleteQuote.bind(null, q.id)}><ConfirmButton className="x" message={L("Xóa báo giá này?", "Delete this quote?")}>×</ConfirmButton></form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      {!sp.all && groups.filter((g) => g.chosen).length > 5 && <p><Link href="/quotes?all=1">{L("Xem tất cả yêu cầu đã chọn", "Show all completed requests")}</Link></p>}
    </>
  );
}
