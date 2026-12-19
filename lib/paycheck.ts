/**
 * Checklist bộ chứng từ theo phương thức thanh toán (T/T, L/C, D/P, D/A, CAD) và kiểm tra tự động
 * các lỗi bất hợp lệ thường gặp của bộ chứng từ L/C (UCP 600). Mang tính hướng dẫn, không thay thế
 * việc đọc kỹ điều khoản L/C thực tế.
 */
import { mkL, type Lang } from "./i18n";
import { daysBetween } from "./format";

export const PAY_TERMS = ["T/T", "L/C", "D/P", "D/A", "CAD"];

export interface LcInfo {
  no: string; bank: string; issueDate: string; expiry: string; expiryPlace: string; latestShipment: string;
  presentationDays: number; amount: number; currency: string; tolerance: number;
  partial: string; transhipment: string; portLoading: string; portDischarge: string; goodsDesc: string;
  originals: number; // số bản gốc B/L yêu cầu (thường 3/3)
}

const s = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const n = (v: unknown) => { const x = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(x) && x >= 0 ? x : 0; };
const d = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(s(v)) ? s(v) : "");

export function readLc(v: unknown): LcInfo {
  const r = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return {
    no: s(r.no, 40), bank: s(r.bank, 120), issueDate: d(r.issueDate), expiry: d(r.expiry), expiryPlace: s(r.expiryPlace, 60),
    latestShipment: d(r.latestShipment), presentationDays: n(r.presentationDays) || 21, amount: n(r.amount), currency: s(r.currency, 3).toUpperCase() || "USD",
    tolerance: n(r.tolerance), partial: s(r.partial, 12), transhipment: s(r.transhipment, 12), portLoading: s(r.portLoading, 80),
    portDischarge: s(r.portDischarge, 80), goodsDesc: s(r.goodsDesc, 1000), originals: n(r.originals) || 3,
  };
}

export interface DocReq { name: string; why: string }

/** Chứng từ cần có theo phương thức thanh toán, điều kiện giao hàng và phương thức vận tải. */
export function requiredDocs(term: string, incoterm: string, mode: string, direction: string, lang: Lang = "vi"): DocReq[] {
  const L = mkL(lang);
  const air = mode === "AIR";
  const tdoc = air ? "Air Waybill (AWB)" : "Bill of Lading (B/L)";
  const list: DocReq[] = [
    { name: "Commercial Invoice", why: L("Luôn cần: căn cứ thanh toán và khai hải quan", "Always required: basis for payment and customs") },
    { name: "Packing List", why: L("Luôn cần: chi tiết đóng gói, trọng lượng, số kiện", "Always required: packing, weights, number of packages") },
  ];
  if (term === "L/C") {
    list.push(
      { name: "Bill of Exchange (Draft)", why: L("Hối phiếu ký phát đòi tiền ngân hàng phát hành/chỉ định (nếu L/C yêu cầu)", "Draft drawn on the issuing/nominated bank (if the L/C calls for it)") },
      { name: tdoc, why: air ? L("AWB ghi người nhận theo L/C (thường là ngân hàng phát hành)", "AWB consigned as the L/C requires (often the issuing bank)") : L("Trọn bộ bản gốc, sạch, đã xếp hàng (clean on board), lập theo lệnh (to order) như L/C quy định", "Full set of originals, clean on board, made out 'to order' as the L/C requires") },
      { name: "Certificate of Origin (C/O)", why: L("Thường được L/C yêu cầu; cũng cần để hưởng thuế ưu đãi", "Usually required by L/Cs; also needed for preferential duty") },
      { name: "Beneficiary's Certificate", why: L("Xác nhận của người hưởng (VD: đã gửi bộ chứng từ không chuyển nhượng cho người mua)", "Beneficiary's statement (e.g. non-negotiable documents sent to the buyer)") },
    );
  } else if (term === "D/P" || term === "D/A") {
    list.push(
      { name: "Bill of Exchange (Draft)", why: term === "D/P" ? L("Hối phiếu trả ngay: người mua trả tiền mới nhận chứng từ", "Sight draft: buyer pays to obtain the documents") : L("Hối phiếu có kỳ hạn: người mua ký chấp nhận mới nhận chứng từ", "Usance draft: buyer accepts it to obtain the documents") },
      { name: tdoc, why: L("Bản gốc gửi qua ngân hàng thu hộ (URC 522)", "Originals sent through the collecting bank (URC 522)") },
      { name: "Collection Instruction", why: L("Chỉ thị nhờ thu gửi ngân hàng chuyển", "Collection instruction to the remitting bank") },
    );
  } else if (term === "CAD") {
    list.push({ name: tdoc, why: L("Giao chứng từ khi người mua trả tiền tại ngân hàng/đại lý", "Documents released against payment at the bank/agent") });
  } else {
    list.push({ name: tdoc, why: L("T/T: thường điện giao hàng (telex release / surrendered B/L) sau khi nhận đủ tiền", "T/T: usually telex release / surrendered B/L after full payment") });
  }
  if (["CIF", "CIP"].includes(incoterm)) list.push({ name: "Insurance Certificate", why: L("CIF/CIP: người bán mua bảo hiểm, tối thiểu 110% giá trị hóa đơn", "CIF/CIP: seller insures, at least 110% of the invoice value") });
  if (direction === "IMPORT") list.push({ name: "Customs Declaration", why: L("Tờ khai hải quan nhập khẩu", "Import customs declaration") });
  return list;
}

