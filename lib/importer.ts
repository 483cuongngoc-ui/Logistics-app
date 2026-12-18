import ExcelJS from "exceljs";
import { INCOTERMS, SEA_ONLY } from "./process";

/** Cột của file nhập. `aliases` gồm cả tiêu đề của file Xuất Excel để xuất ra rồi nhập lại được. */
export const IMPORT_COLUMNS = [
  { key: "code", header: "Mã lô", aliases: [], example: "VD-NK-2401", note: "Bắt buộc. Trùng mã đã có thì bỏ qua dòng. Mã bắt đầu bằng “VD-” là dòng ví dụ, không được nhập." },
  { key: "direction", header: "Chiều hàng", aliases: [], example: "Nhập khẩu", note: "Nhập khẩu / Xuất khẩu" },
  { key: "mode", header: "Phương thức", aliases: [], example: "Đường biển", note: "Đường biển / Hàng không" },
  { key: "incoterm", header: "Incoterm", aliases: [], example: "FOB", note: "EXW, FCA, FAS, FOB, CFR, CIF, CPT, CIP, DAP, DPU, DDP" },
  { key: "origin", header: "Nơi đi", aliases: [], example: "Shanghai", note: "" },
  { key: "destination", header: "Nơi đến", aliases: [], example: "Cát Lái", note: "" },
  { key: "partner", header: "Đối tác", aliases: [], example: "ABC Co., Ltd", note: "" },
  { key: "cargo", header: "Hàng hóa", aliases: [], example: "Linh kiện điện tử", note: "" },
  { key: "hsCode", header: "Mã HS", aliases: [], example: "8542.31", note: "" },
  { key: "equipment", header: "Container / trọng lượng", aliases: [], example: "1x40HC", note: "" },
  { key: "carrier", header: "Hãng tàu / hãng bay", aliases: ["Hãng vận chuyển"], example: "Maersk", note: "" },
  { key: "voyage", header: "Tàu – chuyến / chuyến bay", aliases: ["Tàu/chuyến"], example: "MAERSK XYZ 245E", note: "" },
  { key: "blNo", header: "Số B/L / AWB", aliases: ["Số B/L", "Số AWB", "Số vận đơn"], example: "MAEU123456789", note: "" },
  { key: "bookingNo", header: "Số booking", aliases: ["Booking"], example: "", note: "" },
  { key: "containerNos", header: "Số container", aliases: [], example: "MSKU1234565", note: "Nhiều số cách nhau dấu phẩy" },
  { key: "etd", header: "ETD", aliases: [], example: "05/01/2027", note: "Ngày: dd/mm/yyyy" },
  { key: "eta", header: "ETA", aliases: [], example: "12/01/2027", note: "Ngày: dd/mm/yyyy" },
  { key: "actualArrival", header: "Ngày đến thực tế", aliases: [], example: "", note: "Có thể để trống" },
  { key: "invoiceValue", header: "Giá trị hóa đơn (USD)", aliases: ["Giá trị hóa đơn"], example: 20000, note: "Số" },
  { key: "freight", header: "Cước vận tải (USD)", aliases: ["Cước vận tải"], example: 1200, note: "Số" },
  { key: "insurance", header: "Bảo hiểm (USD)", aliases: ["Bảo hiểm"], example: 30, note: "Số" },
  { key: "otherCosts", header: "Chi phí khác (USD)", aliases: ["Chi phí khác"], example: 450, note: "Số" },
  { key: "dutyRate", header: "Thuế NK %", aliases: ["Thuế suất NK"], example: 10, note: "Ví dụ 10 nghĩa là 10%" },
  { key: "vatRate", header: "Thuế GTGT %", aliases: ["Thuế suất GTGT"], example: 10, note: "Để trống = 10" },
  { key: "exchangeRate", header: "Tỷ giá (VND/USD)", aliases: ["Tỷ giá"], example: "", note: "Có thể để trống" },
  { key: "notes", header: "Ghi chú", aliases: [], example: "Free time: 14", note: "Ghi “Free time: N” để đặt số ngày miễn phí DEM/DET riêng" },
] as const;

