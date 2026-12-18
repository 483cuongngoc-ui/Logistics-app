import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLogin } from "@/lib/session";
import { mfaSatisfied } from "@/lib/mfa";
import { logout } from "../(app)/settings/actions";
import VerifyForm from "./VerifyForm";

export const metadata = { title: "Xác minh đăng nhập · Logistics Hub" };

export default async function Verify2fa() {
  const email = await requireLogin();
  const tf = await prisma.twoFactor.findUnique({ where: { email }, select: { enabled: true } });
  if (!tf?.enabled || (await mfaSatisfied(email))) redirect("/dashboard");
  return (
    <main>
      <div className="card verify-box">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>⚓ Xác minh đăng nhập</h1>
        <p className="small muted">Tài khoản {email} đã bật đăng nhập 2 lớp. Mở ứng dụng xác thực trên điện thoại và nhập mã 6 số của <b>Logistics Hub</b>.</p>
        <VerifyForm />
        <details className="small" style={{ marginTop: 16 }}>
          <summary>Mất điện thoại?</summary>
          <p>Nhập một trong các <b>mã khôi phục</b> (dạng <code>abcd-1234</code>) bạn đã lưu khi bật 2FA vào ô trên. Mỗi mã chỉ dùng được một lần.</p>
        </details>
        <form action={logout} style={{ marginTop: 16 }}>
          <button className="btn ghost sm" type="submit">Đăng xuất / dùng tài khoản khác</button>
        </form>
      </div>
    </main>
  );
}
