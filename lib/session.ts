import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { mfaSatisfied } from "./mfa";
import { isAllowed, isOwnerAccount } from "./allow";

/** Email của người đã đăng nhập Google (chưa xét bước 2FA). Dùng cho trang xác minh 2FA. */
export async function requireLogin(): Promise<string> {
  const s = await auth();
  const email = s?.user?.email?.toLowerCase();
  if (!email) redirect("/");
  // Tài khoản Google không nằm trong danh sách được phép: về trang chủ, báo không có quyền.
  if (!(await isAllowed(email))) redirect("/");
  return email;
}

/** Email của người đã đăng nhập đủ (kể cả bước 2FA nếu đã bật). */
export async function requireEmail(): Promise<string> {
  const email = await requireLogin();
  if (!(await mfaSatisfied(email))) redirect("/verify-2fa");
  return email;
}

/** Dùng trong route API: null nếu chưa đăng nhập hoặc chưa qua bước 2FA. */
export async function apiEmail(): Promise<string | null> {
  const s = await auth();
  const email = s?.user?.email?.toLowerCase();
  if (!email || !(await isAllowed(email)) || !(await mfaSatisfied(email))) return null;
  return email;
}

/** Chỉ chủ web (ALLOWED_EMAILS) mới được tạo dữ liệu mới. Người được chia sẻ chỉ làm việc trên lô được chia sẻ. */
export async function requireOwner(): Promise<string> {
  const email = await requireEmail();
  if (!isOwnerAccount(email)) redirect("/shipments?guest=1");
  return email;
}

export async function isOwner(): Promise<boolean> {
  const email = await requireEmail();
  return isOwnerAccount(email);
}
