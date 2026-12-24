import Link from "next/link";
import { prisma } from "@/lib/db";
import { mkL, num, type Lang } from "@/lib/i18n";
import { fmtDate, inputDate, usd, vnd } from "@/lib/format";
import { contactKind, contactBlock } from "@/lib/contacts";
import { readPackages, readContainers, packageTotals } from "@/lib/cargo";
import { readDocInfo, DOC_TYPES, DOC_TITLE } from "@/lib/docgen";
import { readLc, requiredDocs, checkLc, COMMON_DISCREPANCIES, PAY_TERMS } from "@/lib/paycheck";
import { readBudget, suggestBudget, pnl } from "@/lib/pnl";
import { calcImport } from "@/lib/calc";
import { CURRENCIES, money } from "@/lib/payments";
import type { FxTable } from "@/lib/fx";
import { docName } from "@/lib/process";
import { PackagesEditor, ContainersEditor, BudgetEditor } from "@/components/CargoEditors";
import { saveParties, savePackages, saveContainers, saveBudget, saveLc, addRequiredDocs } from "../extra-actions";

type Contact = { id: string; kind: string; name: string; address: string; country: string; taxId: string; contactName: string; phone: string; email: string };
type S = {
  id: string; code: string; direction: string; mode: string; incoterm: string; origin: string; destination: string; cargo: string; hsCode: string;
  etd: Date | null; cutoff: Date | null; invoiceValue: number; freight: number; insurance: number; otherCosts: number; dutyRate: number; vatRate: number; exchangeRate: number;
  paymentTerm: string; shipperId: string | null; consigneeId: string | null; docInfo: unknown; packages: unknown; containers: unknown; lc: unknown; budget: unknown;
  documents: { name: string; received: boolean }[]; payments: { kind: string; amount: number; currency: string; paidAt: Date | null; vndRate: number | null }[];
};

const LEVEL_ICON = { ok: "✓", warn: "!", bad: "✗" } as const;

