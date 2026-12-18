import ExcelJS from "exceljs";
import { apiEmail } from "@/lib/session";
import { docExpiry, docExpiryText } from "@/lib/docexpiry";
import { prisma } from "@/lib/db";
import { calcImport, logisticsCost } from "@/lib/calc";
import { getSteps, progress, DIRECTION_LABEL, MODE_LABEL } from "@/lib/process";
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
  if (!email) return new Response("Bạn cần đăng nhập.", { status: 401 });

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
  const ws = wb.addWorksheet("Lô hàng");
  ws.columns = [
    { header: "Mã lô", key: "code", width: 14 },
    { header: "Chiều hàng", key: "direction", width: 11 },
    { header: "Phương thức", key: "mode", width: 12 },
    { header: "Incoterm", key: "incoterm", width: 9 },
    { header: "Nơi đi", key: "origin", width: 16 },
    { header: "Nơi đến", key: "destination", width: 16 },
    { header: "Đối tác", key: "partner", width: 20 },
    { header: "Hàng hóa", key: "cargo", width: 22 },
    { header: "Mã HS", key: "hsCode", width: 11 },
    { header: "Container / trọng lượng", key: "equipment", width: 14 },
    { header: "Hãng tàu / hãng bay", key: "carrier", width: 16 },
    { header: "Tàu – chuyến / chuyến bay", key: "voyage", width: 18 },
    { header: "Số B/L / AWB", key: "blNo", width: 18 },
    { header: "Số booking", key: "bookingNo", width: 14 },
    { header: "Số container", key: "containerNos", width: 22 },
    { header: "ETD", key: "etd", width: 11, style: { numFmt: "dd/mm/yyyy" } },
    { header: "ETA", key: "eta", width: 11, style: { numFmt: "dd/mm/yyyy" } },
    { header: "Ngày đến thực tế", key: "actual", width: 12, style: { numFmt: "dd/mm/yyyy" } },
    { header: "Giá trị hóa đơn", key: "invoice", width: 15, style: { numFmt: USD_FMT } },
    { header: "Cước vận tải", key: "freight", width: 13, style: { numFmt: USD_FMT } },
    { header: "Bảo hiểm", key: "insurance", width: 12, style: { numFmt: USD_FMT } },
    { header: "Chi phí khác", key: "other", width: 13, style: { numFmt: USD_FMT } },
    { header: "Tổng chi phí logistics", key: "logCost", width: 15, style: { numFmt: USD_FMT } },
    { header: "Trị giá tính thuế (ước tính)", key: "customs", width: 15, style: { numFmt: USD_FMT } },
    { header: "Thuế NK %", key: "dutyRate", width: 9 },
    { header: "Thuế NK", key: "duty", width: 13, style: { numFmt: USD_FMT } },
    { header: "Thuế GTGT", key: "vat", width: 13, style: { numFmt: USD_FMT } },
    { header: "Tổng thuế", key: "totalTax", width: 13, style: { numFmt: USD_FMT } },
    { header: "Giá vốn nhập kho (landed cost)", key: "landed", width: 15, style: { numFmt: USD_FMT } },
    { header: "Tỷ giá (VND/USD)", key: "fx", width: 11, style: { numFmt: "#,##0" } },
    { header: "Landed cost (VND)", key: "landedVnd", width: 17, style: { numFmt: VND_FMT } },
    { header: "Tiến độ", key: "progress", width: 10, style: { numFmt: "0%" } },
    { header: "Chứng từ đã có", key: "docs", width: 11 },
    { header: "Dữ liệu mẫu", key: "sample", width: 10 },
    { header: "Ghi chú", key: "notes", width: 30 },
    { header: "Ngày thông quan / nhận hàng", key: "released", width: 13, style: { numFmt: "dd/mm/yyyy" } },
    { header: "Ngày trả container rỗng", key: "returned", width: 13, style: { numFmt: "dd/mm/yyyy" } },
  ];

  list.forEach((s, i) => {
    const isImport = s.direction === "IMPORT";
    const c = isImport ? calcImport(s) : null;
    const p = progress(s.completedSteps, getSteps(s.direction, s.mode).length);
    const got = s.documents.filter((d) => d.received).length;
    const r = i + 2;
    ws.addRow({
      code: s.code,
      direction: DIRECTION_LABEL[s.direction] ?? s.direction,
      mode: MODE_LABEL[s.mode] ?? s.mode,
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
      logCost: { formula: `O${r}+P${r}+Q${r}`, result: logisticsCost(s) },
      customs: c ? c.customsValue : null,
      dutyRate: isImport ? s.dutyRate : null,
      duty: c ? c.duty : null,
      vat: c ? c.vat : null,
      totalTax: c ? c.totalTax : null,
      landed: c ? c.landedCost : null,
      fx: s.exchangeRate || null,
      landedVnd: c && s.exchangeRate ? { formula: `X${r}*Y${r}`, result: c.landedCost * s.exchangeRate } : null,
      progress: p.total ? p.done / p.total : 0,
      docs: `${got}/${s.documents.length}`,
      sample: s.isSample ? "Giả định" : "",
      notes: s.notes,
      released: isImport ? stepDate(readStepDates(s.stepDates), STEP_RELEASED) : null,
      returned: isImport && s.mode === "SEA" ? stepDate(readStepDates(s.stepDates), STEP_EMPTY_RETURNED) : null,
    });
  });

  if (list.length) {
    const last = list.length + 1;
    const total = ws.addRow({ code: "TỔNG CỘNG" });
    for (const key of ["invoice", "freight", "insurance", "other", "logCost", "duty", "vat", "totalTax", "landed", "landedVnd"]) {
      const col = ws.getColumn(key).letter;
      total.getCell(col).value = { formula: `SUM(${col}2:${col}${last})` };
    }
    total.font = { bold: true };
    total.border = { top: { style: "thin" } };
  }
  styleHeader(ws);

  // ---- Sheet 2: Chứng từ ----
  const wd = wb.addWorksheet("Chứng từ");
  wd.columns = [
    { header: "Mã lô", key: "code", width: 14 },
    { header: "Chứng từ", key: "name", width: 40 },
    { header: "Trạng thái", key: "status", width: 14 },
    { header: "Ngày hết hạn", key: "exp", width: 14, style: { numFmt: "dd/mm/yyyy" } },
    { header: "Hạn hiệu lực", key: "expText", width: 18 },
  ];
  for (const s of list) {
    for (const d of s.documents) {
      const ex = docExpiry(d.expiresAt, opt.docWarnDays);
      const row = wd.addRow({
        code: s.code, name: d.name, status: d.received ? "Đã có" : "Chưa có",
        exp: d.expiresAt ?? null, expText: ex ? docExpiryText(ex.left) : "",
      });
      if (!d.received) row.getCell("status").font = { color: { argb: "FFC00000" } };
      if (ex && ex.level !== "ok") row.getCell("expText").font = { color: { argb: ex.level === "bad" ? "FFC00000" : "FFB45309" }, bold: true };
    }
  }
  styleHeader(wd);

  // ---- Sheet 3: Tổng hợp chi phí ----
  const wsum = wb.addWorksheet("Tổng hợp chi phí");
  wsum.columns = [
    { header: "Nhóm", key: "label", width: 32 },
    { header: "Số lô", key: "count", width: 8 },
    { header: "Giá trị hàng", key: "value", width: 16, style: { numFmt: USD_FMT } },
    { header: "Chi phí logistics", key: "cost", width: 16, style: { numFmt: USD_FMT } },
    { header: "Chi phí / giá trị", key: "ratio", width: 14, style: { numFmt: PCT_FMT } },
    { header: "Chi phí bình quân / lô", key: "avg", width: 18, style: { numFmt: USD_FMT } },
  ];
  styleHeader(wsum, false);
  const sections: [string, (s: (typeof list)[number]) => string][] = [
    ["Theo tuyến", routeOf],
    ["Theo đối tác", (s) => s.partner],
    ["Theo Incoterm", (s) => s.incoterm],
    ["Theo phương thức", (s) => MODE_LABEL[s.mode] ?? s.mode],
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
  const wn = wb.addWorksheet("Ghi chú");
  wn.getColumn(1).width = 110;
  [
    "Xuất từ Logistics Hub ngày " + new Date().toLocaleDateString("vi-VN"),
    "Số tiền tính bằng USD, trừ cột Landed cost (VND).",
    "Thuế nhập khẩu, thuế GTGT và trị giá tính thuế là ƯỚC TÍNH theo thuế suất bạn nhập, chỉ áp dụng cho lô nhập khẩu.",
    "Trị giá tính thuế = giá hóa đơn + cước + bảo hiểm (nếu chưa gồm theo Incoterm). Đối chiếu tờ khai hải quan thực tế.",
    "Lô ghi \"Giả định\" ở cột Dữ liệu mẫu là số liệu giả định để thử app, không phải số liệu thật.",
  ].forEach((line) => wn.addRow([line]));

  const buf = await wb.xlsx.writeBuffer();
  const date = new Date().toISOString().slice(0, 10);
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${date}_lo-hang.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
