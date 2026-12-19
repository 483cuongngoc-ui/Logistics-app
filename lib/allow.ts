import { cache } from "react";
import { prisma } from "./db";

// Danh sách tài khoản được quản trị web: biến môi trường ALLOWED_EMAILS trên Vercel,
// các email cách nhau dấu phẩy. Không đặt biến này thì ai đăng nhập Google cũng được
// dùng web (mỗi người một kho dữ liệu riêng).
export function allowList(): string[] | null {
  const raw = process.env.ALLOWED_EMAILS?.trim();
  if (!raw) return null;
  const list = raw.split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.length ? list : null;
}

/** Chủ web: có trong ALLOWED_EMAILS (hoặc chưa đặt danh sách). Được tạo lô, nhập Excel, khôi phục sao lưu… */
export function isOwnerAccount(email: string): boolean {
  const list = allowList();
  return !list || list.includes(email.toLowerCase());
}

/** Được đăng nhập: chủ web, hoặc người được chủ web chia sẻ ít nhất một lô hàng. */
export const isAllowed = cache(async (email: string): Promise<boolean> => {
  if (isOwnerAccount(email)) return true;
  const share = await prisma.shipmentShare.findFirst({ where: { email: email.toLowerCase() }, select: { id: true } });
  return !!share;
});
