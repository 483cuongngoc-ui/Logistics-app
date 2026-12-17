import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Điều khoản sử dụng – Logistics Hub" };

export default function TermsPage() {
  return (
    <main style={{ maxWidth: 820 }}>
      <div className="card legal">
        <p className="small"><Link href="/">← Logistics Hub</Link></p>
        <h1>Điều khoản sử dụng</h1>
        <p className="muted small">Terms of Service · Cập nhật: 17/12/2026</p>

        <h2>1. Giới thiệu</h2>
        <p>Logistics Hub là công cụ miễn phí phục vụ học tập và quản lý lô hàng xuất nhập khẩu ở quy mô cá nhân. Khi đăng nhập và sử dụng, bạn đồng ý với các điều khoản dưới đây.</p>

        <h2>2. Tài khoản</h2>
        <p>Bạn đăng nhập bằng tài khoản Google của mình và chịu trách nhiệm về hoạt động trên tài khoản đó.</p>

        <h2>3. Kết quả tính toán chỉ mang tính tham khảo</h2>
        <p>Các con số về thuế, trị giá tính thuế, cước vận tải, thời gian miễn phí lưu container (DEM/DET) và lưu kho là ước tính dựa trên dữ liệu bạn nhập và các giả định mặc định. Chúng không thay thế tờ khai hải quan, biểu thuế hiện hành, báo giá của hãng tàu, hãng bay, forwarder hay tư vấn chuyên môn. Hãy luôn đối chiếu với văn bản pháp luật và chứng từ thực tế trước khi ra quyết định.</p>

        <h2>4. Dữ liệu của bạn</h2>
        <p>Bạn giữ quyền đối với dữ liệu mình nhập. Việc thu thập và xử lý dữ liệu được mô tả trong <Link href="/privacy">Chính sách quyền riêng tư</Link>.</p>

        <h2>5. Sử dụng hợp lệ</h2>
        <p>Không dùng web để lưu nội dung trái pháp luật, tấn công hệ thống hoặc truy cập dữ liệu của người khác.</p>

        <h2>6. Giới hạn trách nhiệm</h2>
        <p>Web được cung cấp ở trạng thái hiện có, không bảo đảm hoạt động liên tục hay không có lỗi. Người vận hành không chịu trách nhiệm về thiệt hại phát sinh từ việc sử dụng kết quả tính toán hoặc gián đoạn dịch vụ.</p>

        <h2>7. Thay đổi</h2>
        <p>Điều khoản có thể được cập nhật; ngày cập nhật ở đầu trang sẽ được sửa lại.</p>
      </div>
    </main>
  );
}
