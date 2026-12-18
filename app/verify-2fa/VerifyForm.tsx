"use client";

import { useActionState } from "react";
import { verifyLogin } from "../(app)/settings/actions";
import { useLang } from "@/components/I18n";

export default function VerifyForm() {
  const [state, action, pending] = useActionState(verifyLogin, undefined);
  const { L } = useLang();
  return (
    <form action={action}>
      <label>
        {L("Mã xác minh", "Verification code")}
        <input name="code" required autoFocus autoComplete="one-time-code" placeholder="123456" maxLength={12} style={{ fontSize: 22, letterSpacing: 4 }} />
      </label>
      <label style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 }}>
        <input type="checkbox" name="remember" style={{ width: "auto" }} /> {L("Ghi nhớ thiết bị này 30 ngày", "Remember this device for 30 days")}
      </label>
      {state?.error && <p role="alert" className="small" style={{ color: "var(--bad)" }}>{state.error}</p>}
      <button className="btn" type="submit" disabled={pending} style={{ marginTop: 12, width: "100%" }}>{pending ? L("Đang kiểm tra…", "Checking…") : L("Xác minh", "Verify")}</button>
    </form>
  );
}
