import { auth } from "@/auth";

const PROTECTED = ["/dashboard", "/shipments", "/calculator", "/settings", "/verify-2fa", "/reports", "/hs", "/contacts", "/quotes", "/calendar", "/search", "/trucking"];

export default auth((req) => {
  // Trên bản production của Vercel, mỗi lần deploy còn có thêm địa chỉ riêng
  // (logistics-xxxx-....vercel.app). Google chỉ chấp nhận địa chỉ chính,
  // nên chuyển mọi truy cập về tên miền production để đăng nhập không bị
  // lỗi redirect_uri_mismatch.
  const canonical = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const host = req.headers.get("host");
  const path = req.nextUrl.pathname;
  // Vercel Cron có thể gọi qua địa chỉ riêng của bản deploy; không chuyển hướng để giữ header xác thực.
  if (path.startsWith("/api/cron/")) return;
  if (process.env.VERCEL_ENV === "production" && canonical && host && host !== canonical) {
    const url = new URL(req.nextUrl.pathname + req.nextUrl.search, `https://${canonical}`);
    return Response.redirect(url, 308);
  }

  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(p + "/"));
  if (isProtected && !req.auth) return Response.redirect(new URL("/", req.nextUrl.origin));
});

export const config = {
  // Chạy cho mọi trang trừ file tĩnh của Next.js.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