export default async function Extras({ s, owner, canEdit, lang, fxt }: { s: S; owner: string; canEdit: boolean; lang: Lang; fxt: FxTable | null }) {
  const L = mkL(lang);
  const ids = [s.shipperId, s.consigneeId].filter(Boolean) as string[];
  const contacts: Contact[] = canEdit
    ? await prisma.contact.findMany({ where: { userEmail: owner }, orderBy: [{ kind: "asc" }, { name: "asc" }], take: 2000 })
    : ids.length ? await prisma.contact.findMany({ where: { id: { in: ids } } }) : [];
  const byId = new Map(contacts.map((c) => [c.id, c]));
  const shipper = s.shipperId ? byId.get(s.shipperId) : undefined;
  const consignee = s.consigneeId ? byId.get(s.consigneeId) : undefined;
  const info = readDocInfo(s.docInfo);
  const pk = readPackages(s.packages);
  const cs = readContainers(s.containers);
  const t = packageTotals(pk);
  const lc = readLc(s.lc);
  const term = s.paymentTerm || "";
  const req = requiredDocs(term || "T/T", s.incoterm, s.mode, s.direction, lang);
  const lower = s.documents.map((d) => ({ n: d.name.toLowerCase(), received: d.received }));
  const findDoc = (name: string) => { const k = name.toLowerCase().split(" (")[0]; return lower.find((d) => d.n.includes(k) || k.includes(d.n)); };
  const missing = req.filter((r) => !findDoc(r.name));
  const notReceived = req.filter((r) => { const d = findDoc(r.name); return !d || !d.received; }).map((r) => r.name);
  const checks = term === "L/C" ? checkLc(lc, { etd: s.etd, origin: s.origin, destination: s.destination, invoiceValue: s.invoiceValue, invoiceCurrency: info.currency, invoiceAmount: t.amount, missingDocs: notReceived }, new Date(), lang) : [];
  const budget = readBudget(s.budget);
  const p = pnl(budget, s.payments, fxt, s.exchangeRate);
  const fx = s.exchangeRate;
  const landed = s.direction === "IMPORT" ? calcImport(s).landedCost : 0;
  const perUnit = landed && t.qty > 0 && t.sameUnit ? landed / t.qty : 0;
  const options = (kinds: string[]) => {
    const pref = contacts.filter((c) => kinds.includes(c.kind));
    const rest = contacts.filter((c) => !kinds.includes(c.kind));
    return [...pref, ...rest].map((c) => <option key={c.id} value={c.id}>{c.name} · {contactKind(c.kind, lang)}</option>);
  };
  const usdOrDash = (v: number) => usd(Math.round(v * 100) / 100, lang);
  const vndOrDash = (v: number) => vnd(v, lang);
  const otherText = (o: Record<string, number>) => Object.entries(o).map(([c, v]) => money(v, c, lang)).join(" + ");

  return (
    <>
      <div className="card" style={{ marginTop: 16 }} id="chungtu">
        <h2>{L("Bên liên quan & tạo chứng từ", "Parties & documents")}</h2>
        <div className="inline" style={{ marginBottom: 12, flexWrap: "wrap" }}>
          {DOC_TYPES.map((d) => (
            <span key={d} className="inline" style={{ gap: 4 }}>
              <Link className="btn sm" href={`/shipments/${s.id}/print?type=${d}`}>🖨 {lang === "en" ? DOC_TITLE[d].en : DOC_TITLE[d].vi}</Link>
              <a className="btn ghost sm" href={`/api/docs/${s.id}?type=${d}`} title={L("Tải file Word để sửa", "Download Word to edit")}>Word</a>
            </span>
          ))}
        </div>
        <p className="small muted" style={{ marginTop: 0 }}>{L("Chứng từ lấy dữ liệu từ lô hàng, bên liên quan và bảng dòng hàng bên dưới. Nhập một lần, in ra Invoice, Packing List, SLI, Booking khớp số liệu với nhau.", "Documents are filled from the shipment, the parties and the cargo lines below. Enter once; the Invoice, Packing List, SLI and Booking stay consistent.")}</p>
        {canEdit ? (
          <form action={saveParties.bind(null, s.id)} className="f">
            <div className="fields">
              <label>{L("Người gửi hàng (Shipper / Seller)", "Shipper / Seller")}
                <select name="shipperId" defaultValue={s.shipperId ?? ""}><option value="">{L("— Chọn từ danh bạ —", "— Pick a contact —")}</option>{options(["SHIPPER", "SUPPLIER"])}</select>
              </label>
              <label>{L("Người nhận hàng (Consignee / Buyer)", "Consignee / Buyer")}
                <select name="consigneeId" defaultValue={s.consigneeId ?? ""}><option value="">{L("— Chọn từ danh bạ —", "— Pick a contact —")}</option>{options(["CONSIGNEE", "CUSTOMER"])}</select>
              </label>
              <label>{L("Phương thức thanh toán", "Payment terms")}
                <select name="paymentTerm" defaultValue={term}><option value="">—</option>{PAY_TERMS.map((x) => <option key={x}>{x}</option>)}</select>
              </label>
              <label>{L("Cut-off (hạn hạ hàng / SI)", "Cut-off (cargo / SI)")}<input type="date" name="cutoff" defaultValue={inputDate(s.cutoff)} /></label>
              <label>{L("Số hóa đơn (Invoice No.)", "Invoice No.")}<input name="invoiceNo" defaultValue={info.invoiceNo} /></label>
              <label>{L("Ngày hóa đơn", "Invoice date")}<input type="date" name="invoiceDate" defaultValue={info.invoiceDate} /></label>
              <label>{L("Số hợp đồng", "Contract No.")}<input name="contractNo" defaultValue={info.contractNo} /></label>
              <label>{L("Loại tiền hóa đơn", "Invoice currency")}<select name="currency" defaultValue={info.currency}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
              <label className="wide">Notify party<textarea name="notify" rows={2} defaultValue={info.notify} placeholder="SAME AS CONSIGNEE" /></label>
              <label className="wide">{L("Ký mã hiệu (Shipping marks)", "Shipping marks")}<textarea name="marks" rows={2} defaultValue={info.marks} placeholder="ABC / PO 123 / MADE IN VIETNAM / C/NO. 1-100" /></label>
              <label className="wide">{L("Ghi chú trên chứng từ (xuất xứ, chỉ dẫn đặc biệt…)", "Remarks on documents (origin, special instructions…)")}<textarea name="remarks" rows={2} defaultValue={info.remarks} /></label>
            </div>
            <div className="inline">
              <button className="btn" type="submit">{L("Lưu", "Save")}</button>
              {contacts.length === 0 && <Link className="small" href="/contacts">{L("Chưa có đối tác: thêm trong Danh bạ đối tác →", "No contacts yet: add them in Contacts →")}</Link>}
            </div>
          </form>
        ) : (
          <dl className="dl">
            <dt>Shipper</dt><dd style={{ whiteSpace: "pre-wrap" }}>{contactBlock(shipper) || "—"}</dd>
            <dt>Consignee</dt><dd style={{ whiteSpace: "pre-wrap" }}>{contactBlock(consignee) || "—"}</dd>
            <dt>{L("Thanh toán", "Payment")}</dt><dd>{term || "—"}</dd>
            <dt>Cut-off</dt><dd>{fmtDate(s.cutoff)}</dd>
            <dt>Invoice</dt><dd>{info.invoiceNo || "—"} {info.invoiceDate && `· ${info.invoiceDate.split("-").reverse().join("/")}`}</dd>
          </dl>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }} id="donghang">
        <h2>{L("Dòng hàng (kiện, số lượng, trọng lượng, kích thước)", "Cargo lines (packages, quantity, weight, dimensions)")}</h2>
        <div className="grid g4" style={{ marginBottom: 12 }}>
          <div className="kpi"><div className="l">{L("Số kiện", "Packages")}</div><div className="v">{num(t.pkgs, lang)}</div></div>
          <div className="kpi"><div className="l">G.W / N.W</div><div className="v" style={{ fontSize: 18 }}>{num(t.gw, lang, 0, 2)} / {num(t.nw, lang, 0, 2)} kg</div></div>
          <div className="kpi"><div className="l">{L("Thể tích", "Volume")}</div><div className="v" style={{ fontSize: 18 }}>{num(t.cbm, lang, 3)} CBM</div>{s.mode === "AIR" && t.cbm > 0 && <div className="small muted">{L("KL thể tích", "Vol. weight")} {num(Math.max(t.cbm * 167, t.gw), lang, 0, 1)} kg</div>}</div>
          <div className="kpi"><div className="l">{L("Trị giá theo dòng hàng", "Value from lines")}</div><div className="v" style={{ fontSize: 18 }}>{money(t.amount, info.currency, lang)}</div>
            {t.amount > 0 && s.invoiceValue > 0 && Math.abs(t.amount - s.invoiceValue) > 0.5 && info.currency === "USD" && <span className="badge warn">{L(`Khác giá trị hóa đơn ${usd(s.invoiceValue, lang)}`, `Differs from invoice value ${usd(s.invoiceValue, lang)}`)}</span>}</div>
        </div>
        {perUnit > 0 && (
          <p className="note">{L("Giá vốn nhập kho ước tính / đơn vị", "Estimated landed cost per unit")}: <b>{usdOrDash(perUnit)}</b>{fx > 0 && <> ≈ <b>{vnd(perUnit * fx, lang)}</b></>} / {t.units[0]} {L(`(tổng ${usd(Math.round(landed * 100) / 100, lang)} ÷ ${num(t.qty, lang)} ${t.units[0]}; xem bảng thuế và chi phí ở trên)`, `(total ${usd(Math.round(landed * 100) / 100, lang)} ÷ ${num(t.qty, lang)} ${t.units[0]}; see the cost table above)`)}</p>
        )}
        {canEdit ? (
          <form action={savePackages.bind(null, s.id)}>
            <PackagesEditor initial={pk as unknown as Record<string, unknown>[]} lang={lang} currency={info.currency} />
            <button className="btn" type="submit" style={{ marginTop: 8 }}>{L("Lưu dòng hàng", "Save cargo lines")}</button>
          </form>
        ) : pk.length === 0 ? <p className="muted">—</p> : (
          <div style={{ overflowX: "auto" }}><table className="t"><thead><tr><th>{L("Mô tả", "Description")}</th><th className="num">{L("Kiện", "Pkgs")}</th><th className="num">{L("Số lượng", "Qty")}</th><th className="num">G.W</th></tr></thead>
            <tbody>{pk.map((x, i) => <tr key={i}><td>{x.desc}</td><td className="num">{num(x.pkgs, lang)} {x.pkgType}</td><td className="num">{num(x.qty, lang)} {x.unit}</td><td className="num">{num(x.gw, lang, 0, 2)}</td></tr>)}</tbody></table></div>
        )}
        {s.mode === "SEA" && (
          <>
            <h3 style={{ marginTop: 20 }}>{L("Container, seal, VGM", "Containers, seals, VGM")}</h3>
            {canEdit ? (
              <form action={saveContainers.bind(null, s.id)}>
                <ContainersEditor initial={cs as unknown as Record<string, unknown>[]} lang={lang} />
                <button className="btn" type="submit" style={{ marginTop: 8 }}>{L("Lưu container", "Save containers")}</button>
              </form>
            ) : cs.length === 0 ? <p className="muted">—</p> : (
              <table className="t"><thead><tr><th>{L("Số container", "Container")}</th><th>{L("Loại", "Type")}</th><th>Seal</th><th className="num">VGM</th></tr></thead>
                <tbody>{cs.map((c, i) => <tr key={i}><td>{c.no}</td><td>{c.type}</td><td>{c.seal}</td><td className="num">{num(c.vgm, lang)}</td></tr>)}</tbody></table>
            )}
            <p className="small muted">{L("Tính số thùng xếp vừa container: ", "How many cartons fit a container: ")}<Link href="/calculator#xephang">{L("Tính toán → Xếp hàng vào container", "Tools → Container loading")}</Link></p>
          </>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }} id="thanhtoan">
        <h2>{L("Bộ chứng từ theo phương thức thanh toán", "Document set by payment terms")} {term && <span className="badge">{term}</span>}</h2>
        {!term && <p className="small muted">{L("Chọn phương thức thanh toán ở mục “Bên liên quan & tạo chứng từ” để có checklist chính xác. Đang hiện mặc định theo T/T.", "Pick the payment terms under “Parties & documents” for an exact checklist. Showing T/T by default.")}</p>}
        <ul className="check-list">
          {req.map((r) => {
            const d = findDoc(r.name);
            return (
              <li key={r.name}>
                <span className={`badge ${d?.received ? "ok" : d ? "warn" : "bad"}`} style={{ minWidth: 22, textAlign: "center" }}>{d?.received ? "✓" : d ? "…" : "✗"}</span>
                <div style={{ flex: 1 }}><b>{docName(r.name, lang)}</b><div className="small muted">{r.why}</div></div>
                <span className="small">{d?.received ? L("Đã có", "Received") : d ? L("Chưa nhận", "Pending") : L("Chưa có trong checklist", "Not in checklist")}</span>
              </li>
            );
          })}
        </ul>
        {canEdit && missing.length > 0 && (
          <form action={addRequiredDocs.bind(null, s.id)} style={{ marginTop: 8 }}>
            <button className="btn ghost" type="submit">{L(`Thêm ${missing.length} chứng từ còn thiếu vào checklist`, `Add ${missing.length} missing document(s) to the checklist`)}</button>
          </form>
        )}
        {term === "L/C" && (
          <>
            <h3 style={{ marginTop: 20 }}>{L("Thông tin L/C và kiểm tra bất hợp lệ", "L/C details and discrepancy check")}</h3>
            {checks.length > 0 && (
              <ul className="check-list" style={{ marginBottom: 12 }}>
                {checks.map((c, i) => <li key={i}><span className={`badge ${c.level}`} style={{ minWidth: 22, textAlign: "center" }}>{LEVEL_ICON[c.level]}</span><span>{c.text}</span></li>)}
              </ul>
            )}
            {canEdit ? (
              <form action={saveLc.bind(null, s.id)} className="f">
                <div className="fields">
                  <label>{L("Số L/C", "L/C No.")}<input name="no" defaultValue={lc.no} /></label>
                  <label>{L("Ngân hàng phát hành", "Issuing bank")}<input name="bank" defaultValue={lc.bank} /></label>
                  <label>{L("Ngày phát hành", "Issue date")}<input type="date" name="issueDate" defaultValue={lc.issueDate} /></label>
                  <label>{L("Ngày hết hạn", "Expiry date")}<input type="date" name="expiry" defaultValue={lc.expiry} /></label>
                  <label>{L("Nơi hết hạn", "Place of expiry")}<input name="expiryPlace" defaultValue={lc.expiryPlace} /></label>
                  <label>{L("Giao hàng chậm nhất", "Latest shipment date")}<input type="date" name="latestShipment" defaultValue={lc.latestShipment} /></label>
                  <label>{L("Thời hạn xuất trình (ngày)", "Presentation period (days)")}<input name="presentationDays" inputMode="numeric" defaultValue={lc.presentationDays} /></label>
                  <label>{L("Số tiền L/C", "L/C amount")}<input name="amount" inputMode="decimal" defaultValue={lc.amount || ""} /></label>
                  <label>{L("Loại tiền", "Currency")}<select name="currency" defaultValue={lc.currency}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
                  <label>{L("Dung sai (%)", "Tolerance (%)")}<input name="tolerance" inputMode="decimal" defaultValue={lc.tolerance || ""} placeholder="5" /></label>
                  <label>{L("Giao hàng từng phần", "Partial shipment")}<select name="partial" defaultValue={lc.partial}><option value="">—</option><option value="ALLOWED">{L("Cho phép", "Allowed")}</option><option value="PROHIBITED">{L("Không cho phép", "Prohibited")}</option></select></label>
                  <label>{L("Chuyển tải", "Transhipment")}<select name="transhipment" defaultValue={lc.transhipment}><option value="">—</option><option value="ALLOWED">{L("Cho phép", "Allowed")}</option><option value="PROHIBITED">{L("Không cho phép", "Prohibited")}</option></select></label>
                  <label>{L("Cảng xếp hàng theo L/C", "Port of loading (L/C)")}<input name="portLoading" defaultValue={lc.portLoading} /></label>
                  <label>{L("Cảng dỡ hàng theo L/C", "Port of discharge (L/C)")}<input name="portDischarge" defaultValue={lc.portDischarge} /></label>
                  <label>{L("Số bản gốc B/L yêu cầu", "B/L originals required")}<input name="originals" inputMode="numeric" defaultValue={lc.originals} /></label>
                  <label className="wide">{L("Mô tả hàng hóa theo L/C (45A) — chép nguyên văn", "Goods description (45A) — copy verbatim")}<textarea name="goodsDesc" rows={2} defaultValue={lc.goodsDesc} /></label>
                </div>
                <button className="btn" type="submit">{L("Lưu và kiểm tra", "Save and check")}</button>
              </form>
            ) : lc.no && <p className="small">L/C {lc.no} · {lc.bank} · {L("hết hạn", "expires")} {lc.expiry || "—"}</p>}
            <details style={{ marginTop: 12 }}>
              <summary>{L("Các lỗi bất hợp lệ thường gặp cần tự rà (UCP 600)", "Common discrepancies to self-check (UCP 600)")}</summary>
              <ul className="small">{COMMON_DISCREPANCIES(lang).map((x) => <li key={x}>{x}</li>)}</ul>
              {lc.goodsDesc && <p className="small">{L("Mô tả trên hóa đơn phải tương ứng với L/C: ", "Invoice description must correspond to the L/C: ")}<i>{lc.goodsDesc}</i></p>}
            </details>
          </>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }} id="laiLo">
        <h2>{L("Lãi/lỗ của lô (dự toán so với thực tế)", "Shipment P&L (budget vs actual)")}</h2>
        <p className="small muted" style={{ marginTop: 0 }}>{L("Thực tế lấy từ mục Công nợ: phải thu = doanh thu, phải trả = chi phí. Mọi số quy về VND: khoản đã thanh toán dùng tỷ giá chốt ngày thanh toán; khoản chưa thanh toán và dự toán tạm tính theo tỷ giá tham khảo hôm nay", "Actuals come from Payables & receivables: receivable = revenue, payable = cost. Everything is in VND: paid items use the rate locked on the payment date; unpaid items and the budget use today's reference rate")}{fxt ? ` (1 USD = ${num(fxt.rates.VND, lang, 0, 0)} ₫)` : fx > 0 ? L(` (chưa lấy được tỷ giá tham khảo, USD dùng tỷ giá của lô ${num(fx, lang)})`, ` (reference rates unavailable; USD uses the shipment rate ${num(fx, lang)})`) : L(" (chưa có tỷ giá)", " (no rate)")}.{p.lockedCount > 0 && L(` ${p.lockedCount} khoản đã chốt tỷ giá.`, ` ${p.lockedCount} item(s) at locked rates.`)}</p>
        <div style={{ overflowX: "auto" }}>
          <table className="t">
            <thead><tr><th></th><th className="num">{L("Dự toán", "Budget")}</th><th className="num">{L("Thực tế", "Actual")}</th><th className="num">{L("Chênh lệch", "Variance")}</th></tr></thead>
            <tbody>
              <tr><td>{L("Doanh thu", "Revenue")}</td><td className="num">{vndOrDash(p.estRev.vnd)}</td><td className="num">{vndOrDash(p.actRev.vnd)}</td><td className="num">{vndOrDash(p.actRev.vnd - p.estRev.vnd)}</td></tr>
              <tr><td>{L("Chi phí", "Cost")}</td><td className="num">{vndOrDash(p.estCost.vnd)}</td><td className="num">{vndOrDash(p.actCost.vnd)}</td><td className="num"><span className={p.costVariance > 0.5 ? "badge bad" : undefined}>{vndOrDash(p.costVariance)}</span></td></tr>
              <tr className="total"><td>{L("Lãi gộp", "Gross profit")}</td><td className="num">{vndOrDash(p.estProfit)}{p.estMargin != null && <div className="small muted">{num(p.estMargin, lang, 1)}%</div>}</td><td className="num"><span className={`badge ${p.actProfit < 0 ? "bad" : "ok"}`}>{vndOrDash(p.actProfit)}</span>{p.actMargin != null && <div className="small muted">{num(p.actMargin, lang, 1)}%</div>}</td><td className="num">{vndOrDash(p.actProfit - p.estProfit)}</td></tr>
            </tbody>
          </table>
        </div>
        {p.unconverted && <p className="small"><span className="badge warn">{L("Có khoản bằng ngoại tệ khác chưa quy đổi", "Some amounts in other currencies are not converted")}</span> {[["estRev", L("DT dự toán", "Budget rev.")], ["estCost", L("CP dự toán", "Budget cost")], ["actRev", L("DT thực tế", "Actual rev.")], ["actCost", L("CP thực tế", "Actual cost")]].map(([k, lbl]) => { const o = (p as unknown as Record<string, { other: Record<string, number> }>)[k].other; return Object.keys(o).length ? <span key={k} className="small">{lbl}: {otherText(o)}. </span> : null; })}</p>}
        {s.direction === "IMPORT" && p.actRev.vnd === 0 && <p className="small muted">{L("Hàng nhập để bán: thêm khoản “Phải thu” (tiền bán hàng) hoặc dòng doanh thu dự toán để xem lãi gộp. Nếu chỉ theo dõi chi phí, xem cột Chi phí.", "Imports for resale: add a receivable (sales) or a budget revenue line to see gross profit. If you only track costs, read the Cost row.")}</p>}
        {canEdit && (
          <details style={{ marginTop: 8 }}>
            <summary>{L("Sửa dự toán", "Edit budget")}{budget.length === 0 && L(" (gợi ý từ chi phí đã nhập)", " (suggested from entered costs)")}</summary>
            <form action={saveBudget.bind(null, s.id)} style={{ marginTop: 8 }}>
              <BudgetEditor initial={(budget.length ? budget : suggestBudget(s, lang === "en")) as unknown as Record<string, unknown>[]} lang={lang} />
              <button className="btn" type="submit" style={{ marginTop: 8 }}>{L("Lưu dự toán", "Save budget")}</button>
            </form>
          </details>
        )}
      </div>
    </>
  );
}
