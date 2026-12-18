import {
  AlignmentType, BorderStyle, Document, HeadingLevel, Packer, PageOrientation, Paragraph, ShadingType,
  Table, TableCell, TableRow, TextRun, WidthType,
} from "docx";
import { apiEmail } from "@/lib/session";
import { monthlyReport } from "@/lib/monthly";
import { fmtDate, usd as usd0 } from "@/lib/format";
import { kindLabel, methodLabel, money } from "@/lib/payments";
import { getL } from "@/lib/i18n-server";
import { num } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const FONT = "Arial";
const BORDER = { style: BorderStyle.SINGLE, size: 4, color: "BFC7D1" };
const BORDERS = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER };
const W = 13958; // bề rộng vùng in A4 ngang, lề 0,6 inch (DXA)

function table(head: string[], rows: string[][], widths: number[], numCols: number[] = []) {
  const total = widths.reduce((a, b) => a + b, 0);
  const cw = widths.map((w) => Math.round((w / total) * W));
  const cell = (t: string, i: number, isHead: boolean) =>
    new TableCell({
      width: { size: cw[i], type: WidthType.DXA },
      borders: BORDERS,
      shading: isHead ? { type: ShadingType.CLEAR, color: "auto", fill: "1F4E79" } : undefined,
      margins: { top: 50, bottom: 50, left: 90, right: 90 },
      children: [new Paragraph({
        alignment: !isHead && numCols.includes(i) ? AlignmentType.RIGHT : AlignmentType.LEFT,
        children: [new TextRun({ text: t, bold: isHead, color: isHead ? "FFFFFF" : undefined, size: 18, font: FONT })],
      })],
    });
  return new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: cw,
    rows: [
      new TableRow({ tableHeader: true, children: head.map((h, i) => cell(h, i, true)) }),
      ...rows.map((r) => new TableRow({ children: r.map((t, i) => cell(t, i, false)) })),
    ],
  });
}

const h = (text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_2) =>
  new Paragraph({ heading: level, spacing: { before: 240, after: 120 }, children: [new TextRun({ text, font: FONT })] });
const p = (text: string, opts: { italic?: boolean; bullet?: boolean } = {}) =>
  new Paragraph({ bullet: opts.bullet ? { level: 0 } : undefined, spacing: { after: 80 }, children: [new TextRun({ text, italics: opts.italic, size: 20, font: FONT })] });

