import ExcelJS from "exceljs";
import { apiEmail } from "@/lib/session";
import { monthlyReport } from "@/lib/monthly";
import { kindLabel, methodLabel } from "@/lib/payments";
import { getL } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

const HEAD: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E79" } };
const USD = '#,##0.00 "USD"';

function header(ws: ExcelJS.Worksheet, row: number) {
  const h = ws.getRow(row);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.fill = HEAD;
  h.alignment = { vertical: "middle", wrapText: true };
}

export async function GET(req: Request) {
  const email = await apiEmail();
  if (!email) return new Response("Unauthorized", { status: 401 });
  const { L, lang } = await getL();
  const rep = await monthlyReport(email, new URL(req.url).searchParams.get("m") ?? undefined, lang);
  const { kpi, range } = rep;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Logistics Hub";

  // 1. Tổng quan
  const o = wb.addWorksheet(L("Tổng quan", "Overview"));
  o.columns = [{ width: 42 }, { width: 22 }, { width: 50 }];
  o.addRow([L(`BÁO CÁO LOGISTICS ${range.label.toUpperCase()}`, `LOGISTICS REPORT ${range.label.toUpperCase()}`)]).font = { bold: true, size: 14 };
  o.addRow([L("Phạm vi: các lô có ETD trong tháng. Thuế là ước tính theo thuế suất đã nhập, cần đối chiếu tờ khai.", "Scope: shipments with ETD in the month. Taxes are estimates from the rates entered; check against the customs declaration.")]).font = { italic: true, color: { argb: "FF6B7280" } };
  o.addRow([]);
  o.addRow([L("Chỉ tiêu (KPI)", "Indicator (KPI)"), L("Giá trị", "Value"), L("Ghi chú", "Note")]);
  header(o, 4);
  const add = (k: string, v: number | string | null, fmt?: string, note = "") => {
    const r = o.addRow([k, v ?? "—", note]);
    if (fmt && typeof v === "number") r.getCell(2).numFmt = fmt;
  };
  add(L("Số lô hàng", "Shipments"), kpi.count, "0", L(`NK ${kpi.imports} · XK ${kpi.exports} · biển ${kpi.sea} · không ${kpi.air}`, `Import ${kpi.imports} · export ${kpi.exports} · sea ${kpi.sea} · air ${kpi.air}`));
  add(L("Số lô tháng trước", "Shipments last month"), kpi.prevCount, "0");
  add(L("Tổng giá trị hàng", "Total cargo value"), kpi.value, USD);
  add(L("Tổng chi phí logistics", "Total logistics cost"), kpi.cost, USD, L("Cước + bảo hiểm + chi phí khác", "Freight + insurance + other costs"));
  add(L("Chi phí logistics tháng trước", "Logistics cost last month"), kpi.prevCost, USD);
  add(L("Thay đổi chi phí so với tháng trước", "Cost change vs last month"), kpi.costChange == null ? null : kpi.costChange / 100, "0.0%");
  add(L("Chi phí logistics / giá trị hàng", "Logistics cost / cargo value"), kpi.ratio / 100, "0.0%");
  add(L("Chi phí bình quân mỗi lô", "Average cost per shipment"), kpi.avgCost, USD);
  add(L("Tỷ lệ đến đúng hạn (so với ETA)", "On-time arrival (vs ETA)"), kpi.onTimeRate == null ? null : kpi.onTimeRate / 100, "0%", L(`${kpi.arrived} lô đã đến`, `${kpi.arrived} arrived`));
  add(L("Số ngày trễ bình quân", "Average days late"), kpi.avgLate, "0.0");
  add(L("Thuế nhập khẩu (ước tính)", "Import duty (est.)"), kpi.duty, USD);
  add(L("Thuế GTGT hàng nhập (ước tính)", "Import VAT (est.)"), kpi.vat, USD);
  add(L("Tỷ lệ chứng từ đã đủ", "Documents received"), kpi.docsRate == null ? null : kpi.docsRate / 100, "0%");
  add(L("Số lô vượt free time", "Shipments over free time"), kpi.overFree, "0");
  add(L("Số lô đã hoàn tất", "Completed shipments"), kpi.done, "0");
  o.addRow([]);
  o.addRow([L("Nhận xét", "Highlights")]).font = { bold: true };
  for (const n of rep.notes) o.addRow(["• " + n]);

  // 2. Lô hàng
  const s = wb.addWorksheet(L("Lô hàng", "Shipments"));
  s.columns = [
    { header: L("Mã lô", "Code"), key: "code", width: 16 }, { header: L("Chiều hàng", "Direction"), key: "direction", width: 11 }, { header: L("Phương thức", "Mode"), key: "mode", width: 12 },
    { header: "Incoterm", key: "incoterm", width: 9 }, { header: L("Tuyến", "Route"), key: "route", width: 36 }, { header: L("Đối tác", "Partner"), key: "partner", width: 24 },
    { header: L("Hàng hóa", "Cargo"), key: "cargo", width: 22 }, { header: "ETD", key: "etd", width: 11 }, { header: "ETA", key: "eta", width: 11 },
    { header: L("Đến thực tế", "Arrived"), key: "actualArrival", width: 11 }, { header: L("Trễ (ngày)", "Late (days)"), key: "lateDays", width: 9 },
    { header: L("Giá trị hàng", "Cargo value"), key: "invoiceValue", width: 15 }, { header: L("Chi phí logistics", "Logistics cost"), key: "logCost", width: 15 },
    { header: L("CP/giá trị", "Cost/value"), key: "ratio", width: 10 }, { header: L("Thuế NK", "Import duty"), key: "duty", width: 13 }, { header: L("Thuế GTGT", "VAT"), key: "vat", width: 13 },
    { header: L("Tiến độ", "Progress"), key: "progress", width: 9 }, { header: L("Chứng từ", "Docs"), key: "docs", width: 9 }, { header: L("Vượt free time (ngày)", "Over free time (days)"), key: "overFree", width: 12 },
  ];
  header(s, 1);
  for (const x of rep.rows) s.addRow({ ...x, ratio: x.ratio / 100, progress: x.progress / 100 });
  for (const k of ["etd", "eta", "actualArrival"]) s.getColumn(k).numFmt = "dd/mm/yyyy";
  for (const k of ["invoiceValue", "logCost", "duty", "vat"]) s.getColumn(k).numFmt = USD;
  s.getColumn("ratio").numFmt = "0.0%";
  s.getColumn("progress").numFmt = "0%";
  if (rep.rows.length) {
    const last = rep.rows.length + 1;
    const t = s.addRow({ code: L("TỔNG CỘNG", "TOTAL") });
    t.font = { bold: true };
    for (const k of ["invoiceValue", "logCost", "duty", "vat"]) {
      const c = s.getColumn(k).letter;
      t.getCell(k).value = { formula: `SUM(${c}2:${c}${last})` };
    }
  }
  s.views = [{ state: "frozen", ySplit: 1 }];
  s.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: s.columnCount } };

  // 3. Phân tích chi phí
  const g = wb.addWorksheet(L("Phân tích chi phí", "Cost analysis"));
  g.columns = [{ width: 40 }, { width: 8 }, { width: 16 }, { width: 16 }, { width: 11 }, { width: 16 }];
  for (const grp of rep.groups) {
    g.addRow([grp.title.toUpperCase()]).font = { bold: true };
    g.addRow([L("Nhóm", "Group"), L("Số lô", "Shipments"), L("Giá trị hàng", "Cargo value"), L("Chi phí logistics", "Logistics cost"), L("CP/giá trị", "Cost/value"), L("CP bình quân/lô", "Avg cost/shipment")]);
    header(g, g.rowCount);
    for (const x of grp.rows) {
      const r = g.addRow([x.label, x.count, x.value, x.cost, x.ratio / 100, x.avgCost]);
      [3, 4, 6].forEach((i) => (r.getCell(i).numFmt = USD));
      r.getCell(5).numFmt = "0.0%";
    }
    g.addRow([]);
  }

  // 4. Thanh toán
  const p = wb.addWorksheet(L("Thanh toán", "Payments"));
  p.columns = [
    { header: L("Lô", "Shipment"), key: "code", width: 16 }, { header: L("Loại", "Type"), key: "kind", width: 10 }, { header: L("Đối tượng", "Party"), key: "party", width: 24 },
    { header: L("Nội dung", "Description"), key: "description", width: 30 }, { header: L("Phương thức", "Mode"), key: "method", width: 11 }, { header: L("Số tiền", "Amount"), key: "amount", width: 15 },
    { header: L("Loại tiền", "Currency"), key: "currency", width: 9 }, { header: L("Hạn", "Due"), key: "dueDate", width: 11 }, { header: L("Ngày thanh toán", "Paid on"), key: "paidAt", width: 13 },
    { header: L("Trạng thái", "Status"), key: "status", width: 18 },
  ];
  header(p, 1);
  for (const x of rep.pays) p.addRow({ ...x, kind: kindLabel(x.kind, lang), method: methodLabel(x.method, lang), status: x.paidAt ? L("Đã thanh toán", "Paid") : x.status.text });
  p.getColumn("amount").numFmt = "#,##0.##";
  for (const k of ["dueDate", "paidAt"]) p.getColumn(k).numFmt = "dd/mm/yyyy";

  const buf = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${L("bao-cao-logistics", "logistics-report")}-${range.key}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
