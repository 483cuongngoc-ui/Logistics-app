import Link from "next/link";
import { auth, signOut } from "@/auth";
import { redirect } from "next/navigation";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await auth();
  if (!s?.user) redirect("/");
  return (
    <>
      <header className="nav">
        <div className="nav-inner">
          <Link href="/dashboard" className="brand">⚓ Logistics Hub</Link>
          <nav>
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/shipments">Lô hàng</Link>
            <Link href="/calculator">Tính toán</Link>
          </nav>
          <div className="user">
            {s.user.image && <img src={s.user.image} alt="" referrerPolicy="no-referrer" />}
            <span>{s.user.name ?? s.user.email}</span>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/" });
              }}
            >
              <button className="btn ghost sm" type="submit">Đăng xuất</button>
            </form>
          </div>
        </div>
      </header>
      <main>{children}</main>
    </>
  );
}
