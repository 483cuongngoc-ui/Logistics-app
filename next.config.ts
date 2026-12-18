import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // File Excel nhập lô hàng gửi qua Server Action (mặc định giới hạn 1 MB; Vercel cho tối đa ~4,5 MB).
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  // exceljs chạy trực tiếp bằng Node trên server, không đóng gói qua webpack.
  serverExternalPackages: ["exceljs"],
};

export default nextConfig;
