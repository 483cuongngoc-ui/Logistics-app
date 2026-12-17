import { prisma } from "@/lib/db";
import { buildAlert, canSend, sendMail } from "@/lib/mail";

export const dynamic = "force-dynamic";

/**
 * Gửi email nhắc free time mỗi sáng (Vercel Cron gọi theo lịch trong vercel.json).
 * Vercel tự gửi header Authorization: Bearer <CRON_SECRET> khi biến CRON_SECRET được đặt.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET chưa được cấu hình" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!canSend()) return Response.json({ error: "Chưa cấu hình SMTP" }, { status: 503 });

  const today = new Date();
  const dayStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const users = await prisma.userSetting.findMany({ where: { emailAlerts: true } });
  const result = { users: users.length, sent: 0, skipped: 0, failed: 0 };

  for (const u of users) {
    // Mỗi ngày gửi tối đa một thư cho mỗi người
    if (u.lastAlertAt && u.lastAlertAt >= dayStart) { result.skipped++; continue; }
    try {
      const alert = await buildAlert(u.email, today);
      if (!alert) { result.skipped++; continue; }
      await sendMail(u.email, alert);
      await prisma.userSetting.update({ where: { email: u.email }, data: { lastAlertAt: today } });
      result.sent++;
    } catch (e) {
      console.error("reminder failed", e instanceof Error ? e.message : e);
      result.failed++;
    }
  }
  return Response.json(result);
}