type Key = (typeof IMPORT_COLUMNS)[number]["key"];
export const MAX_ROWS = 500;

export interface ImportRow {
  code: string; direction: string; mode: string; incoterm: string;
  origin: string; destination: string; partner: string; cargo: string; hsCode: string; equipment: string;
  carrier: string; voyage: string; blNo: string; bookingNo: string; containerNos: string;
  etd: Date | null; eta: Date | null; actualArrival: Date | null;
  invoiceValue: number; freight: number; insurance: number; otherCosts: number;
  dutyRate: number; vatRate: number; exchangeRate: number; notes: string;
}
export interface ImportIssue { row: number; message: string }

const norm = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const plain = (s: string) => norm(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

/** Giá trị ô dạng chữ (xử lý ô công thức, rich text, hyperlink). */
function cellValue(v: ExcelJS.CellValue): unknown {
  if (v && typeof v === "object" && !(v instanceof Date)) {
    if ("result" in v) return (v as { result: unknown }).result;
    if ("richText" in v) return (v as ExcelJS.CellRichTextValue).richText.map((t) => t.text).join("");
    if ("text" in v) return (v as { text: unknown }).text;
    return "";
  }
  return v;
}
const text = (v: unknown) => (v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim());

function toNumber(v: unknown, label: string, issues: string[]): number {
  if (v == null || v === "") return 0;
  if (typeof v === "number") return v;
  let s = String(v).replace(/[^\d.,-]/g, "");
  // 1.234,56 (kiểu Việt) hoặc 1,234.56 (kiểu Anh)
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (s.includes(",")) s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, ""); // 1.234.567
  const n = parseFloat(s);
  if (!Number.isFinite(n)) { issues.push(`${label} không phải số (“${text(v)}”)`); return 0; }
  return n;
}

function toDate(v: unknown, label: string, issues: string[]): Date | null {
  if (v == null || v === "") return null;
  if (v instanceof Date) return new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()));
  if (typeof v === "number") return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000); // số seri Excel
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) { const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])); if (d.getUTCDate() === +m[1]) return d; }
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) { const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); if (d.getUTCDate() === +m[3]) return d; }
  issues.push(`${label} không đúng định dạng ngày (“${s}”), dùng dd/mm/yyyy`);
  return null;
}

function toDirection(v: string) {
  const p = plain(v);
  if (!p || p.startsWith("nhap") || p === "import" || p === "nk") return "IMPORT";
  if (p.startsWith("xuat") || p === "export" || p === "xk") return "EXPORT";
  return null;
}
function toMode(v: string) {
  const p = plain(v);
  if (!p || p.includes("bien") || p === "sea" || p === "ocean") return "SEA";
  if (p.includes("khong") || p === "air") return "AIR";
  return null;
}

