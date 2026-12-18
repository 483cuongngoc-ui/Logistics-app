"use client";

import { useActionState, useState } from "react";
import { cancelSetup, confirmSetup, disableTwoFactor, regenerateCodes, startSetup, type TfState } from "./actions";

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
  return (
    <input
      name="code"
      required
      autoComplete="one-time-code"
      inputMode={recovery ? "text" : "numeric"}
      placeholder={recovery ? "Mã 6 số hoặc mã khôi phục" : "Mã 6 số"}
      maxLength={recovery ? 12 : 6}
      style={{ width: recovery ? 230 : 120 }}
    />
  );
}

function RecoveryCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  const text = codes.join("\n");
  return (
    <div className="card" style={{ background: "var(--warnbg)", borderColor: "var(--warn)", margin: "12px 0" }}>
      <h3 style={{ marginTop: 0 }}>Mã khôi phục: lưu lại ngay</h3>
      <p className="small" style={{ marginTop: 0 }}>
        Mỗi mã dùng được <b>một lần</b> khi bạn mất điện thoại. Mã chỉ hiện <b>lần này</b>: hãy chép vào nơi an toàn
        (sổ tay, trình quản lý mật khẩu). Không gửi mã cho ai.
      </p>
      <pre style={{ fontSize: 16, columns: 2, background: "#fff", padding: 12, borderRadius: 8, margin: 0 }}>{text}</pre>
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <button type="button" className="btn ghost sm" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}>
          {copied ? "Đã chép ✓" : "Chép mã"}
        </button>
        <a className="btn ghost sm" download="logistics-hub-ma-khoi-phuc.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent("Mã khôi phục Logistics Hub\n\n" + text + "\n")}`}>
          Tải tệp .txt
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

  return (
    <div>
      {codes && <RecoveryCodes codes={codes} />}

      {status === "off" && (
        <>
          <Msg s={disableState} />
          <p>
            Sau khi bật, mỗi lần đăng nhập bằng Google trên thiết bị mới, bạn cần nhập thêm <b>mã 6 số</b> từ ứng dụng
            xác thực trên điện thoại (Google Authenticator, Microsoft Authenticator…). Kẻ gian dù lấy được tài khoản Google
            cũng không vào được dữ liệu lô hàng nếu không có điện thoại của bạn.
          </p>
          <form action={startSetup}><button className="btn" type="submit">Bật đăng nhập 2 lớp</button></form>
        </>
      )}

      {status === "pending" && (
        <>
          <ol className="steps2fa">
            <li>Cài ứng dụng <b>Google Authenticator</b> (hoặc Microsoft Authenticator) trên điện thoại.</li>
            <li>Trong ứng dụng, bấm <b>+</b> → <b>Quét mã QR</b> và quét mã bên dưới.</li>
            <li>Nhập mã 6 số ứng dụng đang hiện để xác nhận.</li>
          </ol>
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "center" }}>
            {qr && <img src={qr} alt="Mã QR để thêm Logistics Hub vào ứng dụng xác thực" width={200} height={200} style={{ border: "1px solid var(--line)", borderRadius: 8 }} />}
            <div className="small" style={{ maxWidth: 360 }}>
              Không quét được? Chọn <b>Nhập khóa thiết lập</b> trong ứng dụng, tên tài khoản tùy ý, khóa:
              <div style={{ fontFamily: "monospace", fontSize: 15, margin: "6px 0", wordBreak: "break-all" }}>{manualKey}</div>
              Loại khóa: <b>Dựa trên thời gian</b>.
            </div>
          </div>
          <form action={confirmAction} style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 16, flexWrap: "wrap" }}>
            <CodeInput />
            <button className="btn" type="submit" disabled={confirming}>{confirming ? "Đang kiểm tra…" : "Xác nhận và bật"}</button>
          </form>
          <Msg s={confirmState} />
          <form action={cancelSetup} style={{ marginTop: 12 }}><button className="btn ghost sm" type="submit">Hủy thiết lập</button></form>
        </>
      )}

      {status === "on" && (
        <>
          {!codes && <Msg s={confirmState} />}
          <p>
            <span className="badge ok">Đang bật</span> từ {enabledAt}. Còn <b>{remaining}</b> mã khôi phục chưa dùng.
            {remaining !== undefined && remaining <= 2 && <> <span className="badge warn">Sắp hết mã khôi phục: hãy tạo bộ mới</span></>}
          </p>
          <div className="grid2fa">
            <form action={regenAction}>
              <h3>Tạo bộ mã khôi phục mới</h3>
              <p className="small muted">Dùng khi bạn làm mất hoặc đã dùng gần hết mã cũ.</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <CodeInput />
                <button className="btn ghost" type="submit" disabled={regenerating}>Tạo mã mới</button>
              </div>
              {!regenState?.codes && <Msg s={regenState} />}
            </form>
            <form action={disableAction}>
              <h3>Tắt đăng nhập 2 lớp</h3>
              <p className="small muted">Nhập mã 6 số hoặc một mã khôi phục để xác nhận.</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <CodeInput recovery />
                <button className="btn ghost" type="submit" disabled={disabling} style={{ color: "var(--bad)" }}>Tắt</button>
              </div>
              <Msg s={disableState} />
            </form>
          </div>
        </>
      )}
    </div>
  );
}
