"use client";

import { useEffect, useMemo, useState } from "react";
import { useLang } from "@/components/I18n";
import { num } from "@/lib/i18n";

const NAMES: Record<string, [string, string]> = {
  VND: ["Đồng Việt Nam", "Vietnamese dong"], USD: ["Đô la Mỹ", "US dollar"], EUR: ["Euro", "Euro"],
  CNY: ["Nhân dân tệ", "Chinese yuan"], JPY: ["Yên Nhật", "Japanese yen"], KRW: ["Won Hàn Quốc", "Korean won"],
  SGD: ["Đô la Singapore", "Singapore dollar"], THB: ["Baht Thái", "Thai baht"], GBP: ["Bảng Anh", "British pound"],
  AUD: ["Đô la Úc", "Australian dollar"], HKD: ["Đô la Hồng Kông", "Hong Kong dollar"], TWD: ["Đô la Đài Loan", "Taiwan dollar"],
  MYR: ["Ringgit Malaysia", "Malaysian ringgit"], IDR: ["Rupiah Indonesia", "Indonesian rupiah"], INR: ["Rupee Ấn Độ", "Indian rupee"],
  CAD: ["Đô la Canada", "Canadian dollar"], CHF: ["Franc Thụy Sĩ", "Swiss franc"], PHP: ["Peso Philippines", "Philippine peso"],
};
const NO_DECIMALS = new Set(["VND", "JPY", "KRW", "IDR"]);
const QUICK = ["VND", "USD", "EUR", "CNY", "JPY", "KRW", "SGD", "THB"];

const parse = (s: string) => {
  const t = s.trim().replace(/\s/g, "");
  // Chấp nhận cả 1.234.567,89 (kiểu Việt Nam) và 1,234,567.89
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return parseFloat(t.replace(/\./g, "")); // 1.000.000 kiểu Việt Nam
  const norm = /,\d{1,2}$/.test(t) || (t.includes(".") && t.includes(",") && t.lastIndexOf(",") > t.lastIndexOf("."))
    ? t.replace(/\./g, "").replace(",", ".")
    : t.replace(/,/g, "");
  const x = parseFloat(norm);
  return Number.isFinite(x) && x >= 0 ? x : NaN;
};

interface Table { rates: Record<string, number>; source: string; rateTime: string | null; stale: boolean }

