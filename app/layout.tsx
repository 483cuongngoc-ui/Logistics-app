import "./globals.css";
import type { Metadata, Viewport } from "next";
import { getLang } from "@/lib/i18n-server";
import { LangProvider } from "@/components/I18n";
import { SITE_URL } from "@/lib/site";

// Chấp nhận cả khi dán nguyên thẻ <meta ... content="..."> lẫn chỉ phần mã.
function googleVerification() {
  const raw = (process.env.GOOGLE_SITE_VERIFICATION ?? "").trim();
  const m = raw.match(/content=["']([^"']+)["']/i);
  return (m ? m[1] : raw).replace(/["'<>\s]/g, "");
}

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  const gsv = googleVerification();
  const base: Metadata = {
    metadataBase: new URL(SITE_URL),
    applicationName: "Logistics Hub",
    appleWebApp: { capable: true, title: "Logistics Hub", statusBarStyle: "default" },
    icons: { apple: "/apple-touch-icon.png" },
    openGraph: { siteName: "Logistics Hub", type: "website" },
    // Mã xác minh Google Search Console (đặt GOOGLE_SITE_VERIFICATION trên Vercel).
    ...(gsv ? { verification: { google: gsv } } : {}),
  };
  return en
    ? { ...base, title: "Logistics Hub – Import/export shipment manager", description: "Manage import/export shipments, documents, duties and logistics KPIs" }
    : { ...base, title: "Logistics Hub – Quản lý lô hàng XNK", description: "Quản lý lô hàng xuất nhập khẩu, chứng từ, thuế và KPI logistics" };
}

export const viewport: Viewport = { themeColor: "#1f4e79", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang}>
      <body>
        <LangProvider lang={lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
