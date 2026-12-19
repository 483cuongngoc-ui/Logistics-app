import Link from "next/link";
import ImportForm from "./ImportForm";
import { MAX_ROWS } from "@/lib/importer";
import { getL } from "@/lib/i18n-server";
import { requireOwner } from "@/lib/session";

export default async function ImportPage() {
  await requireOwner();
  const { L } = await getL();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{L("Nhập lô hàng từ Excel", "Import shipments from Excel")}</h1>
          <p className="muted">{L(`Tạo nhiều lô hàng một lần, tối đa ${MAX_ROWS} dòng mỗi file. Mỗi lô được tạo kèm danh mục chứng từ mặc định.`, `Create many shipments at once, up to ${MAX_ROWS} rows per file. Each gets the default document checklist.`)}</p>
        </div>
        <Link className="btn ghost" href="/shipments">{L("← Lô hàng", "← Shipments")}</Link>
      </div>
      <div className="grid g2">
        <div className="card">
          <h2>{L("Bước 1. Chuẩn bị file", "Step 1. Prepare the file")}</h2>
          <p><a className="btn ghost" href="/api/import-template">{L("⬇ Tải file mẫu", "⬇ Download template")}</a></p>
          <ul className="small">
            <li>{L("Mỗi dòng là một lô hàng; cột bắt buộc là Mã lô. Dòng có mã bắt đầu bằng VD- là ví dụ và được bỏ qua.", "One row per shipment; the only required column is Code. Rows whose code starts with VD- are examples and are skipped.")}</li>
            <li>{L("Chiều hàng: Nhập khẩu / Xuất khẩu. Phương thức: Đường biển / Hàng không.", "Direction: Import / Export. Mode: Sea / Air (Vietnamese values also work).")}</li>
            <li>{L("Ngày ghi dd/mm/yyyy; tiền tính bằng USD; thuế suất ghi 10 nghĩa là 10%.", "Dates as dd/mm/yyyy; amounts in USD; a tax rate of 10 means 10%.")}</li>
            <li>{L("Mã lô đã có sẽ được bỏ qua để tránh trùng. Dòng có lỗi được báo lại, các dòng đúng vẫn được nhập.", "Existing codes are skipped to avoid duplicates. Rows with errors are reported; valid rows are still imported.")}</li>
            <li>{L("Có thể nhập lại file tải từ nút Xuất Excel.", "Files from Export Excel can be imported back.")}</li>
          </ul>
        </div>
        <div><ImportForm /></div>
      </div>
    </>
  );
}
