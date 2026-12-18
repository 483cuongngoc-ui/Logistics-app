import { apiEmail } from "@/lib/session";
import { buildTemplate } from "@/lib/importer";
import { getL } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const { L, lang } = await getL();
  if (!(await apiEmail())) return new Response(L("Bạn cần đăng nhập.", "Please sign in."), { status: 401 });
  const buf = await buildTemplate(lang);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${L("mau-nhap-lo-hang", "shipment-import-template")}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
