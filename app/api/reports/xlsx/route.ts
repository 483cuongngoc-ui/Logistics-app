import ExcelJS from "exceljs";
import { apiEmail } from "@/lib/session";
import { monthlyReport } from "@/lib/monthly";
import { KIND_LABEL } from "@/lib/payments";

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
  const rep = await monthlyReport(email, new URL(req.url).searchParams.get("m") ?? undefined);
  const { kpi, range } = rep;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Logistics Hub";

  // 1. Tổng quan
  const o = wb.addWorksheet("Tổng quan");
  o.columns = [{ width: 42 }, { width: 22 }, { width: 50 }];
  o.addRow([`BÁO CÁO LOGISTICS ${range.label.toUpperCase()}`]).font = { bold: true, size: 14 };
  o.addRow(["Phạm vi: các lô có ETD trong tháng. Thuế là ước tính theo thuế suất đã nhập, cần đối chiếu tờ khai."]).font = { italic: true, color: { argb: "FF6B7280" } };
  o.addRow([]);
  o.addRow(["Chỉ tiêu (KPI)", "Giá trị", "Ghi chú"]);
  header(o, 4);
  const add = (k: string, v: number | string | null, fmt?: string, note = "") => {
    const r = o.addRow([k, v ?? "—", note]);
    if (fmt && typeof v === "number") r.getCell(2).numFmt = fmt;
  };
  add("Số lô hàng", kpi.count, "0", `NK ${kpi.imports} · XK ${kpi.exports} · biển ${kpi.sea} · không ${kpi.air}`);
  add("Số lô tháng trước", kpi.prevCount, "0");
  add("Tổng giá trị hàng", kpi.value, USD);
  add("Tổng chi phí logistics", kpi.cost, USD, "Cước + bảo hiểm + chi phí khác");
  add("Chi phí logistics tháng trước", kpi.prevCost, USD);
  add("Thay đổi chi phí so với tháng trước", kpi.costChange == null ? null : kpi.costChange / 100, "0.0%");
  add("Chi phí logistics / giá trị hàng", kpi.ratio / 100, "0.0%");
  add("Chi phí bình quân mỗi lô", kpi.avgCost, USD);
  add("Tỷ lệ đến đúng hạn (so với ETA)", kpi.onTimeRate == null ? null : kpi.onTimeRate / 100, "0%", `${kpi.arrived} lô đã đến`);
  add("Số ngày trễ bình quân", kpi.avgLate, "0.0");
  add("Thuế nhập khẩu (ước tính)", kpi.duty, USD);
  add("Thuế GTGT hàng nhập (ước tính)", kpi.vat, USD);
  add("Tỷ lệ chứng từ đã đủ", kpi.docsRate == null ? null : kpi.docsRate / 100, "0%");
  add("Số lô vượt free time", kpi.overFree, "0");
  add("Số lô đã hoàn tất", kpi.done, "0");
  o.addRow([]);
  o.addRow(["Nhận xét"]).font = { bold: true };
  for (const n of rep.notes) o.addRow(["• " + n]);

  // 2. Lô hàng
  const s = wb.addWorksheet("Lô hàng");
  s.columns = [
    { header: "Mã lô", key: "code", width: 16 }, { header: "Chiều hàng", key: "direction", width: 11 }, { header: "Phương thức", key: "mode", width: 12 },
    { header: "Incoterm", key: "incoterm", width: 9 }, { header: "Tuyến", key: "route", width: 36 }, { header: "Đối tác", key: "partner", width: 24 },
    { header: "Hàng hóa", key: "cargo", width: 22 }, { header: "ETD", key: "etd", width: 11 }, { header: "ETA", key: "eta", width: 11 },
    { header: "Đến thực tế", key: "actualArrival", width: 11 }, { header: "Trễ (ngày)", key: "lateDays", width: 9 },
    { header: "Giá trị hàng", key: "invoiceValue", width: 15 }, { header: "Chi phí logistics", key: "logCost", width: 15 },
    { header: "CP/giá trị", key: "ratio", width: 10 }, { header: "Thuế NK", key: "duty", width: 13 }, { header: "Thuế GTGT", key: "vat", width: 13 },
    { header: "Tiến độ", key: "progress", width: 9 }, { header: "Chứng từ", key: "docs", width: 9 }, { header: "Vượt free time (ngày)", key: "overFree", width: 12 },
  ];
  header(s, 1);
  for (const x of rep.rows) s.addRow({ ...x, ratio: x.ratio / 100, progress: x.progress / 100 });
  for (const k of ["etd", "eta", "actualArrival"]) s.getColumn(k).numFmt = "dd/mm/yyyy";
  for (const k of ["invoiceValue", "logCost", "duty", "vat"]) s.getColumn(k).numFmt = USD;
  s.getColumn("ratio").numFmt = "0.0%";
  s.getColumn("progress").numFmt = "0%";
  if (rep.rows.length) {
    const last = rep.rows.length + 1;
    const t = s.addRow({ code: "TỔNG CỘNG" });
    t.font = { bold: true };
    for (const k of ["invoiceValue", "logCost", "duty", "vat"]) {
      const c = s.getColumn(k).letter;
      t.getCell(k).value = { formula: `SUM(${c}2:${c}${last})` };
    }
  }
  s.views = [{ state: "frozen", ySplit: 1 }];
  s.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: s.columnCount } };

  // 3. Phân tích chi phí
  const g = wb.addWorksheet("Phân tích chi phí");
  g.columns = [{ width: 40 }, { width: 8 }, { width: 16 }, { width: 16 }, { width: 11 }, { width: 16 }];
  for (const grp of rep.groups) {
    g.addRow([grp.title.toUpperCase()]).font = { bold: true };
    g.addRow(["Nhóm", "Số lô", "Giá trị hàng", "Chi phí logistics", "CP/giá trị", "CP bình quân/lô"]);
    header(g, g.rowCount);
    for (const x of grp.rows) {
      const r = g.addRow([x.label, x.count, x.value, x.cost, x.ratio / 100, x.avgCost]);
      [3, 4, 6].forEach((i) => (r.getCell(i).numFmt = USD));
      r.getCell(5).numFmt = "0.0%";
    }
    g.addRow([]);
  }

  // 4. Thanh toán
  const p = wb.addWorksheet("Thanh toán");
  p.columns = [
    { header: "Lô", key: "code", width: 16 }, { header: "Loại", key: "kind", width: 10 }, { header: "Đối tượng", key: "party", width: 24 },
    { header: "Nội dung", key: "description", width: 30 }, { header: "Phương thức", key: "method", width: 11 }, { header: "Số tiền", key: "amount", width: 15 },
    { header: "Loại tiền", key: "currency", width: 9 }, { header: "Hạn", key: "dueDate", width: 11 }, { header: "Ngày thanh toán", key: "paidAt", width: 13 },
    { header: "Trạng thái", key: "status", width: 18 },
  ];
  header(p, 1);
  for (const x of rep.pays) p.addRow({ ...x, kind: KIND_LABEL[x.kind], status: x.paidAt ? "Đã thanh toán" : x.status.text });
  p.getColumn("amount").numFmt = "#,##0.##";
  for (const k of ["dueDate", "paidAt"]) p.getColumn(k).numFmt = "dd/mm/yyyy";

  const buf = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="bao-cao-logistics-${range.key}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
