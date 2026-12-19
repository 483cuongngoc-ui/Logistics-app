// Địa chỉ chính của web, dùng cho sitemap, robots.txt và link chuẩn (canonical).
// Có tên miền riêng thì đặt NEXT_PUBLIC_SITE_URL=https://ten-mien-cua-ban trên Vercel.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
).replace(/\/+$/, "");
