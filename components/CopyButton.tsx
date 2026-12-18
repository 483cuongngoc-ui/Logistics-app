"use client";
import { useState } from "react";
import { useLang } from "./I18n";

export default function CopyButton({ text, label }: { text: string; label?: string }) {
  const { L } = useLang();
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="btn ghost sm"
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500); } catch { /* trình duyệt chặn: bỏ qua */ }
      }}
    >
      {ok ? L("Đã chép ✓", "Copied ✓") : label ?? L("Sao chép", "Copy")}
    </button>
  );
}
