import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Chính sách quyền riêng tư – Logistics Hub" };

export default function PrivacyPage() {
  return (
    <main style={{ maxWidth: 820 }}>
      <div className="card legal">
        <p className="small"><Link href="/">← Logistics Hub</Link></p>
        <h1>Chính sách quyền riêng tư</h1>
        <p className="muted small">Privacy Policy · Cập nhật: 17/12/2026</p>

        <h2>1. Dữ liệu chúng tôi thu thập</h2>
        <ul>
          <li><b>Thông tin tài khoản Google</b> khi bạn đăng nhập: địa chỉ email, tên và ảnh đại diện. Web không nhận và không lưu mật khẩu Google của bạn.</li>
          <li><b>Dữ liệu bạn tự nhập</b>: thông tin lô hàng (mã lô, tuyến, đối tác, hàng hóa, ngày, chi phí, thuế suất, ghi chú) , danh mục chứng từ, công nợ/thanh toán và các file chứng từ bạn đính kèm.</li>
          <li><b>Cookie đăng nhập</b>: một cookie phiên để giữ trạng thái đăng nhập. Web không dùng cookie quảng cáo hay theo dõi.</li>
        </ul>

        <h2>2. Mục đích sử dụng</h2>
        <p>Dữ liệu chỉ dùng để nhận diện bạn khi đăng nhập và hiển thị, tính toán, xuất báo cáo cho chính các lô hàng của bạn. Mỗi tài khoản chỉ xem được dữ liệu của mình.</p>

        <h2>3. Chia sẻ dữ liệu</h2>
        <p>Chúng tôi không bán, không cho thuê và không chia sẻ dữ liệu của bạn cho bên thứ ba vì mục đích quảng cáo. Dữ liệu được lưu trữ và xử lý qua các nhà cung cấp hạ tầng: Vercel (máy chủ web) và Neon (cơ sở dữ liệu PostgreSQL). Google chỉ dùng để xác thực đăng nhập và gửi email nhắc (nếu bạn bật). Bản đồ tuyến tải hình nền bản đồ từ máy chủ OpenStreetMap; khi đó trình duyệt của bạn gửi tới OpenStreetMap địa chỉ IP và vùng bản đồ đang xem, không gửi dữ liệu lô hàng. File chứng từ bạn đính kèm được lưu trong cơ sở dữ liệu của tài khoản bạn, chỉ bạn tải về được, và bị xóa cùng lô hàng khi bạn xóa lô.</p>

        <h2>4. Sử dụng dữ liệu từ Google</h2>
        <p>Web chỉ yêu cầu các quyền cơ bản <i>openid</i>, <i>email</i> và <i>profile</i>. Việc sử dụng thông tin nhận từ Google API tuân thủ Google API Services User Data Policy, bao gồm các yêu cầu về Limited Use.</p>

        <h2>5. Lưu trữ và xóa dữ liệu</h2>
        <p>Bạn có thể sửa hoặc xóa từng lô hàng bất kỳ lúc nào trong web. Để xóa toàn bộ dữ liệu gắn với tài khoản, hãy liên hệ qua email hỗ trợ hiển thị trên màn hình đăng nhập Google của ứng dụng. Bạn cũng có thể thu hồi quyền truy cập của ứng dụng tại myaccount.google.com/permissions.</p>

        <h2>6. Bảo mật</h2>
        <p>Kết nối tới web và cơ sở dữ liệu đều được mã hóa (HTTPS/SSL). Tuy vậy, không có hệ thống nào an toàn tuyệt đối; vui lòng không nhập thông tin nhạy cảm không cần thiết.</p>

        <h2>7. Thay đổi chính sách</h2>
        <p>Nếu chính sách thay đổi, ngày cập nhật ở đầu trang sẽ được sửa lại.</p>

        <p className="small muted" style={{ marginTop: 24 }}><Link href="/terms">Điều khoản sử dụng</Link></p>
      </div>
    </main>
  );
}
