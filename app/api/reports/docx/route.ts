import {
  AlignmentType, BorderStyle, Document, HeadingLevel, Packer, PageOrientation, Paragraph, ShadingType,
  Table, TableCell, TableRow, TextRun, WidthType,
} from "docx";
import { apiEmail } from "@/lib/session";
import { monthlyReport } from "@/lib/monthly";
import { fmtDate, usd } from "@/lib/format";
import { KIND_LABEL, money } from "@/lib/payments";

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
const pc = (v: number | null, d = 1) => (v == null ? "—" : v.toFixed(d).replace(".", ",") + "%");

export async function GET(req: Request) {
  const email = await apiEmail();
  if (!email) return new Response("Unauthorized", { status: 401 });
  const rep = await monthlyReport(email, new URL(req.url).searchParams.get("m") ?? undefined);
  const { kpi, range } = rep;

  const kpiRows: string[][] = [
    ["Số lô hàng", String(kpi.count), `NK ${kpi.imports} · XK ${kpi.exports} · biển ${kpi.sea} · không ${kpi.air}; tháng trước ${kpi.prevCount} lô`],
    ["Tổng giá trị hàng", usd(kpi.value), ""],
    ["Tổng chi phí logistics", usd(kpi.cost), `Thay đổi so với tháng trước: ${kpi.costChange == null ? "—" : (kpi.costChange >= 0 ? "+" : "") + pc(kpi.costChange)}`],
    ["Chi phí logistics / giá trị hàng", pc(kpi.ratio), `Bình quân ${usd(kpi.avgCost)}/lô`],
    ["Tỷ lệ đến đúng hạn (so với ETA)", pc(kpi.onTimeRate, 0), `${kpi.arrived} lô đã đến${kpi.avgLate != null ? `; trễ bình quân ${kpi.avgLate.toFixed(1).replace(".", ",")} ngày` : ""}`],
    ["Thuế NK + GTGT (ước tính)", usd(kpi.duty + kpi.vat), `NK ${usd(kpi.duty)} · GTGT ${usd(kpi.vat)}`],
    ["Tỷ lệ chứng từ đã đủ", pc(kpi.docsRate, 0), `Lô hoàn tất ${kpi.done}/${kpi.count}; vượt free time ${kpi.overFree} lô`],
  ];

  const children: (Paragraph | Table)[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: `Báo cáo logistics ${range.label.toLowerCase()}`, font: FONT })] }),
    p(`Lập ngày ${fmtDate(new Date())} từ Logistics Hub. Phạm vi: các lô có ETD trong tháng. Thuế là ước tính theo thuế suất đã nhập, cần đối chiếu tờ khai hải quan.`, { italic: true }),
    h("1. Chỉ tiêu chính (KPI)"),
    table(["Chỉ tiêu", "Giá trị", "Ghi chú"], kpiRows, [3, 2, 5], [1]),
    h("2. Nhận xét"),
    ...(rep.notes.length ? rep.notes.map((n) => p(n, { bullet: true })) : [p("Không có điểm bất thường.", { bullet: true })]),
    h("3. Phân tích chi phí"),
  ];
  for (const g of rep.groups) {
    children.push(new Paragraph({ spacing: { before: 160, after: 80 }, children: [new TextRun({ text: g.title, bold: true, size: 20, font: FONT })] }));
    children.push(table(["Nhóm", "Số lô", "Giá trị hàng", "Chi phí logistics", "CP/giá trị", "CP bình quân/lô"],
      g.rows.map((x) => [x.label, String(x.count), usd(x.value), usd(x.cost), pc(x.ratio), usd(x.avgCost)]), [5, 1, 2, 2, 1.3, 2], [1, 2, 3, 4, 5]));
  }
  children.push(h("4. Danh sách lô hàng"));
  children.push(rep.rows.length
    ? table(["Mã lô", "Loại", "Tuyến", "ETD", "Đến thực tế", "Giá trị", "Chi phí", "Tiến độ"],
      [...rep.rows.map((x) => [x.code, `${x.direction}, ${x.mode}`, x.route || "—", fmtDate(x.etd),
        fmtDate(x.actualArrival) + (x.lateDays && x.lateDays > 0 ? ` (+${x.lateDays})` : ""), usd(x.invoiceValue), usd(x.logCost), `${x.progress}%`]),
      ["TỔNG", "", "", "", "", usd(kpi.value), usd(kpi.cost), ""]], [2, 2, 4, 1.4, 1.6, 1.8, 1.8, 1], [5, 6, 7])
    : p("Không có lô hàng nào trong tháng."));
  children.push(h("5. Thanh toán trong tháng"));
  children.push(rep.pays.length
    ? table(["Lô", "Loại", "Đối tượng / nội dung", "Số tiền", "Hạn", "Trạng thái"],
      rep.pays.map((x) => [x.code, KIND_LABEL[x.kind], [x.party, x.description, x.method].filter(Boolean).join(" · "), money(x.amount, x.currency), fmtDate(x.dueDate), x.paidAt ? `Đã TT ${fmtDate(x.paidAt)}` : x.status.text]),
      [2, 1.3, 5, 2, 1.4, 2], [3])
    : p("Không có khoản thanh toán nào có hạn hoặc được thanh toán trong tháng."));

  const doc = new Document({
    creator: "Logistics Hub",
    title: `Báo cáo logistics ${range.key}`,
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
      "Content-Disposition": `attachment; filename="bao-cao-logistics-${range.key}.docx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
