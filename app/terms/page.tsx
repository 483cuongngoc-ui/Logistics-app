import Link from "next/link";
import { getL } from "@/lib/i18n-server";
import LangSwitch from "@/components/LangSwitch";

export async function generateMetadata() {
  const { L } = await getL(true);
  return { title: `${L("Điều khoản sử dụng", "Terms of use")} – Logistics Hub` };
}

export default async function TermsPage() {
  const { L } = await getL(true);
  return (
    <main style={{ maxWidth: 820 }}>
      <div className="card legal">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <p className="small" style={{ margin: 0 }}><Link href="/">← Logistics Hub</Link></p>
          <LangSwitch />
        </div>
        <h1>{L("Điều khoản sử dụng", "Terms of use")}</h1>
        <p className="muted small">{L("Cập nhật: 18/12/2026", "Updated: 18 Dec 2026")}</p>

        <h2>{L("1. Giới thiệu", "1. About")}</h2>
        <p>{L("Logistics Hub là công cụ miễn phí phục vụ học tập và quản lý lô hàng xuất nhập khẩu ở quy mô cá nhân và nhóm nhỏ. Khi đăng nhập và sử dụng, bạn đồng ý với các điều khoản dưới đây.",
              "Logistics Hub is a free tool for learning and for managing import/export shipments on a personal or small-team scale. By signing in and using it, you agree to these terms.")}</p>

        <h2>{L("2. Tài khoản", "2. Account")}</h2>
        <p>{L("Bạn đăng nhập bằng tài khoản Google của mình và chịu trách nhiệm về hoạt động trên tài khoản đó.", "You sign in with your own Google account and are responsible for activity on it.")}</p>

        <h2>{L("3. Kết quả tính toán chỉ mang tính tham khảo", "3. Calculations are for reference only")}</h2>
        <p>{L("Các con số về thuế, trị giá tính thuế, cước vận tải, thời gian miễn phí lưu container (DEM/DET) và lưu kho là ước tính dựa trên dữ liệu bạn nhập và các giả định mặc định. Tỷ giá lấy tự động là tỷ giá tham khảo, không phải tỷ giá tính thuế hải quan. Thuế suất trong thư viện mã HS do bạn tự nhập. Các con số này không thay thế tờ khai hải quan, biểu thuế hiện hành, báo giá của hãng tàu, hãng bay, forwarder hay tư vấn chuyên môn. Hãy luôn đối chiếu với văn bản pháp luật và chứng từ thực tế trước khi ra quyết định.",
              "Figures for taxes, customs value, freight, container free time (DEM/DET) and storage are estimates based on your data and default assumptions. The automatic exchange rate is a reference rate, not the customs valuation rate. Rates in the HS code library are entered by you. None of this replaces the customs declaration, the current tariff, quotes from carriers, airlines or forwarders, or professional advice. Always check the law and actual documents before deciding.")}</p>

        <h2>{L("4. Dữ liệu của bạn và việc chia sẻ", "4. Your data and sharing")}</h2>
        <p>{L("Bạn giữ quyền đối với dữ liệu mình nhập. Khi bạn chia sẻ lô hoặc bật link theo dõi, bạn chịu trách nhiệm chọn đúng người nhận. Việc thu thập và xử lý dữ liệu được mô tả trong", "You own the data you enter. When you share a shipment or turn on a tracking link, you are responsible for choosing the right recipients. Data handling is described in the")}{" "}
          <Link href="/privacy">{L("Chính sách quyền riêng tư", "Privacy policy")}</Link>.</p>

        <h2>{L("5. Sử dụng hợp lệ", "5. Acceptable use")}</h2>
        <p>{L("Không dùng web để lưu nội dung trái pháp luật, tấn công hệ thống, dò tìm số vận đơn của người khác hoặc truy cập dữ liệu không được chia sẻ với bạn.", "Do not use the site to store unlawful content, attack the system, guess other people’s transport document numbers or access data not shared with you.")}</p>

        <h2>{L("6. Giới hạn trách nhiệm", "6. Limitation of liability")}</h2>
        <p>{L("Web được cung cấp ở trạng thái hiện có, không bảo đảm hoạt động liên tục hay không có lỗi. Người vận hành không chịu trách nhiệm về thiệt hại phát sinh từ việc sử dụng kết quả tính toán hoặc gián đoạn dịch vụ. Hãy tải bản sao lưu định kỳ trong Cài đặt.",
              "The site is provided as is, without any guarantee of uninterrupted or error-free operation. The operator is not liable for losses from using the calculations or from service interruptions. Download a backup regularly from Settings.")}</p>

        <h2>{L("7. Thay đổi", "7. Changes")}</h2>
        <p>{L("Điều khoản có thể được cập nhật; ngày cập nhật ở đầu trang sẽ được sửa lại.", "These terms may be updated; the date at the top will change.")}</p>
      </div>
    </main>
  );
}
