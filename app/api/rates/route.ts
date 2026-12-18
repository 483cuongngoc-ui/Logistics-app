import { usdVnd, FX_SOURCE } from "@/lib/fx";

export const dynamic = "force-dynamic";

/** Tỷ giá tham khảo USD/VND (không chứa dữ liệu người dùng). */
export async function GET() {
  const fx = await usdVnd();
  if (!fx) return Response.json({ ok: false, error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  return Response.json({ ok: true, pair: "USD/VND", ...fx, attribution: FX_SOURCE }, { headers: { "Cache-Control": "public, max-age=600" } });
}
