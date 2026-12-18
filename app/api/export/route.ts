import ExcelJS from "exceljs";
import { apiEmail } from "@/lib/session";
import { docExpiry, docExpiryText } from "@/lib/docexpiry";
import { prisma } from "@/lib/db";
import { calcImport, logisticsCost } from "@/lib/calc";
import { getSteps, progress, dirLabel, modeLabel, docName } from "@/lib/process";
import { getL } from "@/lib/i18n-server";
import { IMPORT_COLUMNS } from "@/lib/importer";
import { groupCost, routeOf } from "@/lib/reports";
import { parseListParams, shipmentWhere, filterAndSort } from "@/lib/filters";
import { getSettings } from "@/lib/settings";
import { readStepDates, stepDate, STEP_RELEASED, STEP_EMPTY_RETURNED } from "@/lib/steps";

export const dynamic = "force-dynamic";

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E79" } };
const USD_FMT = '#,##0.00 "USD"';
const VND_FMT = '#,##0 "₫"';
const PCT_FMT = "0.0%";

function styleHeader(ws: ExcelJS.Worksheet, filter = true) {
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.fill = HEADER_FILL;
  h.alignment = { vertical: "middle", wrapText: true };
  h.height = 32;
  ws.views = [{ state: "frozen", ySplit: 1 }];
  if (filter) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };
}

