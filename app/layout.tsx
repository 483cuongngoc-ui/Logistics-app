import "./globals.css";
import type { Metadata } from "next";
import { getLang } from "@/lib/i18n-server";
import { LangProvider } from "@/components/I18n";

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return en
    ? { title: "Logistics Hub – Import/export shipment manager", description: "Manage import/export shipments, documents, duties and logistics KPIs" }
    : { title: "Logistics Hub – Quản lý lô hàng XNK", description: "Quản lý lô hàng xuất nhập khẩu, chứng từ, thuế và KPI logistics" };
}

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
