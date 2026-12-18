"use client";
import { usePathname } from "next/navigation";
import { setLang } from "@/lib/lang-actions";
import { LANGS } from "@/lib/i18n";
import { useLang } from "./I18n";

/** Nút chọn ngôn ngữ (gửi form tới server action; chạy được cả khi chưa tải xong JavaScript). */
export default function LangSwitch() {
  const { lang } = useLang();
  const path = usePathname();
  return (
    <form action={setLang} className="langsw" aria-label="Language">
      <input type="hidden" name="back" value={path} />
      {LANGS.map((l) => (
        <button key={l.code} name="lang" value={l.code} type="submit" className={l.code === lang ? "on" : ""} title={l.label} aria-pressed={l.code === lang}>
          {l.short}
        </button>
      ))}
    </form>
  );
}