export async function GET(req: Request) {
  const email = await apiEmail();
  const { L, lang } = await getL();
  if (!email) return new Response(L("Bạn cần đăng nhập.", "Please sign in."), { status: 401 });
  // Tiêu đề cột trùng với file nhập (đúng ngôn ngữ) để xuất ra rồi nhập lại được.
  const H = (key: string, vi: string, en: string) => {
    const c = IMPORT_COLUMNS.find((x) => x.key === key);
    return lang === "en" ? (c?.en ?? en) : vi;
  };

  const params = parseListParams(Object.fromEntries(new URL(req.url).searchParams));
  const all = await prisma.shipment.findMany({
    where: shipmentWhere(email, params),
    include: { documents: { orderBy: { sortOrder: "asc" } } },
    orderBy: [{ etd: "desc" }, { createdAt: "desc" }],
  });
  const opt = await getSettings(email);
  const list = filterAndSort(all, params, opt);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Logistics Hub";
  wb.created = new Date();

  // ---- Sheet 1: Lô hàng ----
  const ws = wb.addWorksheet(L("Lô hàng", "Shipments"));
  ws.columns = [
    { header: H("code", "Mã lô", "Code"), key: "code", width: 14 },
    { header: H("direction", "Chiều hàng", "Direction"), key: "direction", width: 11 },
    { header: H("mode", "Phương thức", "Mode"), key: "mode", width: 12 },
    { header: "Incoterm", key: "incoterm", width: 9 },
    { header: H("origin", "Nơi đi", "Origin"), key: "origin", width: 16 },
    { header: H("destination", "Nơi đến", "Destination"), key: "destination", width: 16 },
    { header: H("partner", "Đối tác", "Partner"), key: "partner", width: 20 },
    { header: H("cargo", "Hàng hóa", "Cargo"), key: "cargo", width: 22 },
    { header: H("hsCode", "Mã HS", "HS code"), key: "hsCode", width: 11 },
    { header: H("equipment", "Container / trọng lượng", ""), key: "equipment", width: 14 },
    { header: H("carrier", "Hãng tàu / hãng bay", ""), key: "carrier", width: 16 },
    { header: H("voyage", "Tàu – chuyến / chuyến bay", ""), key: "voyage", width: 18 },
    { header: H("blNo", "Số B/L / AWB", ""), key: "blNo", width: 18 },
    { header: H("bookingNo", "Số booking", ""), key: "bookingNo", width: 14 },
    { header: H("containerNos", "Số container", ""), key: "containerNos", width: 22 },
    { header: "ETD", key: "etd", width: 11, style: { numFmt: "dd/mm/yyyy" } },
    { header: "ETA", key: "eta", width: 11, style: { numFmt: "dd/mm/yyyy" } },
    { header: H("actualArrival", "Ngày đến thực tế", ""), key: "actual", width: 12, style: { numFmt: "dd/mm/yyyy" } },
    { header: H("invoiceValue", "Giá trị hóa đơn", ""), key: "invoice", width: 15, style: { numFmt: USD_FMT } },
    { header: H("freight", "Cước vận tải", ""), key: "freight", width: 13, style: { numFmt: USD_FMT } },
    { header: H("insurance", "Bảo hiểm", ""), key: "insurance", width: 12, style: { numFmt: USD_FMT } },
    { header: H("otherCosts", "Chi phí khác", ""), key: "other", width: 13, style: { numFmt: USD_FMT } },
    { header: L("Tổng chi phí logistics", "Total logistics cost"), key: "logCost", width: 15, style: { numFmt: USD_FMT } },
    { header: L("Trị giá tính thuế (ước tính)", "Customs value (est.)"), key: "customs", width: 15, style: { numFmt: USD_FMT } },
    { header: H("dutyRate", "Thuế NK %", ""), key: "dutyRate", width: 9 },
    { header: L("Thuế NK", "Import duty"), key: "duty", width: 13, style: { numFmt: USD_FMT } },
    { header: L("Thuế GTGT", "VAT"), key: "vat", width: 13, style: { numFmt: USD_FMT } },
    { header: L("Tổng thuế", "Total taxes"), key: "totalTax", width: 13, style: { numFmt: USD_FMT } },
    { header: L("Giá vốn nhập kho (landed cost)", "Landed cost"), key: "landed", width: 15, style: { numFmt: USD_FMT } },
    { header: H("exchangeRate", "Tỷ giá (VND/USD)", ""), key: "fx", width: 11, style: { numFmt: "#,##0" } },
    { header: "Landed cost (VND)", key: "landedVnd", width: 17, style: { numFmt: VND_FMT } },
    { header: L("Tiến độ", "Progress"), key: "progress", width: 10, style: { numFmt: "0%" } },
    { header: L("Chứng từ đã có", "Docs received"), key: "docs", width: 11 },
    { header: L("Dữ liệu mẫu", "Sample data"), key: "sample", width: 10 },
    { header: H("notes", L("Ghi chú", "Notes"), ""), key: "notes", width: 30 },
    { header: L("Ngày thông quan / nhận hàng", "Cleared / collected on"), key: "released", width: 13, style: { numFmt: "dd/mm/yyyy" } },
    { header: L("Ngày trả container rỗng", "Empty returned on"), key: "returned", width: 13, style: { numFmt: "dd/mm/yyyy" } },
  ];

  const col = (key: string) => ws.getColumn(key).letter;
  list.forEach((s, i) => {
    const isImport = s.direction === "IMPORT";
    const c = isImport ? calcImport(s) : null;
    const p = progress(s.completedSteps, getSteps(s.direction, s.mode).length, lang);
    const got = s.documents.filter((d) => d.received).length;
    const r = i + 2;
    ws.addRow({
      code: s.code,
      direction: dirLabel(s.direction, lang),
      mode: modeLabel(s.mode, lang),
      incoterm: s.incoterm,
      origin: s.origin,
      destination: s.destination,
      partner: s.partner,
      cargo: s.cargo,
      hsCode: s.hsCode,
      equipment: s.equipment,
      carrier: s.carrier,
      voyage: s.voyage,
      blNo: s.blNo,
      bookingNo: s.bookingNo,
      containerNos: s.containerNos,
      etd: s.etd ?? null,
      eta: s.eta ?? null,
      actual: s.actualArrival ?? null,
      invoice: s.invoiceValue,
      freight: s.freight,
      insurance: s.insurance,
      other: s.otherCosts,
      // Công thức để người dùng sửa số liệu trong Excel vẫn tự tính lại.
      logCost: { formula: `${col("freight")}${r}+${col("insurance")}${r}+${col("other")}${r}`, result: logisticsCost(s) },
      customs: c ? c.customsValue : null,
      dutyRate: isImport ? s.dutyRate : null,
      duty: c ? c.duty : null,
      vat: c ? c.vat : null,
      totalTax: c ? c.totalTax : null,
      landed: c ? c.landedCost : null,
      fx: s.exchangeRate || null,
      landedVnd: c && s.exchangeRate ? { formula: `${col("landed")}${r}*${col("fx")}${r}`, result: c.landedCost * s.exchangeRate } : null,
      progress: p.total ? p.done / p.total : 0,
      docs: `${got}/${s.documents.length}`,
      sample: s.isSample ? L("Giả định", "Fictional") : "",
      notes: s.notes,
      released: isImport ? stepDate(readStepDates(s.stepDates), STEP_RELEASED) : null,
      returned: isImport && s.mode === "SEA" ? stepDate(readStepDates(s.stepDates), STEP_EMPTY_RETURNED) : null,
    });
  });

  if (list.length) {
    const last = list.length + 1;
    const total = ws.addRow({ code: L("TỔNG CỘNG", "TOTAL") });
    for (const key of ["invoice", "freight", "insurance", "other", "logCost", "duty", "vat", "totalTax", "landed", "landedVnd"]) {
      const col = ws.getColumn(key).letter;
      total.getCell(col).value = { formula: `SUM(${col}2:${col}${last})` };
    }
    total.font = { bold: true };
    total.border = { top: { style: "thin" } };
  }
  styleHeader(ws);

  // ---- Sheet 2: Chứng từ ----
  const wd = wb.addWorksheet(L("Chứng từ", "Documents"));
  wd.columns = [
    { header: H("code", "Mã lô", "Code"), key: "code", width: 14 },
    { header: L("Chứng từ", "Documents"), key: "name", width: 40 },
    { header: L("Trạng thái", "Status"), key: "status", width: 14 },
    { header: L("Ngày hết hạn", "Expiry date"), key: "exp", width: 14, style: { numFmt: "dd/mm/yyyy" } },
    { header: L("Hạn hiệu lực", "Validity"), key: "expText", width: 18 },
  ];
  for (const s of list) {
    for (const d of s.documents) {
      const ex = docExpiry(d.expiresAt, opt.docWarnDays);
      const row = wd.addRow({
        code: s.code, name: docName(d.name, lang), status: d.received ? L("Đã có", "Received") : L("Chưa có", "Missing"),
        exp: d.expiresAt ?? null, expText: ex ? docExpiryText(ex.left, lang) : "",
      });
      if (!d.received) row.getCell("status").font = { color: { argb: "FFC00000" } };
      if (ex && ex.level !== "ok") row.getCell("expText").font = { color: { argb: ex.level === "bad" ? "FFC00000" : "FFB45309" }, bold: true };
    }
  }
  styleHeader(wd);

  // ---- Sheet 3: Tổng hợp chi phí ----
  const wsum = wb.addWorksheet(L("Tổng hợp chi phí", "Cost summary"));
  wsum.columns = [
    { header: L("Nhóm", "Group"), key: "label", width: 32 },
    { header: L("Số lô", "Shipments"), key: "count", width: 8 },
    { header: L("Giá trị hàng", "Cargo value"), key: "value", width: 16, style: { numFmt: USD_FMT } },
    { header: L("Chi phí logistics", "Logistics cost"), key: "cost", width: 16, style: { numFmt: USD_FMT } },
    { header: L("Chi phí / giá trị", "Cost / value"), key: "ratio", width: 14, style: { numFmt: PCT_FMT } },
    { header: L("Chi phí bình quân / lô", "Avg cost / shipment"), key: "avg", width: 18, style: { numFmt: USD_FMT } },
  ];
  styleHeader(wsum, false);
  const sections: [string, (s: (typeof list)[number]) => string][] = [
    [L("Theo tuyến", "By route"), routeOf],
    [L("Theo đối tác", "By partner"), (s) => s.partner],
    ["Theo Incoterm", (s) => s.incoterm],
    [L("Theo phương thức", "By mode"), (s) => modeLabel(s.mode, lang)],
  ];
  for (const [title, key] of sections) {
    wsum.addRow([]);
    const t = wsum.addRow([title]);
    t.font = { bold: true, color: { argb: "FF1F4E79" } };
    for (const g of groupCost(list, key)) {
      wsum.addRow({ label: g.label, count: g.count, value: g.value, cost: g.cost, ratio: g.ratio / 100, avg: g.avgCost });
    }
  }

  // ---- Sheet 4: Ghi chú ----
  const wn = wb.addWorksheet(L("Ghi chú", "Notes"));
  wn.getColumn(1).width = 110;
  [
    L("Xuất từ Logistics Hub ngày ", "Exported from Logistics Hub on ") + new Date().toLocaleDateString(lang === "en" ? "en-GB" : "vi-VN"),
    L("Số tiền tính bằng USD, trừ cột Landed cost (VND).", "Amounts are in USD except the Landed cost (VND) column."),
    L("Thuế nhập khẩu, thuế GTGT và trị giá tính thuế là ƯỚC TÍNH theo thuế suất bạn nhập, chỉ áp dụng cho lô nhập khẩu.", "Import duty, VAT and customs value are ESTIMATES from the rates you entered, for import shipments only."),
    L("Trị giá tính thuế = giá hóa đơn + cước + bảo hiểm (nếu chưa gồm theo Incoterm). Đối chiếu tờ khai hải quan thực tế.", "Customs value = invoice + freight + insurance (where not included under the Incoterm). Check against the actual customs declaration."),
    L("Lô ghi \"Giả định\" ở cột Dữ liệu mẫu là số liệu giả định để thử app, không phải số liệu thật.", "Rows marked \"Fictional\" in Sample data are made-up figures for trying the app, not real data."),
  ].forEach((line) => wn.addRow([line]));

  const buf = await wb.xlsx.writeBuffer();
  const date = new Date().toISOString().slice(0, 10);
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${date}_${L("lo-hang", "shipments")}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