/** Quy đổi tiền tệ: tỷ giá tham khảo tự động (chéo qua USD) hoặc tỷ giá ngân hàng tự nhập. */
export default function CurrencyConverter() {
  const { L, lang } = useLang();
  const [t, setT] = useState<Table | null>(null);
  const [err, setErr] = useState(false);
  const [amount, setAmount] = useState("1000");
  const [from, setFrom] = useState("USD");
  const [to, setTo] = useState("VND");
  const [manual, setManual] = useState("");
  const [spread, setSpread] = useState("");

  useEffect(() => {
    fetch("/api/rates?all=1").then((r) => r.json()).then((j) => (j.ok ? setT(j) : setErr(true))).catch(() => setErr(true));
  }, []);

  const codes = useMemo(() => (t ? Object.keys(NAMES).filter((c) => t.rates[c] > 0) : ["USD", "VND"]), [t]);
  const fmt = (v: number, c: string) => { const d = NO_DECIMALS.has(c) ? 0 : 2; return num(v, lang, Number.isInteger(v) ? 0 : d, d); };
  const fmtRate = (v: number) => num(v, lang, 0, v >= 100 ? 2 : v >= 1 ? 4 : 6);
  const cross = (a: string, b: string) => (t && t.rates[a] > 0 && t.rates[b] > 0 ? t.rates[b] / t.rates[a] : NaN);

  const amt = parse(amount);
  const ref = cross(from, to);
  const man = parse(manual);
  const sp = parse(spread || "0");
  const base = manual.trim() ? man : ref;
  const rate = Number.isFinite(base) ? base * (1 + (Number.isFinite(sp) ? sp : 0) / 100) : NaN;
  const result = amt * rate;
  const label = (c: string) => `${c} – ${NAMES[c]?.[lang === "en" ? 1 : 0] ?? c}`;
  const when = t?.rateTime ? new Date(t.rateTime).toLocaleDateString(lang === "en" ? "en-GB" : "vi-VN", { timeZone: "UTC" }) : "";

  return (
    <div className="grid g2" style={{ alignItems: "start" }}>
      <div className="card">
        <h2>{L("Quy đổi", "Convert")}</h2>
        <div className="fields">
          <label className="wide">{L("Số tiền", "Amount")}<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={L("Số tiền", "Amount")} /></label>
          <label>{L("Từ", "From")}<select value={from} onChange={(e) => { setFrom(e.target.value); setManual(""); }} aria-label={L("Từ loại tiền", "From currency")}>{codes.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select></label>
          <label>{L("Sang", "To")}<select value={to} onChange={(e) => { setTo(e.target.value); setManual(""); }} aria-label={L("Sang loại tiền", "To currency")}>{codes.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select></label>
        </div>
        <button type="button" className="btn ghost sm" onClick={() => { setFrom(to); setTo(from); setManual(""); }}>⇅ {L("Đổi chiều", "Swap")}</button>
        <div className="fx-result" role="status" aria-live="polite">
          {Number.isFinite(result) ? <><span className="muted">{fmt(amt, from)} {from} =</span><b>{fmt(result, to)} {to}</b></> : <span className="muted">{err && !manual.trim() ? L("Chưa lấy được tỷ giá tham khảo – hãy nhập tỷ giá ở bên dưới.", "Reference rates unavailable – enter a rate below.") : L("Nhập số tiền hợp lệ.", "Enter a valid amount.")}</span>}
        </div>
        {Number.isFinite(rate) && rate > 0 && <p className="small muted" style={{ marginTop: 4 }}>1 {from} = {fmtRate(rate)} {to} · 1 {to} = {fmtRate(1 / rate)} {from}</p>}
        <details style={{ marginTop: 8 }} open={!!manual.trim() || !!spread.trim()}>
          <summary>{L("Dùng tỷ giá ngân hàng / tỷ giá trên hợp đồng", "Use a bank or contract rate")}</summary>
          <div className="fields" style={{ marginTop: 8 }}>
            <label>{L(`Tỷ giá tự nhập: 1 ${from} = ? ${to}`, `Your rate: 1 ${from} = ? ${to}`)}<input inputMode="decimal" value={manual} onChange={(e) => setManual(e.target.value)} placeholder={Number.isFinite(ref) ? fmtRate(ref) : ""} /><span className="hint">{L("Bỏ trống để dùng tỷ giá tham khảo", "Leave empty for the reference rate")}</span></label>
            <label>{L("Chênh lệch thêm (%)", "Add margin (%)")}<input inputMode="decimal" value={spread} onChange={(e) => setSpread(e.target.value)} placeholder="0" /><span className="hint">{L("Ví dụ 0,5 để ước tính tỷ giá bán của ngân hàng; số âm để trừ", "E.g. 0.5 to approximate a bank selling rate; negative to subtract")}</span></label>
          </div>
        </details>
      </div>

      <div className="card">
        <h2>{L(`${fmt(Number.isFinite(amt) ? amt : 0, from)} ${from} bằng bao nhiêu?`, `${fmt(Number.isFinite(amt) ? amt : 0, from)} ${from} in other currencies`)}</h2>
        {t ? (
          <table className="t">
            <thead><tr><th>{L("Loại tiền", "Currency")}</th><th className="num">{L("Số tiền", "Amount")}</th><th className="num">{L(`1 ${from} =`, `1 ${from} =`)}</th></tr></thead>
            <tbody>
              {QUICK.filter((c) => c !== from && t.rates[c] > 0).map((c) => {
                const r = cross(from, c);
                return <tr key={c}><td><b>{c}</b> <span className="small muted">{NAMES[c][lang === "en" ? 1 : 0]}</span></td><td className="num">{Number.isFinite(amt) ? fmt(amt * r, c) : "—"}</td><td className="num small">{fmtRate(r)}</td></tr>;
              })}
            </tbody>
          </table>
        ) : <p className="small muted">{err ? L("Chưa lấy được tỷ giá tham khảo.", "Reference rates unavailable.") : "…"}</p>}
        <p className="small muted">
          {L("Tỷ giá tham khảo", "Reference rates")}{t ? ` ${t.source}${when ? ", " + when : ""}` : ""}{t?.stale ? L(" (số cũ, nguồn đang lỗi)", " (cached, source unavailable)") : ""}. {L("Tỷ giá giữa hai loại tiền khác USD được tính chéo qua USD.", "Rates between two non-USD currencies are crossed via USD.")}
        </p>
        <div className="note small">
          <b>{L("Lưu ý khi dùng:", "Note:")}</b>{" "}
          {L("Đây là tỷ giá trung bình thị trường để ước tính. Khi thanh toán (T/T, L/C), ngân hàng áp dụng tỷ giá bán của họ (thường cao hơn). Tỷ giá tính thuế nhập khẩu trên tờ khai hải quan do hệ thống hải quan áp dụng theo quy định hải quan hiện hành (hiện là tỷ giá mua chuyển khoản của Hội sở chính Vietcombank chốt cuối ngày thứ Năm tuần trước, dùng cho cả tuần; quy định có thể thay đổi) – hãy lấy số đó khi tính thuế chính xác.",
            "These are mid-market rates for estimates. For payments (T/T, L/C) banks apply their own selling rate (usually higher). The duty rate on a Vietnamese customs declaration follows current customs rules (currently the Vietcombank head-office transfer buying rate at the end of the previous Thursday, used for the whole week; rules may change) – use that figure for exact duty.")}
        </div>
      </div>
    </div>
  );
}
