"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

function Submit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return <button className="btn sm" type="submit" disabled={disabled || pending}>{pending ? "Đang tải lên…" : "Tải lên"}</button>;
}

/** Ô chọn file: báo lỗi ngay ở trình duyệt khi file quá lớn, tránh gửi lên rồi mới bị từ chối. */
export default function FileUpload({ accept, maxBytes, maxLabel }: { accept: string; maxBytes: number; maxLabel: string }) {
  const [err, setErr] = useState("");
  const [n, setN] = useState(0);
  return (
    <div className="inline" style={{ flexWrap: "wrap", gap: 8 }}>
      <input
        type="file"
        name="files"
        multiple
        accept={accept}
        aria-label="Chọn file đính kèm"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          setN(list.length);
          const big = list.filter((f) => f.size > maxBytes);
          const total = list.reduce((a, f) => a + f.size, 0);
          setErr(
            big.length ? `${big.map((f) => f.name).join(", ")} vượt ${maxLabel}. Hãy nén hoặc scan ở độ phân giải thấp hơn.`
            : total > maxBytes ? `Tổng dung lượng các file vượt ${maxLabel}, hãy tải lên từng đợt.` : "",
          );
        }}
      />
      <Submit disabled={!!err || n === 0} />
      {err && <span className="small" style={{ color: "var(--bad, #b42318)" }}>{err}</span>}
    </div>
  );
}
