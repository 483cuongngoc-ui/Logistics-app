"use client";

import { useActionState, useState } from "react";
import { cancelSetup, confirmSetup, disableTwoFactor, regenerateCodes, startSetup, type TfState } from "./actions";
import { useLang } from "@/components/I18n";

type Props = {
  status: "off" | "pending" | "on";
  qr?: string;
  manualKey?: string;
  enabledAt?: string;
  remaining?: number;
};

function Msg({ s }: { s: TfState }) {
  if (!s) return null;
  if (s.error) return <p role="alert" className="small" style={{ color: "var(--bad)", margin: "8px 0 0" }}>{s.error}</p>;
  if (s.message) return <p role="status" className="small" style={{ color: "var(--ok)", margin: "8px 0 0" }}>{s.message}</p>;
  return null;
}

function CodeInput({ recovery }: { recovery?: boolean }) {
  const { L } = useLang();
  return (
    <input
      name="code"
      required
      autoComplete="one-time-code"
      inputMode={recovery ? "text" : "numeric"}
      placeholder={recovery ? L("Mã 6 số hoặc mã khôi phục", "6-digit or recovery code") : L("Mã 6 số", "6-digit code")}
      maxLength={recovery ? 12 : 6}
      style={{ width: recovery ? 230 : 120 }}
    />
  );
}

function RecoveryCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  const { L } = useLang();
  const text = codes.join("\n");
  return (
    <div className="card" style={{ background: "var(--warnbg)", borderColor: "var(--warn)", margin: "12px 0" }}>
      <h3 style={{ marginTop: 0 }}>{L("Mã khôi phục: lưu lại ngay", "Recovery codes: save them now")}</h3>
      <p className="small" style={{ marginTop: 0 }}>
        {L("Mỗi mã dùng được một lần khi bạn mất điện thoại. Mã chỉ hiện lần này: hãy chép vào nơi an toàn (sổ tay, trình quản lý mật khẩu). Không gửi mã cho ai.", "Each code works once if you lose your phone. They are shown only this time: store them somewhere safe (notebook, password manager). Never send them to anyone.")}
      </p>
      <pre style={{ fontSize: 16, columns: 2, background: "#fff", padding: 12, borderRadius: 8, margin: 0 }}>{text}</pre>
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <button type="button" className="btn ghost sm" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}>
          {copied ? L("Đã chép ✓", "Copied ✓") : L("Chép mã", "Copy codes")}
        </button>
        <a className="btn ghost sm" download="logistics-hub-ma-khoi-phuc.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(L("Mã khôi phục Logistics Hub", "Logistics Hub recovery codes") + "\n\n" + text + "\n")}`}>
          {L("Tải tệp .txt", "Download .txt")}
        </a>
      </div>
    </div>
  );
}