/** Các lỗi bất hợp lệ thường gặp (để tự rà trước khi xuất trình). */
export const COMMON_DISCREPANCIES = (lang: Lang = "vi") => {
  const L = mkL(lang);
  return [
    L("Mô tả hàng trên hóa đơn không khớp đúng mô tả trong L/C", "Goods description on the invoice does not correspond to the L/C"),
    L("Tên, địa chỉ người mua/người bán khác L/C (sai chính tả, thiếu chữ)", "Buyer/seller names or addresses differ from the L/C (spelling, missing words)"),
    L("Ngày giao hàng (ngày on board) sau ngày giao hàng chậm nhất", "Shipment (on-board) date later than the latest shipment date"),
    L("Xuất trình quá 21 ngày sau ngày giao hàng hoặc sau ngày hết hạn L/C", "Presented more than 21 days after shipment or after the L/C expiry"),
    L("Số tiền hóa đơn vượt số tiền L/C (ngoài dung sai cho phép)", "Invoice amount exceeds the L/C amount (beyond tolerance)"),
    L("B/L có ghi chú xấu (không “clean”), thiếu ghi chú on board, thiếu số bản gốc", "B/L is claused (not clean), lacks an on-board notation, or is missing originals"),
    L("Cảng xếp/dỡ trên B/L khác L/C; giao hàng từng phần/chuyển tải khi L/C cấm", "Ports on the B/L differ from the L/C; partial shipment/transhipment when prohibited"),
    L("Thiếu chữ ký, thiếu số bản, chứng từ bảo hiểm ghi ngày sau ngày giao hàng", "Missing signatures or copies; insurance dated after the shipment date"),
  ];
};

export type CheckLevel = "ok" | "warn" | "bad";
export interface CheckResult { level: CheckLevel; text: string }

const norm = (x: string) => x.toUpperCase().replace(/[^A-Z0-9]/g, "");
const near = (a: string, b: string) => !a || !b || norm(a).includes(norm(b)) || norm(b).includes(norm(a));

