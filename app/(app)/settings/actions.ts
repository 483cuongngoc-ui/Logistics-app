"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireEmail, requireLogin } from "@/lib/session";
import { checkCode, clearMfaCookie, setMfaCookie } from "@/lib/mfa";
import { decryptSecret, encryptSecret, hashRecovery, newRecoveryCodes, newSecret, verifyCode } from "@/lib/totp";
import { signOut } from "@/auth";

export type TfState = { error?: string; message?: string; codes?: string[]; n?: number } | undefined;

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Bắt đầu thiết lập: tạo khóa mới (chưa bật cho đến khi nhập đúng mã). */
export async function startSetup() {
  const email = await requireEmail();
  const tf = await prisma.twoFactor.findUnique({ where: { email } });
  if (tf?.enabled) return;
  const secret = encryptSecret(newSecret());
  await prisma.twoFactor.upsert({
    where: { email },
    create: { email, secret },
    update: { secret, lastStep: 0, failedCount: 0, lockedUntil: null, recoveryCodes: [] },
  });
  revalidatePath("/settings");
}

export async function cancelSetup() {
  const email = await requireEmail();
  await prisma.twoFactor.deleteMany({ where: { email, enabled: false } });
  revalidatePath("/settings");
}

/** Xác nhận mã đầu tiên từ ứng dụng → bật 2FA và trả về mã khôi phục (chỉ hiện một lần). */
export async function confirmSetup(prev: TfState, f: FormData): Promise<TfState> {
  const email = await requireEmail();
  const n = (prev?.n ?? 0) + 1;
  const tf = await prisma.twoFactor.findUnique({ where: { email } });
  if (!tf || tf.enabled) return { error: "Hãy bấm “Bật đăng nhập 2 lớp” để bắt đầu lại.", n };
  const step = verifyCode(decryptSecret(tf.secret), str(f, "code"));
  if (step == null) return { error: "Mã không đúng. Nhập mã 6 số đang hiện trong ứng dụng (đổi sau mỗi 30 giây).", n };
  const codes = newRecoveryCodes();
  const enabledAt = new Date();
  await prisma.twoFactor.update({
    where: { email },
    data: { enabled: true, enabledAt, lastStep: step, recoveryCodes: codes.map(hashRecovery), failedCount: 0 },
  });
  await setMfaCookie(email, enabledAt, false);
  return { codes, message: "Đã bật đăng nhập 2 lớp.", n };
}

/** Tạo bộ mã khôi phục mới (bộ cũ hết hiệu lực). Cần mã 6 số hiện tại. */
export async function regenerateCodes(prev: TfState, f: FormData): Promise<TfState> {
  const email = await requireEmail();
  const n = (prev?.n ?? 0) + 1;
  const r = await checkCode(email, str(f, "code"), false);
  if (!r.ok) return { error: r.error, n };
  const codes = newRecoveryCodes();
  await prisma.twoFactor.update({ where: { email }, data: { recoveryCodes: codes.map(hashRecovery) } });
  revalidatePath("/settings");
  return { codes, message: "Đã tạo bộ mã khôi phục mới. Bộ mã cũ không còn dùng được.", n };
}

/** Tắt 2FA. Cần mã 6 số hoặc một mã khôi phục. */
export async function disableTwoFactor(prev: TfState, f: FormData): Promise<TfState> {
  const email = await requireEmail();
  const n = (prev?.n ?? 0) + 1;
  const r = await checkCode(email, str(f, "code"), true);
  if (!r.ok) return { error: r.error, n };
  await prisma.twoFactor.delete({ where: { email } });
  await clearMfaCookie();
  revalidatePath("/settings");
  return { message: "Đã tắt đăng nhập 2 lớp.", n };
}

/** Bước xác minh sau khi đăng nhập Google. */
export async function verifyLogin(prev: TfState, f: FormData): Promise<TfState> {
  const email = await requireLogin();
  const n = (prev?.n ?? 0) + 1;
  const r = await checkCode(email, str(f, "code"), true);
  if (!r.ok) return { error: r.error, n };
  const tf = await prisma.twoFactor.findUnique({ where: { email }, select: { enabledAt: true } });
  if (!tf?.enabledAt) redirect("/dashboard");
  await setMfaCookie(email, tf.enabledAt, f.get("remember") === "on");
  redirect(r.usedRecovery ? "/settings?recovery=used" : "/dashboard");
}

export async function logout() {
  await clearMfaCookie();
  await signOut({ redirectTo: "/" });
}