export default function TwoFactorPanel({ status, qr, manualKey, enabledAt, remaining }: Props) {
  const [confirmState, confirmAction, confirming] = useActionState(confirmSetup, undefined);
  const [regenState, regenAction, regenerating] = useActionState(regenerateCodes, undefined);
  const [disableState, disableAction, disabling] = useActionState(disableTwoFactor, undefined);
  const codes = regenState?.codes ?? confirmState?.codes;
  const { L } = useLang();

  return (
    <div>
      {codes && <RecoveryCodes codes={codes} />}

      {status === "off" && (
        <>
          <Msg s={disableState} />
          <p>
            {L("Sau khi bật, mỗi lần đăng nhập bằng Google trên thiết bị mới, bạn cần nhập thêm mã 6 số từ ứng dụng xác thực trên điện thoại (Google Authenticator, Microsoft Authenticator…). Kẻ gian dù lấy được tài khoản Google cũng không vào được dữ liệu lô hàng nếu không có điện thoại của bạn.", "Once on, every Google sign-in on a new device also needs a 6-digit code from an authenticator app on your phone (Google Authenticator, Microsoft Authenticator…). Even with your Google account, nobody can open your shipments without your phone.")}
          </p>
          <form action={startSetup}><button className="btn" type="submit">{L("Bật đăng nhập 2 lớp", "Turn on two-step sign-in")}</button></form>
        </>
      )}

      {status === "pending" && (
        <>
          <ol className="steps2fa">
            <li>{L("Cài ứng dụng Google Authenticator (hoặc Microsoft Authenticator) trên điện thoại.", "Install Google Authenticator (or Microsoft Authenticator) on your phone.")}</li>
            <li>{L("Trong ứng dụng, bấm + → Quét mã QR và quét mã bên dưới.", "In the app, tap + → Scan a QR code and scan the code below.")}</li>
            <li>{L("Nhập mã 6 số ứng dụng đang hiện để xác nhận.", "Enter the 6-digit code shown in the app to confirm.")}</li>
          </ol>
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "center" }}>
            {qr && <img src={qr} alt={L("Mã QR để thêm Logistics Hub vào ứng dụng xác thực", "QR code to add Logistics Hub to your authenticator app")} width={200} height={200} style={{ border: "1px solid var(--line)", borderRadius: 8 }} />}
            <div className="small" style={{ maxWidth: 360 }}>
              {L("Không quét được? Chọn “Nhập khóa thiết lập” trong ứng dụng, tên tài khoản tùy ý, khóa:", "Can't scan? Choose “Enter a setup key” in the app, any account name, key:")}
              <div style={{ fontFamily: "monospace", fontSize: 15, margin: "6px 0", wordBreak: "break-all" }}>{manualKey}</div>
              {L("Loại khóa: Dựa trên thời gian.", "Type of key: Time based.")}
            </div>
          </div>
          <form action={confirmAction} style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 16, flexWrap: "wrap" }}>
            <CodeInput />
            <button className="btn" type="submit" disabled={confirming}>{confirming ? L("Đang kiểm tra…", "Checking…") : L("Xác nhận và bật", "Confirm and turn on")}</button>
          </form>
          <Msg s={confirmState} />
          <form action={cancelSetup} style={{ marginTop: 12 }}><button className="btn ghost sm" type="submit">{L("Hủy thiết lập", "Cancel setup")}</button></form>
        </>
      )}

      {status === "on" && (
        <>
          {!codes && <Msg s={confirmState} />}
          <p>
            <span className="badge ok">{L("Đang bật", "On")}</span> {L(`từ ${enabledAt}. Còn ${remaining} mã khôi phục chưa dùng.`, `since ${enabledAt}. ${remaining} unused recovery code(s) left.`)}
            {remaining !== undefined && remaining <= 2 && <> <span className="badge warn">{L("Sắp hết mã khôi phục: hãy tạo bộ mới", "Almost out of recovery codes: create new ones")}</span></>}
          </p>
          <div className="grid2fa">
            <form action={regenAction}>
              <h3>{L("Tạo bộ mã khôi phục mới", "Create new recovery codes")}</h3>
              <p className="small muted">{L("Dùng khi bạn làm mất hoặc đã dùng gần hết mã cũ.", "Use this if you lost or used up most of the old codes.")}</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <CodeInput />
                <button className="btn ghost" type="submit" disabled={regenerating}>{L("Tạo mã mới", "Create codes")}</button>
              </div>
              {!regenState?.codes && <Msg s={regenState} />}
            </form>
            <form action={disableAction}>
              <h3>{L("Tắt đăng nhập 2 lớp", "Turn off two-step sign-in")}</h3>
              <p className="small muted">{L("Nhập mã 6 số hoặc một mã khôi phục để xác nhận.", "Enter a 6-digit code or a recovery code to confirm.")}</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <CodeInput recovery />
                <button className="btn ghost" type="submit" disabled={disabling} style={{ color: "var(--bad)" }}>{L("Tắt", "Turn off")}</button>
              </div>
              <Msg s={disableState} />
            </form>
          </div>
        </>
      )}
    </div>
  );
}
