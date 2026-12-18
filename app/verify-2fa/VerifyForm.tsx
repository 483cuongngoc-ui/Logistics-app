"use client";

import { useActionState } from "react";
import { verifyLogin } from "../(app)/settings/actions";

export default function VerifyForm() {
  const [state, action, pending] = useActionState(verifyLogin, undefined);
  return (
    <form action={action}>
      <label>
        Mã xác minh
        <input name="code" required autoFocus autoComplete="one-time-code" placeholder="123456" maxLength={12} style={{ fontSize: 22, letterSpacing: 4 }} />
      </label>
      <label style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 }}>
        <input type="checkbox" name="remember" style={{ width: "auto" }} /> Ghi nhớ thiết bị này 30 ngày
      </label>
      {state?.error && <p role="alert" className="small" style={{ color: "var(--bad)" }}>{state.error}</p>}
      <button className="btn" type="submit" disabled={pending} style={{ marginTop: 12, width: "100%" }}>{pending ? "Đang kiểm tra…" : "Xác minh"}</button>
    </form>
  );
}
