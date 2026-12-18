import { headers } from "next/headers";

/** Địa chỉ gốc của web (vd https://logistics-app-rupf.vercel.app) để tạo link gửi khách. */
export async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Chuẩn hóa số tham chiếu để so khớp: chữ hoa, bỏ khoảng trắng và gạch nối. */
export const normRef = (v: string) => v.toUpperCase().replace(/[\s\-–./]/g, "");

/** Danh sách số tham chiếu của lô (B/L hoặc AWB, booking, từng số container), đã chuẩn hóa. */
export function refsOf(s: { blNo: string; bookingNo: string; containerNos: string }) {
  return [s.blNo, s.bookingNo, ...s.containerNos.split(/[,;\s]+/)].map(normRef).filter((x) => x.length >= 6);
}

/**
 * Trang tra cứu bên ngoài để người dùng tự mở và dán số (không gọi API, không gửi dữ liệu đi).
 * Maersk có đường dẫn nhận số trực tiếp; các nguồn khác mở trang tra cứu chung.
 */
export function carrierLinks(s: { mode: string; carrier: string; blNo: string; containerNos: string }) {
  const out: { label: string; url: string }[] = [];
  const first = s.containerNos.split(/[,;\s]+/).find(Boolean) ?? "";
  const no = s.mode === "SEA" ? first || s.blNo : s.blNo;
  if (s.mode === "SEA" && /maersk/i.test(s.carrier) && no) out.push({ label: "Maersk", url: `https://www.maersk.com/tracking/${encodeURIComponent(normRef(no))}` });
  out.push(s.mode === "SEA"
    ? { label: "track-trace.com (container)", url: "https://www.track-trace.com/container" }
    : { label: "track-trace.com (air cargo)", url: "https://www.track-trace.com/aircargo" });
  return { no: normRef(no), links: out };
}
