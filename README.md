# Logistics Hub

Web app quản lý lô hàng xuất nhập khẩu đường biển và hàng không, đăng nhập bằng Google.

**Chức năng**
- **Quản lý lô hàng:** nhập/xuất khẩu, biển/hàng không, Incoterms 2020, ETD/ETA, theo dõi tiến độ theo từng bước quy trình (16 bước nhập khẩu, 12 bước xuất khẩu).
- **Checklist chứng từ:** tự tạo danh sách theo loại lô hàng (Invoice, Packing List, B/L hoặc AWB, C/O, D/O, tờ khai…), tick đã có, thêm hoặc xóa chứng từ.
- **Tính thuế và chi phí:** trị giá tính thuế theo nhóm Incoterms, thuế nhập khẩu, thuế GTGT, giá vốn nhập kho, quy đổi VND.
- **Dashboard KPI:** tỷ lệ giao đúng hạn (OTD), lead time, chi phí logistics/giá trị hàng, chi phí theo tháng, lô hàng sắp đến.
- Mỗi người dùng Google chỉ thấy dữ liệu của mình. Có nút tải **dữ liệu mẫu (giả định)** để thử.

Công nghệ: Next.js 15, Auth.js (NextAuth v5) với Google, Prisma 6, PostgreSQL.

---

## Đưa app lên mạng (miễn phí): 4 bước

### Bước 1. Tạo cơ sở dữ liệu PostgreSQL trên Neon
1. Vào https://neon.tech, đăng ký bằng tài khoản Google.
2. Tạo project mới (Region: chọn Singapore cho gần Việt Nam).
3. Ở màn hình Dashboard, bấm **Connect**, tắt **Connection pooling**, bấm **Show password** rồi sao chép
   chuỗi kết nối dạng `postgresql://...neon.tech/neondb?sslmode=require`. Đây là `DATABASE_URL`.
4. **Tạo bảng:** mở **SQL Editor** trong Neon, dán toàn bộ nội dung file
   [`prisma/setup.sql`](prisma/setup.sql) rồi bấm **Run** (chỉ cần chạy 1 lần).

### Bước 2. Đưa mã nguồn lên GitHub
1. Tạo repository mới trên https://github.com/new (ví dụ `logistics-app`, để Private).
2. Đẩy thư mục này lên repository đó (hoặc nhờ Claude đẩy giúp).

### Bước 3. Deploy lên Vercel
1. Vào https://vercel.com, đăng nhập bằng GitHub, bấm **Add New → Project**, chọn repository `logistics-app`.
2. Ở mục **Environment Variables**, thêm:
   | Tên | Giá trị |
   |---|---|
   | `DATABASE_URL` | chuỗi kết nối Neon ở Bước 1 |
   | `AUTH_SECRET` | chuỗi ngẫu nhiên dài (tạo tại https://generate-secret.vercel.app/32) |
   | `AUTH_GOOGLE_ID` | điền sau ở Bước 4 |
   | `AUTH_GOOGLE_SECRET` | điền sau ở Bước 4 |
3. Bấm **Deploy**. Ghi lại địa chỉ app, ví dụ `https://logistics-app-abc.vercel.app`.

### Bước 4. Tạo mã đăng nhập Google (OAuth)
1. Vào https://console.cloud.google.com, tạo project mới (ví dụ "Logistics Hub").
2. Vào **APIs & Services → OAuth consent screen** (hoặc **Google Auth Platform**):
   - User type: **External**, điền tên app, email hỗ trợ.
   - Ở phần **Test users / Audience**, thêm các email Google được phép đăng nhập
     (khi app ở chế độ Testing chỉ những email này đăng nhập được).
3. Vào **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**
   - **Authorized JavaScript origins:** `https://logistics-app-abc.vercel.app`
   - **Authorized redirect URIs:** `https://logistics-app-abc.vercel.app/api/auth/callback/google`
   - (Nếu chạy trên máy, thêm cả `http://localhost:3000` và `http://localhost:3000/api/auth/callback/google`)
4. Sao chép **Client ID** và **Client secret** vào `AUTH_GOOGLE_ID` và `AUTH_GOOGLE_SECRET` trên Vercel
   (Settings → Environment Variables), rồi vào **Deployments → Redeploy**.

Xong: mở địa chỉ app, bấm **Đăng nhập bằng Google**.

> Lỗi `redirect_uri_mismatch` nghĩa là địa chỉ ở Bước 4.3 chưa khớp chính xác với địa chỉ app (kiểm tra `https`, không có dấu `/` thừa).

---

## Chạy trên máy tính (tùy chọn)
Cần Node.js 20 trở lên.
```bash
npm install
cp .env.example .env      # rồi điền DATABASE_URL, AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET
npm run db:push           # tạo bảng (hoặc chạy prisma/setup.sql)
npm run dev               # mở http://localhost:3000
```
Muốn thử ngay không cần Google: thêm `AUTH_DEV_LOGIN=1` vào `.env`, trang đăng nhập sẽ có ô nhập email.
Chế độ này chỉ hoạt động với `npm run dev`, không bao giờ bật trên bản deploy.

## Cấu trúc mã nguồn
| Đường dẫn | Nội dung |
|---|---|
| `auth.ts`, `middleware.ts` | Đăng nhập Google, bảo vệ các trang cần đăng nhập |
| `prisma/schema.prisma` | Cấu trúc dữ liệu: lô hàng (Shipment), chứng từ (Document) |
| `lib/process.ts` | Các bước quy trình và chứng từ mặc định theo loại lô hàng |
| `lib/calc.ts` | Công thức trị giá tính thuế, thuế NK, GTGT |
| `app/(app)/dashboard` | Dashboard KPI |
| `app/(app)/shipments` | Danh sách, tạo, sửa, chi tiết lô hàng |
| `app/(app)/calculator` | Máy tính thuế |

## Lưu ý
Kết quả tính thuế là ước tính phục vụ học tập. Thuế suất phụ thuộc mã HS và C/O ưu đãi; quy định hải quan
và thuế thay đổi thường xuyên, cần kiểm tra văn bản hiện hành trước khi áp dụng.
