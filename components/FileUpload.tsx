"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { useLang } from "./I18n";

function Submit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  const { L } = useLang();
  return <button className="btn sm" type="submit" disabled={disabled || pending}>{pending ? L("Đang tải lên…", "Uploading…") : L("Tải lên", "Upload")}</button>;
}

/** Ô chọn file: báo lỗi ngay ở trình duyệt khi file quá lớn, tránh gửi lên rồi mới bị từ chối. */
export default function FileUpload({ accept, maxBytes, maxLabel }: { accept: string; maxBytes: number; maxLabel: string }) {
  const { L } = useLang();
  const [err, setErr] = useState("");
  const [n, setN] = useState(0);
  return (
    <div className="inline" style={{ flexWrap: "wrap", gap: 8 }}>
      <input
        type="file"
        name="files"
        multiple
        accept={accept}
        aria-label={L("Chọn file đính kèm", "Choose files to attach")}
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          setN(list.length);
          const big = list.filter((f) => f.size > maxBytes);
          const total = list.reduce((a, f) => a + f.size, 0);
          setErr(
            big.length ? L(`${big.map((f) => f.name).join(", ")} vượt ${maxLabel}. Hãy nén hoặc scan ở độ phân giải thấp hơn.`, `${big.map((f) => f.name).join(", ")} exceeds ${maxLabel}. Compress it or scan at a lower resolution.`)
            : total > maxBytes ? L(`Tổng dung lượng các file vượt ${maxLabel}, hãy tải lên từng đợt.`, `Total size exceeds ${maxLabel}; upload in several batches.`) : "",
          );
        }}
      />
      <Submit disabled={!!err || n === 0} />
      {err && <span className="small" style={{ color: "var(--bad, #b42318)" }}>{err}</span>}
    </div>
  );
}
