import { cache } from "react";
import { cookies } from "next/headers";
import { prisma } from "./db";
import { decryptSecret, hashRecovery, safeEqual, sign, verifyCode } from "./totp";

/**
 * Sau khi đăng nhập Google, người đã bật 2FA phải nhập mã 6 số.
 * Khi nhập đúng, trình duyệt nhận cookie có chữ ký (gắn với email và thời điểm bật 2FA),
 * nên tắt/bật lại 2FA sẽ làm mọi cookie cũ mất hiệu lực.
 */
export const MFA_COOKIE = "lh_mfa";
const SHORT = 12 * 3600; // 12 giờ
const LONG = 30 * 86400; // "ghi nhớ thiết bị" 30 ngày
const MAX_FAILS = 5;
const LOCK_MIN = 5;

const payload = (email: string, exp: number, enabledAt: Date) => `${email}|${exp}|${enabledAt.getTime()}`;

/** true nếu không cần (chưa bật 2FA) hoặc đã xác minh trên trình duyệt này. */
// Gộp truy vấn trong cùng một lần tải trang (layout và trang đều kiểm tra).
const twoFactorOf = cache((email: string) => prisma.twoFactor.findUnique({ where: { email }, select: { enabled: true, enabledAt: true } }));

export async function mfaSatisfied(email: string): Promise<boolean> {
  const tf = await twoFactorOf(email);
  if (!tf?.enabled || !tf.enabledAt) return true;
  const raw = (await cookies()).get(MFA_COOKIE)?.value ?? "";
  const [expStr, sig] = raw.split(".");
  const exp = Number(expStr);
  if (!sig || !Number.isFinite(exp) || exp * 1000 < Date.now()) return false;
  return safeEqual(sig, sign(payload(email, exp, tf.enabledAt)));
}

/** Chỉ gọi trong server action hoặc route handler. */
export async function setMfaCookie(email: string, enabledAt: Date, remember: boolean) {
  const age = remember ? LONG : SHORT;
  const exp = Math.floor(Date.now() / 1000) + age;
  (await cookies()).set(MFA_COOKIE, `${exp}.${sign(payload(email, exp, enabledAt))}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: age,
  });
}

export async function clearMfaCookie() {
  (await cookies()).delete(MFA_COOKIE);
}

export type CheckResult = { ok: true; usedRecovery: boolean } | { ok: false; error: string };

/**
 * Kiểm tra mã 6 số (hoặc mã khôi phục nếu cho phép). Chống dùng lại mã,
 * khóa 5 phút sau 5 lần sai liên tiếp.
 */
export async function checkCode(email: string, input: string, allowRecovery: boolean, lang: "vi" | "en" = "vi"): Promise<CheckResult> {
  const en = lang === "en";
  const tf = await prisma.twoFactor.findUnique({ where: { email } });
  if (!tf) return { ok: false, error: en ? "Two-step sign-in is not set up." : "Chưa thiết lập đăng nhập 2 lớp." };
  if (tf.lockedUntil && tf.lockedUntil > new Date()) {
    const t = tf.lockedUntil.toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });
    return { ok: false, error: en ? `Too many wrong codes. Try again after ${t} (Vietnam time).` : `Nhập sai quá nhiều lần. Vui lòng thử lại sau ${t}.` };
  }
  const code = input.trim();
  const step = verifyCode(decryptSecret(tf.secret), code);
  if (step != null && step > tf.lastStep) {
    await prisma.twoFactor.update({ where: { email }, data: { lastStep: step, failedCount: 0, lockedUntil: null } });
    return { ok: true, usedRecovery: false };
  }
  if (allowRecovery && /[a-z]/i.test(code)) {
    const h = hashRecovery(code);
    if (tf.recoveryCodes.includes(h)) {
      await prisma.twoFactor.update({
        where: { email },
        data: { recoveryCodes: tf.recoveryCodes.filter((x) => x !== h), failedCount: 0, lockedUntil: null },
      });
      return { ok: true, usedRecovery: true };
    }
  }
  const fails = tf.failedCount + 1;
  const lock = fails >= MAX_FAILS;
  await prisma.twoFactor.update({
    where: { email },
    data: lock ? { failedCount: 0, lockedUntil: new Date(Date.now() + LOCK_MIN * 60000) } : { failedCount: fails },
  });
  if (step != null) return { ok: false, error: en ? "This code was just used. Wait for a new one (changes every 30 seconds)." : "Mã này vừa được dùng. Hãy đợi mã mới (đổi sau mỗi 30 giây)." };
  return {
    ok: false,
    error: lock
      ? en ? `${MAX_FAILS} wrong codes. Locked for ${LOCK_MIN} minutes.` : `Nhập sai ${MAX_FAILS} lần. Tạm khóa ${LOCK_MIN} phút.`
      : en ? `Wrong code (${MAX_FAILS - fails} attempt(s) left). Check that your phone's clock is correct.` : `Mã không đúng (còn ${MAX_FAILS - fails} lần thử). Kiểm tra giờ trên điện thoại có chạy đúng không.`,
  };
}
