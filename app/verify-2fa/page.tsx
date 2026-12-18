import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLogin } from "@/lib/session";
import { mfaSatisfied } from "@/lib/mfa";
import { logout } from "../(app)/settings/actions";
import VerifyForm from "./VerifyForm";
import { getL } from "@/lib/i18n-server";
import LangSwitch from "@/components/LangSwitch";

export const metadata = { title: "Logistics Hub · 2FA" };

export default async function Verify2fa() {
  const email = await requireLogin();
  const tf = await prisma.twoFactor.findUnique({ where: { email }, select: { enabled: true } });
  if (!tf?.enabled || (await mfaSatisfied(email))) redirect("/dashboard");
  const { L } = await getL();
  return (
    <main>
      <div className="card verify-box">
        <div style={{ float: "right" }}><LangSwitch /></div>
        <h1 style={{ marginTop: 0, fontSize: 22 }}>⚓ {L("Xác minh đăng nhập", "Verify sign-in")}</h1>
        <p className="small muted">{L(`Tài khoản ${email} đã bật đăng nhập 2 lớp. Mở ứng dụng xác thực trên điện thoại và nhập mã 6 số của Logistics Hub.`, `Account ${email} uses two-step sign-in. Open the authenticator app on your phone and enter the 6-digit Logistics Hub code.`)}</p>
        <VerifyForm />
        <details className="small" style={{ marginTop: 16 }}>
          <summary>{L("Mất điện thoại?", "Lost your phone?")}</summary>
          <p>{L("Nhập một trong các mã khôi phục (dạng abcd-1234) bạn đã lưu khi bật 2FA vào ô trên. Mỗi mã chỉ dùng được một lần.", "Enter one of the recovery codes (like abcd-1234) you saved when turning on 2FA. Each code works once.")}</p>
        </details>
        <form action={logout} style={{ marginTop: 16 }}>
          <button className="btn ghost sm" type="submit">{L("Đăng xuất / dùng tài khoản khác", "Sign out / use another account")}</button>
        </form>
      </div>
    </main>
  );
}
