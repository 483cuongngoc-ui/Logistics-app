import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signIn, signOut, devLoginEnabled } from "@/auth";
import { isAllowed } from "@/lib/allow";
import { getL } from "@/lib/i18n-server";
import LangSwitch from "@/components/LangSwitch";

export default async function Home() {
  const session = await auth();
  const email = session?.user?.email?.toLowerCase();
  const denied = !!email && !(await isAllowed(email));
  if (email && !denied) redirect("/dashboard");
  const { L } = await getL(true);

  return (
    <div className="hero">
      <div className="card">
        <div style={{ display: "flex", justifyContent: "flex-end" }}><LangSwitch /></div>
        <div style={{ fontSize: 40 }}>⚓✈️</div>
        <h1>Logistics Hub</h1>
        <p className="muted">{L("Sổ tay quản lý lô hàng xuất nhập khẩu đường biển và hàng không", "A workbook for sea and air import/export shipments")}</p>
        {denied && (
          <div className="card" role="alert" style={{ background: "var(--badbg)", border: 0, textAlign: "left", margin: "12px 0" }}>
            <b>{L("Tài khoản này không có quyền vào khu quản trị.", "This account is not allowed into the admin area.")}</b>
            <p className="small" style={{ margin: "6px 0 10px" }}>
              {L("Nếu bạn là khách hàng muốn xem lô hàng, hãy dùng link theo dõi được gửi cho bạn hoặc trang Tra cứu lô hàng bên dưới.", "If you are a customer, use the tracking link you received or the Track a shipment page below.")}
            </p>
            <form action={async () => { "use server"; await signOut({ redirectTo: "/" }); }}>
              <button className="btn ghost sm" type="submit">{L("Đăng xuất tài khoản này", "Sign out of this account")}</button>
            </form>
          </div>
        )}
        <p style={{ margin: "14px 0" }}>
          <Link className="btn lg" href="/track">🔎 {L("Tra cứu lô hàng (dành cho khách hàng)", "Track a shipment (for customers)")}</Link>
        </p>
        <ul className="features">
          <li>{L("Theo dõi tiến độ lô hàng theo từng bước quy trình", "Track each shipment step by step")}</li>
          <li>{L("Checklist chứng từ: Invoice, Packing List, B/L, AWB, C/O…", "Document checklist: Invoice, Packing List, B/L, AWB, C/O…")}</li>
          <li>{L("Tính thuế nhập khẩu, thuế GTGT, cước hàng không và hàng lẻ LCL", "Import duty, VAT, air freight and LCL calculators")}</li>
          <li>{L("Dashboard KPI, cảnh báo DEM/DET và email nhắc mỗi sáng", "KPI dashboard, DEM/DET alerts and morning reminder emails")}</li>
          <li>{L("Link theo dõi cho khách hàng, chia sẻ lô với đồng nghiệp, mã HS, tỷ giá", "Customer tracking links, sharing with colleagues, HS codes, exchange rates")}</li>
          <li>{L("Nhập và xuất danh sách lô hàng bằng Excel", "Import and export shipment lists with Excel")}</li>
        </ul>
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/dashboard" });
          }}
        >
          <button className="btn lg gbtn" type="submit">
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
            </svg>
            {L("Đăng nhập quản trị bằng Google", "Admin sign-in with Google")}
          </button>
        </form>
        {devLoginEnabled && (
          <form
            style={{ marginTop: 20, display: "flex", gap: 8 }}
            action={async (f: FormData) => {
              "use server";
              await signIn("dev", { email: String(f.get("email") ?? ""), redirectTo: "/dashboard" });
            }}
          >
            <input name="email" type="email" placeholder="email@thu.nghiem (chế độ dev)" required />
            <button className="btn ghost" type="submit">Đăng nhập dev</button>
          </form>
        )}
        <p className="small muted" style={{ marginTop: 20 }}>
          {L("Khách hàng không cần đăng nhập.", "Customers do not need to sign in.")}
          {" · "}<Link href="/privacy">{L("Chính sách quyền riêng tư", "Privacy policy")}</Link> · <Link href="/terms">{L("Điều khoản sử dụng", "Terms of use")}</Link>
        </p>
      </div>
    </div>
  );
}
