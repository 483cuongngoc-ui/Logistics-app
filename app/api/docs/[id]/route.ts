import {
  AlignmentType, BorderStyle, Document, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} from "docx";
import { apiEmail } from "@/lib/session";
import { buildDoc, isDocType, DOC_TITLE, type DocModel } from "@/lib/docgen";
import { shipmentForDoc } from "@/lib/docgen-server";

export const dynamic = "force-dynamic";

const FONT = "Arial";
const B = { style: BorderStyle.SINGLE, size: 4, color: "8A96A3" };
const BORDERS = { top: B, bottom: B, left: B, right: B };
const W = 10178; // A4 dọc, lề 0,6 inch (DXA)

const run = (text: string, o: { bold?: boolean; size?: number; color?: string } = {}) => new TextRun({ text, bold: o.bold, size: o.size ?? 18, color: o.color, font: FONT });
/** Đoạn nhiều dòng: mỗi dòng xuống hàng bằng break. */
const lines = (text: string, o: { bold?: boolean; size?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}) =>
  new Paragraph({
    alignment: o.align,
    children: (text || " ").split("\n").map((t, i) => new TextRun({ text: t, break: i ? 1 : 0, bold: o.bold, size: o.size ?? 18, font: FONT })),
  });

function cell(children: Paragraph[], width: number, fill?: string, span = 1) {
  return new TableCell({
    width: { size: width, type: WidthType.DXA }, columnSpan: span, borders: BORDERS,
    shading: fill ? { type: ShadingType.CLEAR, color: "auto", fill } : undefined,
    margins: { top: 60, bottom: 60, left: 90, right: 90 }, children,
  });
}

function grid(pairs: { label: string; text: string }[], cols: number) {
  const cw = Math.floor(W / cols);
  const rows: TableRow[] = [];
  for (let i = 0; i < pairs.length; i += cols) {
    const chunk = pairs.slice(i, i + cols);
    while (chunk.length < cols) chunk.push({ label: "", text: "" });
    rows.push(new TableRow({ children: chunk.map((p) => cell([lines(p.label, { bold: true, size: 16 }), lines(p.text)], cw)) }));
  }
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: Array(cols).fill(cw), rows });
}

function goods(m: DocModel["table"]) {
  const weights = m.head.map((h, i) => (i === 0 ? 0.5 : i === 1 ? 3 : 1.1));
  const tot = weights.reduce((a, b) => a + b, 0);
  const cw = weights.map((w) => Math.floor((w / tot) * W));
  const align = (i: number) => (m.num.includes(i) ? AlignmentType.RIGHT : AlignmentType.LEFT);
  const row = (r: string[], head = false, foot = false) =>
    new TableRow({ tableHeader: head, children: r.map((t, i) => cell([new Paragraph({ alignment: head ? AlignmentType.CENTER : align(i), children: [run(t, { bold: head || foot, color: head ? "FFFFFF" : undefined, size: 17 })] })], cw[i], head ? "1F4E79" : foot ? "EEF3F9" : undefined)) });
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cw, rows: [row(m.head, true), ...m.rows.map((r) => row(r)), ...(m.foot ? [row(m.foot, false, true)] : [])] });
}

const gap = () => new Paragraph({ spacing: { after: 120 }, children: [] });

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const email = await apiEmail();
  if (!email) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const type = new URL(req.url).searchParams.get("type") ?? "";
  if (!isDocType(type)) return new Response("Bad type", { status: 400 });
  const s = await shipmentForDoc(id, email);
  if (!s) return new Response("Not found", { status: 404 });
  const m = buildDoc(type, s);

  const children = [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [run(m.title, { bold: true, size: 32, color: "1F4E79" })] }),
    grid(m.parties, m.parties.length === 4 ? 2 : m.parties.length === 3 ? 3 : 2),
    gap(),
    grid(m.refs.filter(([, v]) => v !== undefined).map(([label, text]) => ({ label, text: text || "" })), 3),
    gap(),
    goods(m.table),
    gap(),
    ...m.extra.flatMap((e) => [new Paragraph({ spacing: { before: 80 }, children: [run(e.label + ":", { bold: true })] }), lines(e.text)]),
    new Paragraph({ spacing: { before: 600 }, alignment: AlignmentType.RIGHT, children: [run(m.sign, { bold: true })] }),
    new Paragraph({ spacing: { before: 900 }, alignment: AlignmentType.RIGHT, children: [run("(Signature, full name & company stamp)", { size: 16, color: "666666" })] }),
  ];
  const doc = new Document({
    creator: "Logistics Hub", title: `${m.title} ${s.code}`,
    styles: { default: { document: { run: { font: FONT, size: 18 } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 864, bottom: 864, left: 864, right: 864 } } }, children }],
  });
  const buf = await Packer.toBuffer(doc);
  const safe = s.code.replace(/[^A-Za-z0-9._-]/g, "_");
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${DOC_TITLE[type].file}-${safe}.docx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
