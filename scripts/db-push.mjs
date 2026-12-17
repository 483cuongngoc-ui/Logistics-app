// Đồng bộ cấu trúc bảng lên cơ sở dữ liệu trước khi build (chỉ thêm, không xóa dữ liệu).
// Neon: lệnh đổi cấu trúc nên chạy qua kết nối trực tiếp, không qua pooler.
import { spawnSync } from "node:child_process";

const pooled = process.env.DATABASE_URL;
if (!pooled) {
  console.log("[db-push] Không có DATABASE_URL, bỏ qua.");
  process.exit(0);
}
const direct = process.env.DATABASE_URL_UNPOOLED || pooled.replace("-pooler.", ".");
const r = spawnSync("npx", ["prisma", "db", "push", "--skip-generate"], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: direct },
});
process.exit(r.status ?? 1);
