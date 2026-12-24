import JSZip from "jszip";
import { prisma } from "./db";

/** Mỗi gói file ≤ 4 MB để vừa giới hạn phản hồi ~4,5 MB của Vercel. */
export const PART_BYTES = 4_000_000;
export const BACKUP_FORMAT = "logistics-hub-backup";

const safe = (s: string) => s.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 80);
export const filePath = (shipmentCode: string, id: string, name: string) => `files/${safe(shipmentCode)}/${id.slice(-6)}-${safe(name)}`;

/** Chia file đính kèm của chủ tài khoản thành các gói ≤ PART_BYTES (giữ thứ tự theo lô). */
export async function fileParts(email: string) {
  const rows = await prisma.attachment.findMany({
    where: { userEmail: email },
    select: { id: true, size: true, shipment: { select: { code: true } } },
    orderBy: [{ shipmentId: "asc" }, { createdAt: "asc" }],
  });
  const parts: { ids: string[]; bytes: number }[] = [];
  for (const r of rows) {
    let p = parts[parts.length - 1];
    if (!p || p.bytes + r.size > PART_BYTES) parts.push((p = { ids: [], bytes: 0 }));
    p.ids.push(r.id);
    p.bytes += r.size;
  }
  return parts;
}

/** Toàn bộ dữ liệu của người dùng (trừ nội dung file) dạng JSON. */
export async function backupData(email: string) {
  const [settings, hsCodes, placeCoords, shipments, contacts, quotes] = await Promise.all([
    prisma.userSetting.findUnique({ where: { email }, select: { freeSea: true, freeAir: true, warnDays: true, docWarnDays: true, emailAlerts: true, lang: true } }),
    prisma.hsCode.findMany({ where: { userEmail: email }, select: { code: true, description: true, dutyRate: true, vatRate: true, note: true }, orderBy: { code: "asc" } }),
    prisma.placeCoord.findMany({ where: { userEmail: email }, select: { code: true, lat: true, lon: true } }),
    prisma.shipment.findMany({
      where: { userEmail: email },
      orderBy: { createdAt: "asc" },
      include: {
        documents: { select: { name: true, received: true, expiresAt: true, sortOrder: true }, orderBy: { sortOrder: "asc" } },
        payments: { select: { kind: true, party: true, description: true, amount: true, currency: true, method: true, dueDate: true, paidAt: true, vndRate: true, rateSource: true, rateAt: true } },
        events: { select: { at: true, location: true, description: true, createdBy: true } },
        shares: { select: { email: true, role: true } },
        audits: { select: { actor: true, action: true, detail: true, createdAt: true }, orderBy: { createdAt: "asc" } },
        attachments: { select: { id: true, name: true, mime: true, size: true, createdAt: true } },
      },
    }),
    prisma.contact.findMany({ where: { userEmail: email }, orderBy: { createdAt: "asc" }, select: { id: true, kind: true, name: true, address: true, country: true, taxId: true, contactName: true, phone: true, email: true, note: true } }),
    prisma.quote.findMany({ where: { userEmail: email }, orderBy: { createdAt: "asc" }, include: { shipment: { select: { code: true } } } }),
  ]);
  return {
    format: BACKUP_FORMAT,
    version: 2,
    exportedAt: new Date().toISOString(),
    account: email,
    settings,
    hsCodes,
    placeCoords,
    // "ref" là mã nội bộ để nối lô hàng (shipperId/consigneeId) với đối tác khi khôi phục
    contacts: contacts.map(({ id, ...c }) => ({ ref: id, ...c })),
    quotes: quotes.map(({ id: _i, userEmail: _u, shipmentId: _s, shipment, ...q }) => ({ ...q, shipmentCode: shipment?.code ?? null })),
    shipments: shipments.map(({ id: _id, userEmail: _u, shareToken: _t, attachments, ...s }) => ({
      ...s,
      attachments: attachments.map((a) => ({ name: a.name, mime: a.mime, size: a.size, createdAt: a.createdAt, file: filePath(s.code, a.id, a.name) })),
    })),
  };
}

export async function zipData(email: string) {
  const data = await backupData(email);
  const zip = new JSZip();
  zip.file("backup.json", JSON.stringify(data, null, 2));
  zip.file("README.txt", [
    "Logistics Hub – ban sao luu / backup",
    `Ngay xuat / exported: ${data.exportedAt}`,
    `So lo hang / shipments: ${data.shipments.length}`,
    "",
    "backup.json: toan bo du lieu (lo hang, chung tu, cong no, hanh trinh, ma HS, cai dat).",
    "File dinh kem tai rieng theo tung goi (files-1.zip, files-2.zip...) tren trang Cai dat.",
    "Khoi phuc: Cai dat > Sao luu & khoi phuc > chon file nay.",
  ].join("\r\n"));
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
}

export async function zipFiles(email: string, part: number) {
  const parts = await fileParts(email);
  const p = parts[part - 1];
  if (!p) return null;
  const rows = await prisma.attachment.findMany({ where: { id: { in: p.ids }, userEmail: email }, select: { id: true, name: true, data: true, shipment: { select: { code: true } } } });
  const zip = new JSZip();
  for (const r of rows) zip.file(filePath(r.shipment.code, r.id, r.name), r.data);
  // PDF/ảnh đã nén sẵn: lưu thẳng (STORE) cho nhanh và không vượt kích thước gốc
  return zip.generateAsync({ type: "uint8array", compression: "STORE" });
}
