/**
 * Dựng nội dung chứng từ từ dữ liệu lô hàng: Commercial Invoice, Packing List,
 * Shipper's Letter of Instruction (SLI) và Booking Request.
 * Chứng từ thương mại quốc tế để tiếng Anh. Cùng một mô hình dùng để xuất Word và trang in (lưu PDF).
 */
import { readPackages, readContainers, packageTotals, lineCbm } from "./cargo";
import { contactBlock } from "./contacts";
import { readLc } from "./paycheck";

export const DOC_TYPES = ["ci", "pl", "sli", "booking"] as const;
export type DocType = (typeof DOC_TYPES)[number];
export const isDocType = (t: string): t is DocType => (DOC_TYPES as readonly string[]).includes(t);

export const DOC_TITLE: Record<DocType, { en: string; vi: string; file: string }> = {
  ci: { en: "COMMERCIAL INVOICE", vi: "Hóa đơn thương mại", file: "Commercial-Invoice" },
  pl: { en: "PACKING LIST", vi: "Phiếu đóng gói", file: "Packing-List" },
  sli: { en: "SHIPPER'S LETTER OF INSTRUCTION", vi: "Chỉ dẫn gửi hàng (SLI)", file: "SLI" },
  booking: { en: "BOOKING REQUEST", vi: "Yêu cầu đặt chỗ (Booking)", file: "Booking-Request" },
};

export interface DocInfo { invoiceNo: string; invoiceDate: string; contractNo: string; currency: string; notify: string; marks: string; remarks: string }

export function readDocInfo(v: unknown): DocInfo {
  const r = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const s = (k: string) => String(r[k] ?? "").trim();
  return { invoiceNo: s("invoiceNo"), invoiceDate: s("invoiceDate"), contractNo: s("contractNo"), currency: s("currency") || "USD", notify: s("notify"), marks: s("marks"), remarks: s("remarks") };
}

type ContactLike = { name: string; address: string; country: string; taxId: string; contactName: string; phone: string; email: string } | null;

export interface ShipmentForDoc {
  code: string; direction: string; mode: string; incoterm: string; origin: string; destination: string; partner: string; cargo: string; hsCode: string;
  equipment: string; carrier: string; voyage: string; blNo: string; bookingNo: string; containerNos: string; etd: Date | null; eta: Date | null; cutoff: Date | null;
  invoiceValue: number; paymentTerm: string; docInfo: unknown; packages: unknown; containers: unknown; lc: unknown; shipper: ContactLike; consignee: ContactLike;
}

export interface DocModel {
  title: string;
  parties: { label: string; text: string }[];
  refs: [string, string][];
  table: { head: string[]; rows: string[][]; foot?: string[]; num: number[] };
  extra: { label: string; text: string }[];
  sign: string;
}

const ds = (d: Date | null) => (d ? d.toISOString().slice(0, 10).split("-").reverse().join("/") : "");
const isoDs = (v: string) => (v ? v.split("-").reverse().join("/") : "");
const f2 = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f3 = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const f0 = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const DEST_TERMS = ["CFR", "CIF", "CPT", "CIP", "DAP", "DPU", "DDP"];

/** Nơi đi kèm Incoterm: nhóm E/F theo nơi đi, nhóm C/D theo nơi đến. */
export const incotermPlace = (s: { incoterm: string; origin: string; destination: string }) =>
  `${s.incoterm} ${DEST_TERMS.includes(s.incoterm) ? s.destination : s.origin} (Incoterms® 2020)`.replace(/\s+/g, " ");
export const freightTerm = (incoterm: string) => (DEST_TERMS.includes(incoterm) ? "FREIGHT PREPAID" : "FREIGHT COLLECT");

