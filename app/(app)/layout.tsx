import { requireLogin } from "@/lib/session";
import Link from "next/link";
import { auth } from "@/auth";
import { requireEmail } from "@/lib/session";
import { logout } from "./settings/actions";
import { getL } from "@/lib/i18n-server";
import LangSwitch from "@/components/LangSwitch";
import PendingBar from "@/components/PendingBar";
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
          <nav>
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/shipments">{L("Lô hàng", "Shipments")}</Link>
            <Link href="/reports">{L("Báo cáo", "Reports")}</Link>
            <Link href="/hs">{L("Mã HS", "HS codes")}</Link>
            <Link href="/calculator">{L("Tính toán", "Tools")}</Link>
            <Link href="/settings">{L("Cài đặt", "Settings")}</Link>
          </nav>
          <div className="user">
            <LangSwitch />
            {s.user?.image && <img src={s.user!.image} alt="" referrerPolicy="no-referrer" />}
            <span>{s.user?.name ?? s.user?.email}</span>
            <form action={logout}>
              <button className="btn ghost sm" type="submit">{L("Đăng xuất", "Sign out")}</button>
            </form>
          </div>
        </div>
      </header>
      <main>{children}</main>
    </>
  );
}
