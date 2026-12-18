import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { mfaSatisfied } from "./mfa";

/** Email của người đã đăng nhập Google (chưa xét bước 2FA). Dùng cho trang xác minh 2FA. */
export async function requireLogin(): Promise<string> {
  const s = await auth();
  const email = s?.user?.email?.toLowerCase();
  if (!email) redirect("/");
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
  if (!email || !(await mfaSatisfied(email))) return null;
  return email;
}