const ONES = ["", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN", "ELEVEN", "TWELVE", "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN", "EIGHTEEN", "NINETEEN"];
const TENS = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"];
function below1000(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  const rest = r < 20 ? ONES[r] : `${TENS[Math.floor(r / 10)]}${r % 10 ? "-" + ONES[r % 10] : ""}`;
  return [h ? `${ONES[h]} HUNDRED` : "", rest].filter(Boolean).join(" ");
}
/** Số tiền bằng chữ tiếng Anh, VD: "SAY: US DOLLARS TWELVE THOUSAND FIVE HUNDRED AND CENTS FIFTY ONLY". */
export function amountInWords(amount: number, currency = "USD") {
  const whole = Math.floor(Math.round(amount * 100) / 100);
  const cents = Math.round((amount - whole) * 100);
  const words = (n: number) => {
    if (n === 0) return "ZERO";
    const parts: string[] = [];
    for (const [v, w] of [[1e9, "BILLION"], [1e6, "MILLION"], [1e3, "THOUSAND"], [1, ""]] as [number, string][]) {
      const q = Math.floor(n / v) % 1000;
      if (q) parts.push(`${below1000(q)}${w ? " " + w : ""}`);
    }
    return parts.join(" ");
  };
  const name = ({ USD: "US DOLLARS", EUR: "EUROS", VND: "VIETNAM DONG", CNY: "CHINESE YUAN", JPY: "JAPANESE YEN", SGD: "SINGAPORE DOLLARS", KRW: "KOREAN WON", THB: "THAI BAHT" } as Record<string, string>)[currency] ?? currency;
  return `SAY: ${name} ${words(whole)}${cents ? ` AND CENTS ${words(cents)}` : ""} ONLY`;
}

export function buildDoc(type: DocType, s: ShipmentForDoc): DocModel {
  const info = readDocInfo(s.docInfo);
  const pk = readPackages(s.packages);
  const cs = readContainers(s.containers);
  const t = packageTotals(pk);
  const lc = readLc(s.lc);
  const cur = info.currency;
  const air = s.mode === "AIR";
  const seller = contactBlock(s.shipper);
  const buyer = contactBlock(s.consignee) || (s.direction === "EXPORT" ? s.partner : "");
  const sellerText = seller || (s.direction === "IMPORT" ? s.partner : "");
  const notify = info.notify || "SAME AS CONSIGNEE";
  const vessel = s.voyage || "";
  const commonRefs: [string, string][] = [
    ["Port of loading", s.origin], ["Port of discharge", s.destination],
    [air ? "Flight" : "Vessel / Voyage", vessel], [air ? "AWB No." : "B/L No.", s.blNo], ["ETD", ds(s.etd)],
  ];
  const marks = info.marks || "N/M";
  const containerText = cs.length ? cs.map((c) => `${c.no || "—"} / ${c.type}${c.seal ? " / SEAL " + c.seal : ""}`).join("\n") : s.containerNos;

  if (type === "ci") {
    const rows = pk.length
      ? pk.map((p, i) => [String(i + 1), p.desc, p.hs || s.hsCode, f0(p.qty), p.unit, f2(p.price), f2(p.qty * p.price)])
      : [["1", s.cargo, s.hsCode, "", "", "", f2(s.invoiceValue)]];
    const total = pk.length ? t.amount : s.invoiceValue;
    return {
      title: DOC_TITLE.ci.en,
      parties: [{ label: "Seller / Shipper", text: sellerText }, { label: "Buyer / Consignee", text: buyer }, { label: "Notify party", text: notify }],
      refs: [["Invoice No.", info.invoiceNo], ["Invoice date", isoDs(info.invoiceDate)], ["Contract No.", info.contractNo], ["Terms of delivery", incotermPlace(s)],
        ["Terms of payment", s.paymentTerm + (s.paymentTerm === "L/C" && lc.no ? ` No. ${lc.no}${lc.issueDate ? " dated " + isoDs(lc.issueDate) : ""}` : "")], ...commonRefs],
      table: { head: ["No.", "Description of goods", "HS code", "Quantity", "Unit", `Unit price (${cur})`, `Amount (${cur})`], rows, foot: ["", "TOTAL", "", t.sameUnit && pk.length ? f0(t.qty) : "", t.sameUnit ? t.units[0] ?? "" : "", "", f2(total)], num: [3, 5, 6] },
      extra: [{ label: "Amount in words", text: amountInWords(total, cur) }, { label: "Shipping marks", text: marks }, ...(info.remarks ? [{ label: "Remarks", text: info.remarks }] : [])],
      sign: "For and on behalf of the Seller",
    };
  }
  if (type === "pl") {
    const rows = pk.map((p, i) => [String(i + 1), p.desc, `${f0(p.pkgs)} ${p.pkgType}`, `${f0(p.qty)} ${p.unit}`, f2(p.nw), f2(p.gw), p.l ? `${f0(p.l)}×${f0(p.w)}×${f0(p.h)}` : "", f3(lineCbm(p))]);
    return {
      title: DOC_TITLE.pl.en,
      parties: [{ label: "Seller / Shipper", text: sellerText }, { label: "Buyer / Consignee", text: buyer }, { label: "Notify party", text: notify }],
      refs: [["Invoice No.", info.invoiceNo], ["Invoice date", isoDs(info.invoiceDate)], ["Contract No.", info.contractNo], ["Terms of delivery", incotermPlace(s)], ...commonRefs],
      table: { head: ["No.", "Description of goods", "Packages", "Quantity", "N.W (kg)", "G.W (kg)", "Dimensions (cm)", "Measurement (CBM)"], rows: rows.length ? rows : [["1", s.cargo, "", "", "", "", "", ""]], foot: ["", "TOTAL", `${f0(t.pkgs)} PKGS`, t.sameUnit && t.qty ? `${f0(t.qty)} ${t.units[0] ?? ""}` : "", f2(t.nw), f2(t.gw), "", f3(t.cbm)], num: [4, 5, 7] },
      extra: [{ label: "Total packages", text: `${f0(t.pkgs)} PACKAGES ONLY` }, { label: "Shipping marks", text: marks }, ...(containerText ? [{ label: "Container / Seal", text: containerText }] : []), ...(info.remarks ? [{ label: "Remarks", text: info.remarks }] : [])],
      sign: "For and on behalf of the Seller",
    };
  }
  const blType = s.paymentTerm === "L/C" ? `ORIGINAL ${lc.originals}/${lc.originals}, MADE OUT TO ORDER AS PER L/C` : s.paymentTerm === "T/T" ? "SURRENDERED / TELEX RELEASE (after payment)" : "ORIGINAL";
  const cargoRows = pk.length
    ? pk.map((p) => [p.desc, p.hs || s.hsCode, `${f0(p.pkgs)} ${p.pkgType}`, f2(p.gw), f3(lineCbm(p))])
    : [[s.cargo, s.hsCode, "", "", ""]];
  const cargoTable = { head: ["Commodity", "HS code", "Packages", "G.W (kg)", "CBM"], rows: cargoRows, foot: ["TOTAL", "", `${f0(t.pkgs)} PKGS`, f2(t.gw), f3(t.cbm)], num: [3, 4] };
  if (type === "sli") {
    return {
      title: DOC_TITLE.sli.en,
      parties: [{ label: "Shipper", text: sellerText }, { label: "Consignee", text: buyer }, { label: "Notify party", text: notify }, { label: "To (forwarder / carrier)", text: s.carrier }],
      refs: [["Our reference", s.code], ["Booking No.", s.bookingNo], ["Mode", air ? "AIR FREIGHT" : "SEA FREIGHT"], ["Equipment", s.equipment], ["Terms of delivery", incotermPlace(s)], ["Freight", freightTerm(s.incoterm)],
        [air ? "AWB" : "B/L type", air ? "AWB consigned as above" : blType], ...commonRefs.filter(([k]) => k !== (air ? "AWB No." : "B/L No."))],
      table: cargoTable,
      extra: [{ label: "Shipping marks", text: marks }, ...(containerText ? [{ label: "Container / Seal", text: containerText }] : []),
        { label: "Documents attached", text: "Commercial Invoice, Packing List" + (s.paymentTerm === "L/C" ? ", copy of L/C" : "") },
        { label: "Special instructions", text: info.remarks || "Please issue draft B/L for our checking before final issuance." }],
      sign: "Shipper's signature & stamp",
    };
  }
  return {
    title: DOC_TITLE.booking.en,
    parties: [{ label: "Shipper / Booking party", text: sellerText }, { label: "Consignee", text: buyer }, { label: "To (carrier / forwarder)", text: s.carrier }],
    refs: [["Our reference", s.code], ["Port of loading", s.origin], ["Port of discharge", s.destination], ["Requested ETD", ds(s.etd)], ["Cargo cut-off", ds(s.cutoff)],
      ["Equipment", s.equipment], ["Terms of delivery", incotermPlace(s)], ["Freight", freightTerm(s.incoterm)]],
    table: cargoTable,
    extra: [{ label: "Remarks", text: info.remarks || "Please confirm space, vessel/voyage, cut-off times and empty container pick-up depot." }],
    sign: "Booking party",
  };
}