export async function GET(req: Request) {
  const email = await apiEmail();
  if (!email) return new Response("Unauthorized", { status: 401 });
  const { L, lang } = await getL();
  const rep = await monthlyReport(email, new URL(req.url).searchParams.get("m") ?? undefined, lang);
  const { kpi, range } = rep;
  const pc = (v: number | null, d = 1) => (v == null ? "—" : num(v, lang, d) + "%");
  const usd = (n: number) => usd0(n, lang);

  const kpiRows: string[][] = [
    [L("Số lô hàng", "Shipments"), String(kpi.count), L(`NK ${kpi.imports} · XK ${kpi.exports} · biển ${kpi.sea} · không ${kpi.air}; tháng trước ${kpi.prevCount} lô`, `Import ${kpi.imports} · export ${kpi.exports} · sea ${kpi.sea} · air ${kpi.air}; last month ${kpi.prevCount}`)],
    [L("Tổng giá trị hàng", "Total cargo value"), usd(kpi.value), ""],
    [L("Tổng chi phí logistics", "Total logistics cost"), usd(kpi.cost), `${L("Thay đổi so với tháng trước:", "Change vs last month:")} ${kpi.costChange == null ? "—" : (kpi.costChange >= 0 ? "+" : "") + pc(kpi.costChange)}`],
    [L("Chi phí logistics / giá trị hàng", "Logistics cost / cargo value"), pc(kpi.ratio), L(`Bình quân ${usd(kpi.avgCost)}/lô`, `Average ${usd(kpi.avgCost)} per shipment`)],
    [L("Tỷ lệ đến đúng hạn (so với ETA)", "On-time arrival (vs ETA)"), pc(kpi.onTimeRate, 0), L(`${kpi.arrived} lô đã đến`, `${kpi.arrived} arrived`) + (kpi.avgLate != null ? L(`; trễ bình quân ${num(kpi.avgLate, lang, 1)} ngày`, `; average delay ${num(kpi.avgLate, lang, 1)} day(s)`) : "")],
    [L("Thuế NK + GTGT (ước tính)", "Import duty + VAT (est.)"), usd(kpi.duty + kpi.vat), `${L("NK", "Duty")} ${usd(kpi.duty)} · ${L("GTGT", "VAT")} ${usd(kpi.vat)}`],
    [L("Tỷ lệ chứng từ đã đủ", "Documents received"), pc(kpi.docsRate, 0), L(`Lô hoàn tất ${kpi.done}/${kpi.count}; vượt free time ${kpi.overFree} lô`, `Completed ${kpi.done}/${kpi.count}; over free time ${kpi.overFree}`)],
  ];

  const children: (Paragraph | Table)[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: L(`Báo cáo logistics ${range.label.toLowerCase()}`, `Logistics report ${range.label}`), font: FONT })] }),
    p(L(`Lập ngày ${fmtDate(new Date())} từ Logistics Hub. Phạm vi: các lô có ETD trong tháng. Thuế là ước tính theo thuế suất đã nhập, cần đối chiếu tờ khai hải quan.`, `Generated ${fmtDate(new Date())} by Logistics Hub. Scope: shipments with ETD in the month. Taxes are estimates from the rates entered; check against the customs declaration.`), { italic: true }),
    h(L("1. Chỉ tiêu chính (KPI)", "1. Key indicators (KPI)")),
    table([L("Chỉ tiêu", "Indicator"), L("Giá trị", "Value"), L("Ghi chú", "Note")], kpiRows, [3, 2, 5], [1]),
    h(L("2. Nhận xét", "2. Highlights")),
    ...(rep.notes.length ? rep.notes.map((n) => p(n, { bullet: true })) : [p(L("Không có điểm bất thường.", "Nothing unusual."), { bullet: true })]),
    h(L("3. Phân tích chi phí", "3. Cost analysis")),
  ];
  for (const g of rep.groups) {
    children.push(new Paragraph({ spacing: { before: 160, after: 80 }, children: [new TextRun({ text: g.title, bold: true, size: 20, font: FONT })] }));
    children.push(table([L("Nhóm", "Group"), L("Số lô", "Shipments"), L("Giá trị hàng", "Cargo value"), L("Chi phí logistics", "Logistics cost"), L("CP/giá trị", "Cost/value"), L("CP bình quân/lô", "Avg cost/shipment")],
      g.rows.map((x) => [x.label, String(x.count), usd(x.value), usd(x.cost), pc(x.ratio), usd(x.avgCost)]), [5, 1, 2, 2, 1.3, 2], [1, 2, 3, 4, 5]));
  }
  children.push(h(L("4. Danh sách lô hàng", "4. Shipments")));
  children.push(rep.rows.length
    ? table([L("Mã lô", "Code"), L("Loại", "Type"), L("Tuyến", "Route"), "ETD", L("Đến thực tế", "Arrived"), L("Giá trị", "Value"), L("Chi phí", "Cost"), L("Tiến độ", "Progress")],
      [...rep.rows.map((x) => [x.code, `${x.direction}, ${x.mode}`, x.route || "—", fmtDate(x.etd),
        fmtDate(x.actualArrival) + (x.lateDays && x.lateDays > 0 ? ` (+${x.lateDays})` : ""), usd(x.invoiceValue), usd(x.logCost), `${x.progress}%`]),
      [L("TỔNG", "TOTAL"), "", "", "", "", usd(kpi.value), usd(kpi.cost), ""]], [2, 2, 4, 1.4, 1.6, 1.8, 1.8, 1], [5, 6, 7])
    : p(L("Không có lô hàng nào trong tháng.", "No shipments in the month.")));
  children.push(h(L("5. Thanh toán trong tháng", "5. Payments this month")));
  children.push(rep.pays.length
    ? table([L("Lô", "Shipment"), L("Loại", "Type"), L("Đối tượng / nội dung", "Party / description"), L("Số tiền", "Amount"), L("Hạn", "Due"), L("Trạng thái", "Status")],
      rep.pays.map((x) => [x.code, kindLabel(x.kind, lang), [x.party, x.description, x.method && methodLabel(x.method, lang)].filter(Boolean).join(" · "), money(x.amount, x.currency, lang), fmtDate(x.dueDate), x.paidAt ? L(`Đã TT ${fmtDate(x.paidAt)}`, `Paid ${fmtDate(x.paidAt)}`) : x.status.text]),
      [2, 1.3, 5, 2, 1.4, 2], [3])
    : p(L("Không có khoản thanh toán nào có hạn hoặc được thanh toán trong tháng.", "No payments due or paid in the month.")));

  const doc = new Document({
    creator: "Logistics Hub",
    title: L(`Báo cáo logistics ${range.key}`, `Logistics report ${range.key}`),
    styles: {
      default: { document: { run: { font: FONT, size: 20 } } },
      paragraphStyles: [
        { id: "Title", name: "Title", basedOn: "Normal", run: { size: 36, bold: true, color: "1F4E79", font: FONT }, paragraph: { spacing: { after: 120 } } },
        { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { size: 26, bold: true, color: "1F4E79", font: FONT }, paragraph: { outlineLevel: 1 } },
      ],
    },
    numbering: { config: [] },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE }, margin: { top: 864, bottom: 864, left: 864, right: 864 } } },
      children,
    }],
  });
  const buf = await Packer.toBuffer(doc);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${L("bao-cao-logistics", "logistics-report")}-${range.key}.docx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
