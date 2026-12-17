"use client";

import Link from "next/link";
import { useActionState } from "react";
import { importShipments, type ImportResult } from "./actions";

export default function ImportForm() {
  const [res, action, pending] = useActionState<ImportResult | null, FormData>(importShipments, null);
  return (
    <>
      <form action={action} className="card">
        <h2>Bước 2. Tải file lên</h2>
        <div className="fields">
          <label>File Excel (.xlsx, tối đa 4 MB)
            <input type="file" name="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required />
          </label>
        </div>
        <p style={{ marginTop: 12 }}><button className="btn" type="submit" disabled={pending}>{pending ? "Đang nhập…" : "Nhập lô hàng"}</button></p>
      </form>

      {res?.done && (
        <div className="card" style={{ marginTop: 16 }} role="status">
          <h2>Kết quả</h2>
          <p>
            <span className={`badge ${res.created ? "ok" : "warn"}`}>Đã tạo {res.created} lô hàng</span>{" "}
            {res.skipped.length > 0 && <span className="badge warn">Bỏ qua {res.skipped.length} lô trùng mã</span>}{" "}
            {res.issues.length > 0 && <span className="badge bad">{res.issues.length} dòng lỗi</span>}
          </p>
          {res.skipped.length > 0 && <p className="small muted">Trùng mã đã có: {res.skipped.join(", ")}</p>}
          {res.issues.length > 0 && (
            <table className="t">
              <thead><tr><th>Dòng</th><th>Lỗi</th></tr></thead>
              <tbody>{res.issues.map((i, k) => <tr key={k}><td className="small">{i.row || "—"}</td><td className="small">{i.message}</td></tr>)}</tbody>
            </table>
          )}
          {res.created > 0 && <p style={{ marginTop: 12 }}><Link className="btn ghost" href="/shipments">Xem danh sách lô hàng</Link></p>}
        </div>
      )}
    </>
  );
}