export async function parseShipmentWorkbook(buf: ArrayBuffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf);
  } catch {
    return { rows: [] as (ImportRow & { line: number })[], issues: [{ row: 0, message: "Không đọc được file. Hãy lưu dưới dạng .xlsx (Excel 2007 trở lên)." }] };
  }
  const ws = wb.worksheets.find((w) => plain(w.name) === plain("Lô hàng")) ?? wb.worksheets[0];
  const issues: ImportIssue[] = [];
  const rows: (ImportRow & { line: number })[] = [];
  if (!ws) return { rows, issues: [{ row: 0, message: "File không có trang tính nào." }] };

  // Tìm dòng tiêu đề trong 5 dòng đầu.
  const lookup = new Map<string, Key>();
  for (const c of IMPORT_COLUMNS) for (const h of [c.header, ...c.aliases]) lookup.set(plain(h), c.key);
  let headerRow = 0;
  const colOf = new Map<Key, number>();
  for (let r = 1; r <= Math.min(5, ws.rowCount) && !headerRow; r++) {
    const found = new Map<Key, number>();
    ws.getRow(r).eachCell((cell, col) => {
      const k = lookup.get(plain(text(cellValue(cell.value))));
      if (k && !found.has(k)) found.set(k, col);
    });
    if (found.has("code")) { headerRow = r; found.forEach((v, k) => colOf.set(k, v)); }
  }
  if (!headerRow) return { rows, issues: [{ row: 0, message: "Không tìm thấy dòng tiêu đề có cột “Mã lô”. Hãy dùng file mẫu." }] };

  const seen = new Set<string>();
  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const get = (k: Key) => { const c = colOf.get(k); return c ? cellValue(row.getCell(c).value) : undefined; };
    const code = text(get("code"));
    const any = IMPORT_COLUMNS.some((c) => text(get(c.key)) !== "");
    if (!any) continue;
    if (plain(code).startsWith("tong cong")) continue; // dòng tổng của file xuất
    if (/^vd-/i.test(code)) continue; // dòng ví dụ của file mẫu
    if (rows.length >= MAX_ROWS) { issues.push({ row: r, message: `Chỉ nhập tối đa ${MAX_ROWS} dòng mỗi lần; các dòng sau bị bỏ qua.` }); break; }
    const errs: string[] = [];
    if (!code) errs.push("thiếu Mã lô");
    if (code && seen.has(code.toLowerCase())) errs.push(`Mã lô “${code}” bị lặp trong file`);
    const direction = toDirection(text(get("direction")));
    if (!direction) errs.push(`Chiều hàng “${text(get("direction"))}” không hợp lệ`);
    const mode = toMode(text(get("mode")));
    if (!mode) errs.push(`Phương thức “${text(get("mode"))}” không hợp lệ`);
    let incoterm = text(get("incoterm")).toUpperCase().replace(/\s*20(10|20)$/, "") || "FOB";
    if (!INCOTERMS.some((i) => i.code === incoterm)) errs.push(`Incoterm “${incoterm}” không hợp lệ`);
    else if (mode === "AIR" && SEA_ONLY.includes(incoterm)) {
      incoterm = ({ FAS: "FCA", FOB: "FCA", CFR: "CPT", CIF: "CIP" } as Record<string, string>)[incoterm];
    }
    const vatRaw = get("vatRate");
    const data: ImportRow = {
      code, direction: direction ?? "IMPORT", mode: mode ?? "SEA", incoterm,
      origin: text(get("origin")), destination: text(get("destination")), partner: text(get("partner")),
      cargo: text(get("cargo")), hsCode: text(get("hsCode")), equipment: text(get("equipment")),
      carrier: text(get("carrier")), voyage: text(get("voyage")), blNo: text(get("blNo")), bookingNo: text(get("bookingNo")),
      containerNos: text(get("containerNos")).toUpperCase(),
      etd: toDate(get("etd"), "ETD", errs), eta: toDate(get("eta"), "ETA", errs), actualArrival: toDate(get("actualArrival"), "Ngày đến thực tế", errs),
      invoiceValue: toNumber(get("invoiceValue"), "Giá trị hóa đơn", errs), freight: toNumber(get("freight"), "Cước vận tải", errs),
      insurance: toNumber(get("insurance"), "Bảo hiểm", errs), otherCosts: toNumber(get("otherCosts"), "Chi phí khác", errs),
      dutyRate: toNumber(get("dutyRate"), "Thuế NK %", errs),
      vatRate: vatRaw == null || vatRaw === "" ? 10 : toNumber(vatRaw, "Thuế GTGT %", errs),
      exchangeRate: toNumber(get("exchangeRate"), "Tỷ giá", errs), notes: text(get("notes")),
    };
    // Thuế suất nhập dạng 0,1 (định dạng % trong Excel) → 10
    for (const k of ["dutyRate", "vatRate"] as const) if (data[k] > 0 && data[k] < 1) data[k] = +(data[k] * 100).toFixed(4);
    for (const k of ["invoiceValue", "freight", "insurance", "otherCosts", "dutyRate", "vatRate", "exchangeRate"] as const) {
      if (data[k] < 0) errs.push(`${k} không được âm`);
    }
    if (data.etd && data.eta && data.eta < data.etd) errs.push("ETA trước ETD");
    if (errs.length) { issues.push({ row: r, message: errs.join("; ") }); continue; }
    seen.add(code.toLowerCase());
    rows.push({ ...data, line: r });
  }
  if (!rows.length && !issues.length) issues.push({ row: 0, message: "File không có dòng dữ liệu nào dưới tiêu đề." });
  return { rows, issues };
}

