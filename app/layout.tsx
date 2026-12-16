import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Logistics Hub – Quản lý lô hàng XNK",
  description: "Quản lý lô hàng xuất nhập khẩu, chứng từ, thuế và KPI logistics",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
