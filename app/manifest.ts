import type { MetadataRoute } from "next";

// Cho phép "Thêm vào màn hình chính" / "Cài đặt ứng dụng" trên điện thoại và máy tính.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Logistics Hub – Quản lý lô hàng XNK",
    short_name: "Logistics Hub",
    description: "Quản lý lô hàng xuất nhập khẩu, chứng từ, thuế, tra cứu lô hàng cho khách.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f5f7fa",
    theme_color: "#1f4e79",
    lang: "vi",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Lô hàng", url: "/shipments", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Tạo lô hàng", url: "/shipments/new", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Tra cứu lô hàng", url: "/track", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
