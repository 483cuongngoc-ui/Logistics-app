// TẠM THỜI: kiểm tra cấu hình Google OAuth. Xoá sau khi đăng nhập chạy được.
// Chỉ hiện Client ID (vốn công khai) và thông tin hình thức của secret, không hiện secret.
export const dynamic = "force-dynamic";

export function GET() {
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
  });
}
