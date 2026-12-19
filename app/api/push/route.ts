import { prisma } from "@/lib/db";
import { apiEmail } from "@/lib/session";
import { sendPushDetail, vapidKeys } from "@/lib/push";

export const dynamic = "force-dynamic";

/** GET: khóa công khai VAPID. POST: lưu đăng ký thiết bị. DELETE: hủy. PUT: gửi thử. */
export async function GET() {
  const k = vapidKeys();
  return Response.json({ publicKey: k?.publicKey ?? null });
}

export async function POST(req: Request) {
  const email = await apiEmail();
  if (!email) return new Response("Unauthorized", { status: 401 });
  const b = (await req.json().catch(() => null)) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | null;
  const endpoint = b?.endpoint ?? "";
  if (!/^https:\/\/[^\s]{10,800}$/.test(endpoint) || !b?.keys?.p256dh || !b.keys.auth) return new Response("Bad subscription", { status: 400 });
  if ((await prisma.pushSub.count({ where: { userEmail: email } })) >= 10) {
    const old = await prisma.pushSub.findFirst({ where: { userEmail: email }, orderBy: { createdAt: "asc" } });
    if (old) await prisma.pushSub.delete({ where: { endpoint: old.endpoint } });
  }
  const data = { userEmail: email, p256dh: b.keys.p256dh.slice(0, 200), auth: b.keys.auth.slice(0, 100) };
  await prisma.pushSub.upsert({ where: { endpoint }, create: { endpoint, ...data }, update: data });
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const email = await apiEmail();
  if (!email) return new Response("Unauthorized", { status: 401 });
  const b = (await req.json().catch(() => null)) as { endpoint?: string } | null;
  if (b?.endpoint) await prisma.pushSub.deleteMany({ where: { endpoint: b.endpoint, userEmail: email } });
  return Response.json({ ok: true });
}

export async function PUT(req: Request) {
  const email = await apiEmail();
  if (!email) return new Response("Unauthorized", { status: 401 });
  const en = new URL(req.url).searchParams.get("lang") === "en";
  const r = await sendPushDetail(email, { title: "Logistics Hub", body: en ? "Test notification: push alerts are working ✓" : "Thông báo thử: đã nhận được thông báo đẩy ✓", url: "/settings#push", tag: "test" });
  return Response.json({ sent: r.ok, devices: r.devices, errors: r.errors });
}
