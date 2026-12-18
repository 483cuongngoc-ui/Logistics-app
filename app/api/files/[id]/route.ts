import { prisma } from "@/lib/db";
import { apiEmail } from "@/lib/session";
import { canInline } from "@/lib/files";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const email = await apiEmail();
  if (!email) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const a = await prisma.attachment.findFirst({ where: { id, userEmail: email } });
  if (!a) return new Response("Not found", { status: 404 });
  const view = new URL(req.url).searchParams.get("view") === "1" && canInline(a.name);
  const ascii = a.name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const isPdf = a.mime === "application/pdf";
  return new Response(new Uint8Array(a.data), {
    headers: {
      "Content-Type": a.mime,
      "Content-Length": String(a.size),
      "Content-Disposition": `${view ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(a.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      // Ảnh mở trong sandbox; PDF cần trình xem PDF của trình duyệt nên chỉ chặn tải tài nguyên ngoài.
      "Content-Security-Policy": isPdf ? "default-src 'none'; object-src 'self'; frame-ancestors 'self'" : "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
    },
  });
}
