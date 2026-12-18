import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // File Excel nhập lô hàng gửi qua Server Action (mặc định giới hạn 1 MB; Vercel cho tối đa ~4,5 MB).
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  // exceljs chạy trực tiếp bằng Node trên server, không đóng gói qua webpack.
  serverExternalPackages: ["exceljs"],
  poweredByHeader: false,
  async headers() {
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"),
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://tile.openstreetmap.org https://*.googleusercontent.com",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self' https://accounts.google.com",
      "object-src 'none'",
    ].join("; ");
    return [
      // File đính kèm (/api/files/…) tự đặt CSP riêng (sandbox cho ảnh, cho phép trình xem PDF).
      { source: "/((?!api/files/).*)", headers: [{ key: "Content-Security-Policy", value: csp }] },
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
