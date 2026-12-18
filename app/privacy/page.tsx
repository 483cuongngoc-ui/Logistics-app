import Link from "next/link";
import { getL } from "@/lib/i18n-server";
import LangSwitch from "@/components/LangSwitch";

export async function generateMetadata() {
  const { L } = await getL(true);
  return { title: `${L("Chính sách quyền riêng tư", "Privacy policy")} – Logistics Hub` };
}

export default async function PrivacyPage() {
  const { L } = await getL(true);
  return (
    <main style={{ maxWidth: 820 }}>
      <div className="card legal">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <p className="small" style={{ margin: 0 }}><Link href="/">← Logistics Hub</Link></p>
          <LangSwitch />
        </div>
        <h1>{L("Chính sách quyền riêng tư", "Privacy policy")}</h1>
        <p className="muted small">{L("Cập nhật: 18/12/2026", "Updated: 18 Dec 2026")}</p>

        <h2>{L("1. Dữ liệu chúng tôi thu thập", "1. Data we collect")}</h2>
        <ul>
          <li>{L("Thông tin tài khoản Google khi bạn đăng nhập: địa chỉ email, tên và ảnh đại diện. Web không nhận và không lưu mật khẩu Google của bạn.",
                 "Your Google account details when you sign in: email address, name and profile picture. The site never receives or stores your Google password.")}</li>
          <li>{L("Dữ liệu bạn tự nhập: thông tin lô hàng (mã lô, tuyến, đối tác, hàng hóa, ngày, chi phí, thuế suất, ghi chú), danh mục chứng từ, công nợ/thanh toán, hành trình, thư viện mã HS và các file chứng từ bạn đính kèm.",
                 "Data you enter: shipment details (code, route, partner, cargo, dates, costs, tax rates, notes), document checklists, payments, tracking events, your HS code library and the document files you attach.")}</li>
          <li>{L("Nhật ký thay đổi: mỗi thay đổi trên lô hàng được ghi kèm email của người thực hiện và thời gian, để chủ lô và người được chia sẻ xem lại.",
                 "Change log: each change to a shipment is recorded with the email of the person who made it and the time, so the owner and collaborators can review it.")}</li>
          <li>{L("Cookie: một cookie phiên để giữ đăng nhập, một cookie xác minh 2 lớp (nếu bạn bật) và một cookie lưu ngôn ngữ bạn chọn. Web không dùng cookie quảng cáo hay theo dõi.",
                 "Cookies: a session cookie to keep you signed in, a two-step verification cookie (if enabled) and a cookie that remembers your language. No advertising or tracking cookies are used.")}</li>
        </ul>

        <h2>{L("2. Mục đích sử dụng", "2. How we use it")}</h2>
        <p>{L("Dữ liệu chỉ dùng để nhận diện bạn khi đăng nhập và hiển thị, tính toán, xuất báo cáo, gửi email nhắc cho các lô hàng của bạn. Mỗi tài khoản chỉ xem được dữ liệu của mình và các lô người khác chủ động chia sẻ với mình.",
              "Data is used only to identify you at sign-in and to display, calculate, report and send reminders for your shipments. Each account sees only its own data and shipments that others have chosen to share with it.")}</p>

        <h2>{L("3. Chia sẻ do bạn chủ động", "3. Sharing you choose")}</h2>
        <ul>
          <li>{L("Chia sẻ lô với đồng nghiệp: người được chia sẻ (theo email) xem được toàn bộ lô đó, gồm chi phí, công nợ và file đính kèm; quyền “Sửa” cho phép họ thay đổi. Bạn có thể gỡ quyền bất kỳ lúc nào.",
                 "Sharing a shipment with a colleague: the person you add (by email) can see the whole shipment, including costs, payments and attachments; “Edit” access lets them change it. You can remove access at any time.")}</li>
          <li>{L("Link theo dõi cho khách hàng: ai có link (hoặc nhập đúng toàn bộ số B/L, AWB, booking, container ở trang Tra cứu) sẽ xem được tuyến, ngày, tiến độ, hành trình, hàng hóa, hãng vận chuyển và số tham chiếu. Link không hiện giá trị hàng, chi phí, đối tác, ghi chú, công nợ hay file. Tắt link là trang đó ngừng hoạt động ngay.",
                 "Customer tracking link: anyone with the link (or who enters the full B/L, AWB, booking or container number on the Track page) can see the route, dates, progress, events, cargo, carrier and reference numbers. It never shows cargo value, costs, partner, notes, payments or files. Turning the link off stops it immediately.")}</li>
        </ul>

        <h2>{L("4. Nhà cung cấp dịch vụ", "4. Service providers")}</h2>
        <p>{L("Chúng tôi không bán, không cho thuê và không chia sẻ dữ liệu của bạn cho bên thứ ba vì mục đích quảng cáo. Dữ liệu được lưu trữ và xử lý qua Vercel (máy chủ web) và Neon (cơ sở dữ liệu PostgreSQL). Google dùng để xác thực đăng nhập và gửi email nhắc (nếu bạn bật). Bản đồ tuyến tải hình nền từ OpenStreetMap; khi đó trình duyệt gửi tới OpenStreetMap địa chỉ IP và vùng bản đồ đang xem, không gửi dữ liệu lô hàng. Tỷ giá tham khảo do máy chủ của web lấy từ ExchangeRate-API; yêu cầu đó không chứa dữ liệu nào của bạn.",
              "We do not sell, rent or share your data with third parties for advertising. Data is stored and processed by Vercel (web hosting) and Neon (PostgreSQL database). Google is used for sign-in and, if you enable it, reminder emails. The route map loads tiles from OpenStreetMap, so your browser sends OpenStreetMap your IP address and the map area in view, never shipment data. Reference exchange rates are fetched by our server from ExchangeRate-API; that request contains none of your data.")}</p>

        <h2>{L("5. Sử dụng dữ liệu từ Google", "5. Use of Google data")}</h2>
        <p>{L("Web chỉ yêu cầu các quyền cơ bản openid, email và profile. Việc sử dụng thông tin nhận từ Google API tuân thủ Google API Services User Data Policy, bao gồm các yêu cầu về Limited Use.",
              "The site requests only the basic openid, email and profile scopes. Use of information received from Google APIs follows the Google API Services User Data Policy, including the Limited Use requirements.")}</p>

        <h2>{L("6. Lưu trữ, sao lưu và xóa dữ liệu", "6. Storage, backup and deletion")}</h2>
        <p>{L("Bạn có thể sửa hoặc xóa từng lô hàng bất kỳ lúc nào; file, hành trình, chia sẻ và nhật ký của lô bị xóa cùng lô. Trong Cài đặt, bạn tải được toàn bộ dữ liệu của mình dưới dạng .zip. Để xóa toàn bộ dữ liệu gắn với tài khoản, hãy liên hệ qua email hỗ trợ hiển thị trên màn hình đăng nhập Google của ứng dụng. Bạn cũng có thể thu hồi quyền truy cập tại myaccount.google.com/permissions.",
              "You can edit or delete any shipment at any time; its files, events, shares and change log are deleted with it. In Settings you can download all your data as a .zip file. To delete all data tied to your account, contact the support email shown on the app’s Google sign-in screen. You can also revoke access at myaccount.google.com/permissions.")}</p>

        <h2>{L("7. Bảo mật", "7. Security")}</h2>
        <p>{L("Kết nối tới web và cơ sở dữ liệu đều được mã hóa (HTTPS/SSL); có thể bật đăng nhập 2 lớp. Link theo dõi dùng mã ngẫu nhiên dài, khó đoán. Tuy vậy, không có hệ thống nào an toàn tuyệt đối; vui lòng không nhập thông tin nhạy cảm không cần thiết.",
              "Connections to the site and the database are encrypted (HTTPS/SSL), and two-step sign-in is available. Tracking links use long random codes that are hard to guess. Still, no system is perfectly secure; please do not enter sensitive information you do not need.")}</p>

        <h2>{L("8. Thay đổi chính sách", "8. Changes")}</h2>
        <p>{L("Nếu chính sách thay đổi, ngày cập nhật ở đầu trang sẽ được sửa lại.", "If this policy changes, the date at the top will be updated.")}</p>

        <p className="small muted" style={{ marginTop: 24 }}><Link href="/terms">{L("Điều khoản sử dụng", "Terms of use")}</Link></p>
      </div>
    </main>
  );
}
