import { requireLogin } from "@/lib/session";
import Link from "next/link";
import { auth } from "@/auth";
import { requireEmail } from "@/lib/session";
import { logout } from "./settings/actions";
import { getL } from "@/lib/i18n-server";
import LangSwitch from "@/components/LangSwitch";
import PendingBar from "@/components/PendingBar";
import NavLinks from "@/components/NavLinks";
import { Suspense } from "react";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireEmail(); // chuyển sang bước nhập mã nếu đã bật 2FA mà chưa xác minh
  await requireLogin();
  const s = (await auth())!;
  const { L } = await getL();
  return (
    <>
      <Suspense fallback={null}><PendingBar /></Suspense>
      <header className="nav">
        <div className="nav-inner">
          <Link href="/dashboard" className="brand">⚓ Logistics Hub</Link>
          <form action="/search" className="gsearch" role="search">
            <input name="q" type="search" placeholder={L("Tìm lô, B/L, container, đối tác…", "Search shipments, B/L, containers, contacts…")} aria-label={L("Tìm kiếm", "Search")} />
          </form>
          <div className="user">
            <LangSwitch />
            {s.user?.image && <img src={s.user!.image} alt="" referrerPolicy="no-referrer" />}
            <span>{s.user?.name ?? s.user?.email}</span>
            <form action={logout}>
              <button className="btn ghost sm" type="submit">{L("Đăng xuất", "Sign out")}</button>
            </form>
          </div>
        </div>
        <div className="nav-links">
          <NavLinks items={[
            { href: "/dashboard", icon: "📊", label: "Dashboard" },
            { href: "/shipments", icon: "📦", label: L("Lô hàng", "Shipments") },
            { href: "/calendar", icon: "📅", label: L("Lịch", "Calendar") },
            { href: "/quotes", icon: "💬", label: L("Báo giá", "Quotes") },
            { href: "/trucking", icon: "🚚", label: L("Xe tải", "Trucks") },
            { href: "/contacts", icon: "👥", label: L("Đối tác", "Contacts") },
            { href: "/reports", icon: "📈", label: L("Báo cáo", "Reports") },
            { href: "/hs", icon: "🏷️", label: L("Mã HS", "HS codes") },
            { href: "/calculator", icon: "🧮", label: L("Tính toán", "Tools") },
            { href: "/settings", icon: "⚙️", label: L("Cài đặt", "Settings") },
          ]} />
        </div>
      </header>
      <main>{children}</main>
    </>
  );
}
