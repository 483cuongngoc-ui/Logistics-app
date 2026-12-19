import { usdVnd, usdTable, FX_SOURCE } from "@/lib/fx";

export const dynamic = "force-dynamic";

/** Tỷ giá tham khảo USD/VND; ?all=1: bảng nhiều loại tiền theo USD (không chứa dữ liệu người dùng). */
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("all") === "1") {
    const t = await usdTable();
    if (!t) return Response.json({ ok: false, error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
    return Response.json({ ok: true, ...t, attribution: FX_SOURCE }, { headers: { "Cache-Control": "public, max-age=600" } });
  }
  const fx = await usdVnd();
  if (!fx) return Response.json({ ok: false, error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  return Response.json({ ok: true, pair: "USD/VND", ...fx, attribution: FX_SOURCE }, { headers: { "Cache-Control": "public, max-age=600" } });
}
