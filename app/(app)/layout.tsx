import Link from "next/link";
import { auth } from "@/auth";
import { requireEmail } from "@/lib/session";
import { logout } from "./settings/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireEmail(); // chuyển sang bước nhập mã nếu đã bật 2FA mà chưa xác minh
  const s = (await auth())!;
  return (
    <>
      <header className="nav">
        <div className="nav-inner">
          <Link href="/dashboard" className="brand">⚓ Logistics Hub</Link>
          <nav>
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/shipments">Lô hàng</Link>
            <Link href="/reports">Báo cáo</Link>
            <Link href="/calculator">Tính toán</Link>
            <Link href="/settings">Cài đặt</Link>
          </nav>
          <div className="user">
            {s.user?.image && <img src={s.user!.image} alt="" referrerPolicy="no-referrer" />}
            <span>{s.user?.name ?? s.user?.email}</span>
            <form action={logout}>
              <button className="btn ghost sm" type="submit">Đăng xuất</button>
            </form>
          </div>
        </div>
      </header>
      <main>{children}</main>
    </>
  );
}
