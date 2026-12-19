/**
 * Thông báo đẩy (Web Push) cho web đã thêm ra màn hình chính (iPhone iOS 16.4+, Android, máy tính).
 * Khóa VAPID lấy từ biến VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY nếu có; nếu không, sinh cố định từ AUTH_SECRET
 * (không cần cấu hình thêm). Đổi AUTH_SECRET thì các thiết bị phải bật lại thông báo.
 */
import { createECDH, hkdfSync } from "node:crypto";
import webpush from "web-push";
import { prisma } from "./db";

let keys: { publicKey: string; privateKey: string } | null | undefined;

export function vapidKeys() {
  if (keys !== undefined) return keys;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return (keys = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY });
  }
  const secret = process.env.AUTH_SECRET;
  if (!secret) return (keys = null);
  for (let i = 0; i < 10; i++) {
    const priv = Buffer.from(hkdfSync("sha256", secret, "logistics-hub", `vapid-p256-${i}`, 32));
    try {
      const ecdh = createECDH("prime256v1");
      ecdh.setPrivateKey(priv);
      return (keys = { publicKey: ecdh.getPublicKey().toString("base64url"), privateKey: priv.toString("base64url") });
    } catch { /* khóa ngoài miền hợp lệ (rất hiếm): thử giá trị tiếp theo */ }
  }
  return (keys = null);
}

export const pushReady = () => vapidKeys() != null;

export interface PushMsg { title: string; body: string; url: string; tag?: string }

/** Gửi tới mọi thiết bị của một người; tự xóa đăng ký đã hết hiệu lực. Trả về số thiết bị nhận thành công. */
export async function sendPush(email: string, msg: PushMsg) {
  const k = vapidKeys();
  if (!k) return 0;
  const subs = await prisma.pushSub.findMany({ where: { userEmail: email } });
  let ok = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(msg),
        { vapidDetails: { subject: process.env.VAPID_SUBJECT || "mailto:noreply@example.com", publicKey: k.publicKey, privateKey: k.privateKey }, TTL: 86400, urgency: "normal" },
      );
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await prisma.pushSub.deleteMany({ where: { endpoint: s.endpoint } });
      else console.error("push failed", code ?? (e instanceof Error ? e.message : e));
    }
  }
  return ok;
}