/** Kiểm tra tự động bộ chứng từ L/C theo dữ liệu lô hàng. */
export function checkLc(
  lc: LcInfo,
  sh: { etd: Date | null; origin: string; destination: string; invoiceValue: number; invoiceCurrency: string; invoiceAmount: number; missingDocs: string[] },
  today = new Date(),
  lang: Lang = "vi",
): CheckResult[] {
  const L = mkL(lang);
  const out: CheckResult[] = [];
  const day = (v: string) => (v ? new Date(v + "T00:00:00Z") : null);
  const fmt = (x: Date) => x.toISOString().slice(0, 10).split("-").reverse().join("/");
  const exp = day(lc.expiry), latest = day(lc.latestShipment);
  if (!lc.no) out.push({ level: "warn", text: L("Chưa nhập số L/C", "L/C number not entered") });
  if (!exp) out.push({ level: "warn", text: L("Chưa nhập ngày hết hạn L/C", "L/C expiry date not entered") });
  else if (exp < today) out.push({ level: "bad", text: L(`L/C đã hết hạn ngày ${fmt(exp)}`, `The L/C expired on ${fmt(exp)}`) });
  if (latest && sh.etd) {
    out.push(sh.etd > latest
      ? { level: "bad", text: L(`ETD ${fmt(sh.etd)} sau ngày giao hàng chậm nhất ${fmt(latest)} → cần tu chỉnh L/C`, `ETD ${fmt(sh.etd)} is after the latest shipment date ${fmt(latest)} → L/C amendment needed`) }
      : { level: "ok", text: L(`ETD trong hạn giao hàng (chậm nhất ${fmt(latest)})`, `ETD within the latest shipment date (${fmt(latest)})`) });
  }
  if (sh.etd && exp) {
    const byDays = new Date(sh.etd.getTime() + lc.presentationDays * 86400000);
    const deadline = byDays < exp ? byDays : exp;
    const left = daysBetween(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())), deadline);
    out.push({
      level: deadline < sh.etd ? "bad" : left < 0 ? "bad" : left <= 5 ? "warn" : "ok",
      text: L(`Hạn xuất trình bộ chứng từ: ${fmt(deadline)} (${lc.presentationDays} ngày sau giao hàng, không quá hạn L/C)${left >= 0 ? ` · còn ${left} ngày` : ` · đã quá ${-left} ngày`}`,
        `Presentation deadline: ${fmt(deadline)} (${lc.presentationDays} days after shipment, within L/C validity)${left >= 0 ? ` · ${left} day(s) left` : ` · ${-left} day(s) overdue`}`),
    });
  }
  const amt = sh.invoiceAmount || sh.invoiceValue;
  if (lc.amount && amt) {
    const max = lc.amount * (1 + lc.tolerance / 100);
    out.push(amt > max + 0.005
      ? { level: "bad", text: L(`Trị giá hóa đơn ${amt.toFixed(2)} vượt số tiền L/C ${max.toFixed(2)} ${lc.currency} (kể cả dung sai ${lc.tolerance}%)`, `Invoice value ${amt.toFixed(2)} exceeds the L/C amount ${max.toFixed(2)} ${lc.currency} (incl. ${lc.tolerance}% tolerance)`) }
      : { level: "ok", text: L(`Trị giá hóa đơn trong số tiền L/C (${max.toFixed(2)} ${lc.currency})`, `Invoice value within the L/C amount (${max.toFixed(2)} ${lc.currency})`) });
  }
  if (lc.currency && sh.invoiceCurrency && lc.currency !== sh.invoiceCurrency) out.push({ level: "bad", text: L(`Loại tiền hóa đơn (${sh.invoiceCurrency}) khác L/C (${lc.currency})`, `Invoice currency (${sh.invoiceCurrency}) differs from the L/C (${lc.currency})`) });
  if (!near(lc.portLoading, sh.origin)) out.push({ level: "warn", text: L(`Cảng xếp hàng của lô (${sh.origin}) có vẻ khác L/C (${lc.portLoading})`, `Port of loading (${sh.origin}) seems to differ from the L/C (${lc.portLoading})`) });
  if (!near(lc.portDischarge, sh.destination)) out.push({ level: "warn", text: L(`Cảng dỡ hàng của lô (${sh.destination}) có vẻ khác L/C (${lc.portDischarge})`, `Port of discharge (${sh.destination}) seems to differ from the L/C (${lc.portDischarge})`) });
  if (sh.missingDocs.length) out.push({ level: "warn", text: L(`Còn thiếu chứng từ: ${sh.missingDocs.join(", ")}`, `Documents still missing: ${sh.missingDocs.join(", ")}`) });
  return out;
}
