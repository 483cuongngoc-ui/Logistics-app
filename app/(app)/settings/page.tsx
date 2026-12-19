import QRCode from "qrcode";
import { prisma } from "@/lib/db";
import { requireEmail } from "@/lib/session";
import { decryptSecret, otpauthUri } from "@/lib/totp";
import { fmtDate } from "@/lib/format";
import { fileParts } from "@/lib/backup";
import { getL } from "@/lib/i18n-server";
import { num } from "@/lib/i18n";
import LangSwitch from "@/components/LangSwitch";
import TwoFactorPanel from "./TwoFactorPanel";
import PushToggle from "@/components/PushToggle";
import { restoreBackup } from "./backup-actions";

export async function generateMetadata() {
  const { L } = await getL();
  return { title: `${L("Cài đặt", "Settings")} · Logistics Hub` };
}

const mb = (b: number, lang: "vi" | "en") => `${num(b / 1_000_000, lang, 1, 1)} MB`;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ recovery?: string; restore?: string }> }) {
  const email = await requireEmail();
  const { L, lang } = await getL();
  const { recovery, restore } = await searchParams;
  const [tf, parts, nShip] = await Promise.all([
    prisma.twoFactor.findUnique({ where: { email } }),
    fileParts(email),
    prisma.shipment.count({ where: { userEmail: email } }),
  ]);
  const status = !tf ? "off" : tf.enabled ? "on" : "pending";

  let qr: string | undefined;
  let manualKey: string | undefined;
  if (tf && !tf.enabled) {
    const secret = decryptSecret(tf.secret);
    qr = await QRCode.toDataURL(otpauthUri(secret, email), { margin: 1, width: 200 });
    manualKey = secret.match(/.{1,4}/g)!.join(" ");
  }

  let restoreMsg: { ok: boolean; text: string } | null = null;
  const m = restore?.match(/^ok-(\d+)-(\d+)$/);
  if (m) restoreMsg = { ok: true, text: L(`Đã khôi phục ${m[1]} lô hàng mới, bỏ qua ${m[2]} lô trùng mã.`, `Restored ${m[1]} new shipment(s), skipped ${m[2]} with an existing code.`) };
  else if (restore === "nofile") restoreMsg = { ok: false, text: L("Chưa chọn tệp sao lưu.", "No backup file selected.") };
  else if (restore === "big") restoreMsg = { ok: false, text: L("Tệp quá lớn (tối đa 4 MB). Hãy chọn gói dữ liệu, không phải gói file đính kèm.", "File too large (max 4 MB). Choose the data package, not a file package.") };
  else if (restore === "bad") restoreMsg = { ok: false, text: L("Tệp không đúng định dạng sao lưu của Logistics Hub.", "This is not a Logistics Hub backup file.") };

  return (
    <>
      <div className="page-head"><h1>{L("Cài đặt tài khoản", "Account settings")}</h1></div>
      {recovery === "used" && tf?.enabled && (
        <p className="card small" role="status" style={{ background: "var(--warnbg)" }}>
          {L(`Bạn vừa đăng nhập bằng mã khôi phục (mã đó đã hết hiệu lực). Còn ${tf.recoveryCodes.length} mã. Nếu mất điện thoại, hãy tắt rồi bật lại đăng nhập 2 lớp với điện thoại mới.`,
             `You just signed in with a recovery code (that code no longer works). ${tf.recoveryCodes.length} left. If you lost your phone, turn two-step sign-in off and on again with the new phone.`)}
        </p>
      )}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>{L("Ngôn ngữ", "Language")}</h2>
        <p className="small muted" style={{ marginTop: 0 }}>
          {L("Chọn ngôn ngữ giao diện, báo cáo và email nhắc việc. Dữ liệu bạn nhập (tên hàng, ghi chú…) giữ nguyên.", "Choose the language of the screens, reports and reminder emails. Data you entered (cargo, notes…) stays as typed.")}
        </p>
        <LangSwitch />
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>{L("Đăng nhập 2 lớp (2FA)", "Two-step sign-in (2FA)")}</h2>
        <p className="small muted" style={{ marginTop: 0 }}>{L("Tài khoản", "Account")}: {email}</p>
        <TwoFactorPanel
          status={status}
          qr={qr}
          manualKey={manualKey}
          enabledAt={tf?.enabledAt ? fmtDate(tf.enabledAt) : undefined}
          remaining={tf?.recoveryCodes.length}
        />
      </div>

      <div className="card" id="push">
        <h2 style={{ marginTop: 0 }}>{L("Thông báo đẩy trên điện thoại", "Push notifications")}</h2>
        <p className="small muted">{L("Mỗi sáng nhận thông báo khi có lô sắp hết free time, chứng từ sắp hết hạn hoặc khoản thanh toán đến hạn, ngay trên màn hình khóa. Bật riêng trên từng thiết bị.", "Every morning get a notification on your lock screen when free time is ending, a document is expiring or a payment is due. Enable on each device.")}</p>
        <PushToggle />
        <p className="small muted" style={{ marginTop: 8 }}>{L("Muốn xem các mốc trong lịch iPhone/Google? Vào ", "Want the dates in your iPhone/Google calendar? Go to ")}<a href="/calendar#ics">{L("Lịch", "Calendar")}</a>.</p>
      </div>

      <div className="card" id="saoluu">
        <h2 style={{ marginTop: 0 }}>{L("Sao lưu & khôi phục", "Backup & restore")}</h2>
        {restoreMsg && (
          <p className="small" role="status" style={{ background: restoreMsg.ok ? "var(--okbg, #e8f6ee)" : "var(--warnbg)", padding: "8px 10px", borderRadius: 8 }}>
            {restoreMsg.text}
          </p>
        )}
        <p className="small" style={{ marginTop: 0 }}>
          {L(`Tải toàn bộ dữ liệu của bạn (${nShip} lô hàng, chứng từ, thanh toán, hành trình, nhật ký, thư viện mã HS, cài đặt) thành một tệp .zip. Nên tải định kỳ, ví dụ cuối mỗi tháng.`,
             `Download all your data (${nShip} shipment(s), documents, payments, events, change log, HS library, settings) as one .zip file. Do it regularly, e.g. at the end of each month.`)}
        </p>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <a className="btn" href="/api/backup?part=data" download>{L("⬇ Tải gói dữ liệu (.zip)", "⬇ Download data package (.zip)")}</a>
        </div>
        {parts.length > 0 ? (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              {L("File đính kèm được chia thành các gói nhỏ (≤ 4 MB mỗi gói):", "Attachments are split into small packages (≤ 4 MB each):")}
            </p>
            <ul className="small" style={{ marginTop: 0 }}>
              {parts.map((p, i) => (
                <li key={i}>
                  <a href={`/api/backup?part=files&n=${i + 1}`} download>
                    {L(`Gói file ${i + 1}`, `File package ${i + 1}`)}
                  </a>{" "}
                  <span className="muted">({p.ids.length} file, {mb(p.bytes, lang)})</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="small muted">{L("Chưa có file đính kèm.", "No attachments yet.")}</p>
        )}

        <h3>{L("Khôi phục từ bản sao lưu", "Restore from a backup")}</h3>
        <p className="small muted" style={{ marginTop: 0 }}>
          {L("Chọn gói dữ liệu .zip (hoặc tệp backup.json). Chỉ thêm các lô hàng có mã chưa tồn tại; lô trùng mã sẽ bỏ qua, không ghi đè. File đính kèm không tự khôi phục: hãy tải lên lại từ gói file nếu cần.",
             "Choose the data .zip (or backup.json). Only shipments with a new code are added; existing codes are skipped, never overwritten. Attachments are not restored automatically: upload them again from the file packages if needed.")}
        </p>
        <form action={restoreBackup} className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <input type="file" name="file" accept=".zip,.json,application/zip,application/json" required />
          <button className="btn ghost" type="submit">{L("Khôi phục", "Restore")}</button>
        </form>
      </div>
    </>
  );
}
