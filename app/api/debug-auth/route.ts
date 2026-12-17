// TẠM THỜI: kiểm tra cấu hình Google OAuth. Xoá sau khi đăng nhập chạy được.
// Chỉ hiện Client ID (vốn công khai) và thông tin hình thức của secret, không hiện secret.
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

function describe(e: unknown): string {
  if (e instanceof Error) {
    const cause = (e as { cause?: unknown }).cause;
    return e.message + (cause ? " | cause: " + describe(cause) : "");
  }
  if (e && typeof e === "object") {
    const o = e as Record<string, unknown>;
    const parts = ["message", "type", "code"].filter((k) => o[k]).map((k) => `${k}=${String(o[k])}`);
    if (o.error) parts.push("error=" + describe(o.error));
    return parts.length ? parts.join(" ") : JSON.stringify(e);
  }
  return String(e);
}

export async function GET() {
  let db: string;
  try {
    const n = await prisma.shipment.count();
    db = `ok (${n} shipments)`;
  } catch (e) {
    // Thông báo lỗi Prisma không chứa mật khẩu; cắt ngắn để dễ đọc.
    db = "ERROR: " + describe(e).replace(/postgres(ql)?:\/\/[^\s"]+/g, "[db-url]").slice(0, 600);
  }
  const id = process.env.AUTH_GOOGLE_ID ?? "";
  const secret = process.env.AUTH_GOOGLE_SECRET ?? "";
  return Response.json({
    clientId: id.trim(),
    clientIdRawLength: id.length,
    clientIdTrimmedLength: id.trim().length,
    clientIdLooksValid: /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(id.trim()),
    secretSet: secret.length > 0,
    secretStartsWithGOCSPX: secret.trim().startsWith("GOCSPX-"),
    secretTrimmedLength: secret.trim().length,
    authSecretSet: Boolean(process.env.AUTH_SECRET),
    databaseUrlSet: Boolean(process.env.DATABASE_URL),
    db,
  });
}