/** File mẫu để người dùng điền. */
export async function buildTemplate() {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Logistics Hub";
  const ws = wb.addWorksheet("Lô hàng");
  ws.columns = IMPORT_COLUMNS.map((c) => ({ header: c.header, key: c.key, width: Math.max(12, c.header.length + 2) }));
  ws.addRow(Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, c.example])));
  ws.addRow({ code: "VD-XK-2402", direction: "Xuất khẩu", mode: "Hàng không", incoterm: "FCA", origin: "Tân Sơn Nhất", destination: "Narita",
    partner: "XYZ Corp", cargo: "Hàng may mặc", hsCode: "6109.10", equipment: "350 kg", etd: "20/01/2027", eta: "21/01/2027",
    invoiceValue: 15000, freight: 1500, insurance: 0, otherCosts: 120, dutyRate: 0, vatRate: 0, notes: "Dòng ví dụ, số liệu giả định" });
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E79" } };
  h.alignment = { vertical: "middle", wrapText: true };
  h.height = 32;
  ws.views = [{ state: "frozen", ySplit: 1 }];
  for (const r of [2, 3]) ws.getRow(r).font = { italic: true, color: { argb: "FF7F7F7F" } };
  const col = (k: Key) => IMPORT_COLUMNS.findIndex((c) => c.key === k) + 1;
  for (let r = 2; r <= MAX_ROWS + 1; r++) {
    ws.getCell(r, col("direction")).dataValidation = { type: "list", allowBlank: true, formulae: ['"Nhập khẩu,Xuất khẩu"'] };
    ws.getCell(r, col("mode")).dataValidation = { type: "list", allowBlank: true, formulae: ['"Đường biển,Hàng không"'] };
    ws.getCell(r, col("incoterm")).dataValidation = { type: "list", allowBlank: true, formulae: [`"${INCOTERMS.map((i) => i.code).join(",")}"`] };
    for (const k of ["etd", "eta", "actualArrival"] as const) ws.getCell(r, col(k)).numFmt = "@";
  }

  const g = wb.addWorksheet("Hướng dẫn");
  g.columns = [{ header: "Cột", key: "h", width: 26 }, { header: "Cách điền", key: "n", width: 70 }];
  g.getRow(1).font = { bold: true };
  for (const c of IMPORT_COLUMNS) g.addRow({ h: c.header, n: c.note || "Chữ, có thể để trống" });
  g.addRow({});
  for (const t of [
    "Hai dòng ví dụ (chữ nghiêng, mã bắt đầu bằng VD-) sẽ tự được bỏ qua; có thể xóa hoặc ghi đè lên chúng.",
    `Mỗi lần nhập tối đa ${MAX_ROWS} dòng. Dòng có lỗi sẽ bị bỏ qua, các dòng đúng vẫn được nhập.`,
    "Các khoản tiền tính bằng USD. Thuế suất ghi số phần trăm (10 = 10%).",
    "Hàng không mà ghi FOB/FAS/CFR/CIF sẽ được đổi sang FCA/CPT/CIP vì các điều kiện đó chỉ dùng cho đường biển.",
    "Có thể nhập lại chính file từ nút Xuất Excel: hệ thống chỉ đọc các cột có trong bảng trên.",
  ]) g.addRow({ h: "Lưu ý", n: t });
  g.getColumn(2).alignment = { wrapText: true, vertical: "top" };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
