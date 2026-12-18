import { apiEmail } from "@/lib/session";
import { buildTemplate } from "@/lib/importer";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await apiEmail())) return new Response("Bạn cần đăng nhập.", { status: 401 });
  const buf = await buildTemplate();
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="mau-nhap-lo-hang.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
