import Link from "next/link";
import ImportForm from "./ImportForm";
import { MAX_ROWS } from "@/lib/importer";

export default function ImportPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Nhập lô hàng từ Excel</h1>
          <p className="muted">Tạo nhiều lô hàng một lần, tối đa {MAX_ROWS} dòng mỗi file. Mỗi lô được tạo kèm danh mục chứng từ mặc định.</p>
        </div>
        <Link className="btn ghost" href="/shipments">← Lô hàng</Link>
      </div>
      <div className="grid g2">
        <div className="card">
          <h2>Bước 1. Chuẩn bị file</h2>
          <p><a className="btn ghost" href="/api/import-template">⬇ Tải file mẫu</a></p>
          <ul className="small">
            <li>Mỗi dòng là một lô hàng; cột bắt buộc là <b>Mã lô</b>. Dòng có mã bắt đầu bằng <b>VD-</b> là ví dụ và được bỏ qua.</li>
            <li>Chiều hàng: Nhập khẩu / Xuất khẩu. Phương thức: Đường biển / Hàng không.</li>
            <li>Ngày ghi dd/mm/yyyy; tiền tính bằng USD; thuế suất ghi 10 nghĩa là 10%.</li>
            <li>Mã lô đã có sẽ được bỏ qua để tránh trùng. Dòng có lỗi được báo lại, các dòng đúng vẫn được nhập.</li>
            <li>Có thể nhập lại file tải từ nút <b>Xuất Excel</b>.</li>
          </ul>
        </div>
        <div><ImportForm /></div>
      </div>
    </>
  );
}
