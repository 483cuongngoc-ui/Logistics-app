"use client";

import Link from "next/link";
import { useActionState } from "react";
import { importShipments, type ImportResult } from "./actions";
import { useLang } from "@/components/I18n";

export default function ImportForm() {
  const { L } = useLang();
  const [res, action, pending] = useActionState<ImportResult | null, FormData>(importShipments, null);
  return (
    <>
      <form action={action} className="card">
        <h2>{L("Bước 2. Tải file lên", "Step 2. Upload the file")}</h2>
        <div className="fields">
          <label>{L("File Excel (.xlsx, tối đa 4 MB)", "Excel file (.xlsx, max 4 MB)")}
            <input type="file" name="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required />
          </label>
        </div>
        <p style={{ marginTop: 12 }}><button className="btn" type="submit" disabled={pending}>{pending ? L("Đang nhập…", "Importing…") : L("Nhập lô hàng", "Import shipments")}</button></p>
      </form>

      {res?.done && (
        <div className="card" style={{ marginTop: 16 }} role="status">
          <h2>{L("Kết quả", "Result")}</h2>
          <p>
            <span className={`badge ${res.created ? "ok" : "warn"}`}>{L(`Đã tạo ${res.created} lô hàng`, `Created ${res.created} shipment(s)`)}</span>{" "}
            {res.skipped.length > 0 && <span className="badge warn">{L(`Bỏ qua ${res.skipped.length} lô trùng mã`, `Skipped ${res.skipped.length} existing code(s)`)}</span>}{" "}
            {res.issues.length > 0 && <span className="badge bad">{L(`${res.issues.length} dòng lỗi`, `${res.issues.length} row error(s)`)}</span>}
          </p>
          {res.skipped.length > 0 && <p className="small muted">{L("Trùng mã đã có:", "Existing codes:")} {res.skipped.join(", ")}</p>}
          {res.issues.length > 0 && (
            <table className="t">
              <thead><tr><th>{L("Dòng", "Row")}</th><th>{L("Lỗi", "Error")}</th></tr></thead>
              <tbody>{res.issues.map((i, k) => <tr key={k}><td className="small">{i.row || "—"}</td><td className="small">{i.message}</td></tr>)}</tbody>
            </table>
          )}
          {res.created > 0 && <p style={{ marginTop: 12 }}><Link className="btn ghost" href="/shipments">{L("Xem danh sách lô hàng", "View shipments")}</Link></p>}
        </div>
      )}
    </>
  );
}
