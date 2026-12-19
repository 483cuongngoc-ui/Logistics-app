import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { buildAlert, canSend, sendMail } from "@/lib/mail";
import { pushReady, sendPush } from "@/lib/push";

export const dynamic = "force-dynamic";

/**
 * Nhắc việc mỗi sáng (GitHub Actions gọi theo lịch trong .github/workflows/reminders.yml):
 * email (nếu đã cấu hình SMTP và người dùng bật) và thông báo đẩy tới thiết bị đã đăng ký.
 * Bên gọi phải gửi header Authorization: Bearer <CRON_SECRET>.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET chưa được cấu hình" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const mailOk = canSend();
  const pushOk = pushReady();
  if (!mailOk && !pushOk) return Response.json({ error: "Chưa cấu hình SMTP" }, { status: 503 });

  const today = new Date();
  const dayStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const pushUsers = pushOk ? (await prisma.pushSub.findMany({ distinct: ["userEmail"], select: { userEmail: true } })).map((p) => p.userEmail) : [];
  const or: Prisma.UserSettingWhereInput[] = [{ email: { in: pushUsers }, pushAlerts: true }];
  if (mailOk) or.push({ emailAlerts: true });
  const users = await prisma.userSetting.findMany({ where: { OR: or } });
  // Người có thiết bị nhưng chưa từng lưu cài đặt: vẫn nhận thông báo đẩy
  const known = new Set(users.map((u) => u.email));
  const extra = pushUsers.filter((e) => !known.has(e)).map((email) => ({ email, emailAlerts: false, pushAlerts: true, lastAlertAt: null as Date | null, lastPushAt: null as Date | null }));
  const result = { users: users.length + extra.length, pushUsers: pushUsers.length, sent: 0, pushed: 0, skipped: 0, nothingDue: 0, failed: 0 };

  for (const u of [...users, ...extra]) {
    const wantMail = mailOk && u.emailAlerts && !(u.lastAlertAt && u.lastAlertAt >= dayStart);
    const wantPush = pushOk && u.pushAlerts && pushUsers.includes(u.email) && !(u.lastPushAt && u.lastPushAt >= dayStart);
    if (!wantMail && !wantPush) { result.skipped++; continue; }
    try {
      const alert = await buildAlert(u.email, today);
      if (!alert) { result.nothingDue++; continue; }
      if (wantMail) {
        await sendMail(u.email, alert);
        await prisma.userSetting.update({ where: { email: u.email }, data: { lastAlertAt: today } });
        result.sent++;
      }
      if (wantPush) {
        const n = await sendPush(u.email, { title: "Logistics Hub", body: alert.subject.replace(/^\[Logistics Hub\]\s*/, ""), url: "/dashboard", tag: "daily" });
        if (n) {
          await prisma.userSetting.upsert({ where: { email: u.email }, create: { email: u.email, lastPushAt: today }, update: { lastPushAt: today } });
          result.pushed++;
        }
      }
    } catch (e) {
      console.error("reminder failed", e instanceof Error ? e.message : e);
      result.failed++;
    }
  }
  return Response.json(result);
}
