import { cache } from "react";
import { prisma } from "./db";

/** Quyền của một người trên một lô hàng: chủ lô, được sửa, chỉ xem. */
export type Role = "OWNER" | "EDIT" | "VIEW";
const RANK: Record<Role, number> = { VIEW: 1, EDIT: 2, OWNER: 3 };

export const roleOf = cache(async (shipmentId: string, email: string): Promise<{ role: Role; owner: string } | null> => {
  const s = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    select: { userEmail: true, shares: { where: { email }, select: { role: true } } },
  });
  if (!s) return null;
  if (s.userEmail === email) return { role: "OWNER", owner: s.userEmail };
  const r = s.shares[0]?.role;
  return r === "EDIT" || r === "VIEW" ? { role: r, owner: s.userEmail } : null;
});

export const atLeast = (role: Role, need: Role) => RANK[role] >= RANK[need];

/** Trả về email chủ lô nếu người dùng có đủ quyền; ngược lại báo lỗi (không lộ việc lô có tồn tại hay không). */
export async function need(shipmentId: string, email: string, min: Role): Promise<{ role: Role; owner: string }> {
  const r = await roleOf(shipmentId, email);
  if (!r || !atLeast(r.role, min)) throw new Error("Không tìm thấy lô hàng hoặc bạn không có quyền / Shipment not found or access denied");
  return r;
}
