import { prisma } from "./db";
import { roleOf } from "./access";

const CONTACT = { select: { name: true, address: true, country: true, taxId: true, contactName: true, phone: true, email: true } } as const;

/** Lô hàng kèm shipper/consignee để in chứng từ; null nếu không có quyền xem. */
export async function shipmentForDoc(id: string, email: string) {
  const r = await roleOf(id, email);
  if (!r) return null;
  return prisma.shipment.findUnique({ where: { id }, include: { shipper: CONTACT, consignee: CONTACT } });
}
