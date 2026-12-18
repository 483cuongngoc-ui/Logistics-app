import QRCode from "qrcode";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { decryptSecret, otpauthUri } from "@/lib/totp";
import { fmtDate } from "@/lib/format";
import TwoFactorPanel from "./TwoFactorPanel";

export const metadata = { title: "Cài đặt · Logistics Hub" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ recovery?: string }> }) {
  const email = await requireEmail();
  const { recovery } = await searchParams;
  const tf = await prisma.twoFactor.findUnique({ where: { email } });
  const status = !tf ? "off" : tf.enabled ? "on" : "pending";

  let qr: string | undefined;
  let manualKey: string | undefined;
  if (tf && !tf.enabled) {
    const secret = decryptSecret(tf.secret);
    qr = await QRCode.toDataURL(otpauthUri(secret, email), { margin: 1, width: 200 });
    manualKey = secret.match(/.{1,4}/g)!.join(" ");
  }

  return (
    <>
      <div className="page-head"><h1>Cài đặt tài khoản</h1></div>
      {recovery === "used" && tf?.enabled && (
        <p className="card small" role="status" style={{ background: "var(--warnbg)" }}>
          Bạn vừa đăng nhập bằng <b>mã khôi phục</b> (mã đó đã hết hiệu lực). Còn <b>{tf.recoveryCodes.length}</b> mã.
          Nếu mất điện thoại, hãy <b>tắt rồi bật lại</b> đăng nhập 2 lớp với điện thoại mới.
        </p>
      )}
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Đăng nhập 2 lớp (2FA)</h2>
        <p className="small muted" style={{ marginTop: 0 }}>Tài khoản: {email}</p>
        <TwoFactorPanel
          status={status}
          qr={qr}
          manualKey={manualKey}
          enabledAt={tf?.enabledAt ? fmtDate(tf.enabledAt) : undefined}
          remaining={tf?.recoveryCodes.length}
        />
      </div>
    </>
  );
}
