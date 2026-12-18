"use client";
import { useState } from "react";
import { useLang } from "./I18n";

/** Nút lấy tỷ giá tham khảo USD/VND, điền vào ô có name = target trong cùng form. */
export default function FxButton({ target = "exchangeRate" }: { target?: string }) {
  const { L, lang } = useLang();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function go(e: React.MouseEvent<HTMLButtonElement>) {
    const form = e.currentTarget.form ?? e.currentTarget.closest("form, .fxscope");
    const input = form?.querySelector<HTMLInputElement>(`input[name="${target}"]`);
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/rates");
      const j = await r.json();
      if (!j.ok) throw new Error();
      if (input) {
        input.value = String(j.rate);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      const when = j.rateTime ? new Date(j.rateTime).toLocaleDateString("en-GB", { timeZone: "UTC" }) : "";
      setMsg(L(`${j.rate.toLocaleString("vi-VN")} (nguồn ${j.source}${when ? ", " + when : ""}${j.stale ? ", số cũ do nguồn đang lỗi" : ""})`,
        `${j.rate.toLocaleString("en-US")} (source ${j.source}${when ? ", " + when : ""}${j.stale ? ", cached, source unavailable" : ""})`));
    } catch {
      setMsg(L("Chưa lấy được tỷ giá, hãy nhập tay.", "Could not get the rate; please enter it manually."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="hint" style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
      <button type="button" className="btn ghost sm" onClick={go} disabled={busy} lang={lang}>
        {busy ? L("Đang lấy…", "Loading…") : L("Lấy tỷ giá tham khảo", "Get reference rate")}
      </button>
      <span>{msg || L("Tỷ giá thị trường tham khảo, không phải tỷ giá tính thuế hải quan.", "Market reference rate, not the customs valuation rate.")}</span>
    </span>
  );
}
