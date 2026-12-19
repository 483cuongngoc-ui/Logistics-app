import { prisma } from "@/lib/db";
import { calendarEvents, toIcs } from "@/lib/calendar";
import { baseUrl } from "@/lib/mail";
import { isLang } from "@/lib/i18n";

export const dynamic = "force-dynamic";

/** Lịch iCal riêng của một người dùng; ai có link mới xem được (link bí mật, đổi được trên trang Lịch). */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const raw = (await params).token.replace(/\.ics$/, "");
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(raw)) return new Response("Not found", { status: 404 });
  const u = await prisma.userSetting.findFirst({ where: { icsToken: raw }, select: { email: true, lang: true } });
  if (!u) return new Response("Not found", { status: 404 });
  const lang = isLang(u.lang) ? u.lang : "vi";
  const events = await calendarEvents(u.email, lang);
  return new Response(toIcs(events, baseUrl(), "Logistics Hub"), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=900", "X-Robots-Tag": "noindex" },
  });
}
