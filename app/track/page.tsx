import Link from "next/link";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { getL } from "@/lib/i18n-server";
import { fmtDate } from "@/lib/format";
import { modeLabel } from "@/lib/process";
import { normRef, refsOf } from "@/lib/tracking";
import TrackShell from "./TrackShell";
import type { Metadata } from "next";

// Trang tra cứu trống được phép lên Google; trang kết quả (?no=...) thì không.
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ no?: string }> }): Promise<Metadata> {
  const { lang } = await getL(true);
  const hasQuery = !!((await searchParams).no ?? "").trim();
  const en = lang === "en";
  return {
    title: en ? "Track a shipment – Logistics Hub" : "Tra cứu lô hàng – Logistics Hub",
    description: en
      ? "Logistics Hub shipment tracking: enter your B/L, AWB, booking or container number to see the status and ETA of your shipment."
      : "Tra cứu lô hàng Logistics Hub: nhập số vận đơn B/L, AWB, booking hoặc số container để xem trạng thái và ngày dự kiến đến (ETA).",
    alternates: { canonical: "/track" },
    robots: hasQuery ? { index: false, follow: false } : { index: true, follow: true },
  };
}
export const dynamic = "force-dynamic";

// Giới hạn đơn giản số lần tra cứu theo IP (bộ nhớ của từng máy chủ; đủ để chặn dò hàng loạt cơ bản).
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > 30;
}

export default async function TrackSearch({ searchParams }: { searchParams: Promise<{ no?: string }> }) {
  const { L, lang } = await getL(true);
  const raw = ((await searchParams).no ?? "").trim().slice(0, 40);
  const q = normRef(raw);
  let result: { token: string; code: string; mode: string; origin: string; destination: string; eta: Date | null }[] | null = null;
  let err = "";
  if (raw) {
    const h = await headers();
    const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
    if (q.length < 6) err = L("Hãy nhập đủ số (ít nhất 6 ký tự).", "Enter the full number (at least 6 characters).");
    else if (limited(ip)) err = L("Bạn tra cứu quá nhiều lần. Hãy thử lại sau ít phút.", "Too many lookups. Please try again in a few minutes.");
    else {
      // Chỉ tìm trong các lô mà chủ hàng đã bật link theo dõi; phải khớp TRỌN số, không tìm theo một phần.
      const rows = await prisma.shipment.findMany({
        where: { shareToken: { not: null } },
        select: { shareToken: true, code: true, mode: true, origin: true, destination: true, eta: true, blNo: true, bookingNo: true, containerNos: true },
        take: 5000,
      });
      result = rows.filter((s) => refsOf(s).includes(q)).slice(0, 10).map((s) => ({ ...s, token: s.shareToken! }));
    }
  }

  return (
    <TrackShell title={L("Tra cứu lô hàng", "Shipment tracking")}>
      <div className="card" style={{ maxWidth: 640, margin: "24px auto" }}>
        <h1 style={{ marginTop: 0 }}>{L("Tra cứu lô hàng", "Track a shipment")}</h1>
        <p className="muted">{L("Nhập số vận đơn (B/L), số AWB, số booking hoặc số container mà bên gửi hàng đã cung cấp cho bạn.", "Enter the bill of lading (B/L), air waybill (AWB), booking or container number you received from the shipper.")}</p>
        <form className="toolbar" method="get">
          <input name="no" defaultValue={raw} placeholder={L("VD: MSKU1234565 hoặc 738-12345678", "e.g. MSKU1234565 or 738-12345678")} required minLength={6} maxLength={40} autoComplete="off" aria-label={L("Số tham chiếu", "Reference number")} />
          <button className="btn" type="submit">{L("Tra cứu", "Track")}</button>
        </form>
        {err && <p><span className="badge bad">{err}</span></p>}
        {result && result.length === 0 && (
          <p className="note small" style={{ marginTop: 12 }}>
            {L("Không tìm thấy. Kiểm tra lại số (nhập đầy đủ, không cần dấu cách hay gạch nối). Lô hàng chỉ tra cứu được khi bên gửi hàng đã bật chức năng theo dõi; nếu vẫn không thấy, hãy liên hệ họ để xin link theo dõi.", "Nothing found. Check the number (full number; spaces and dashes are ignored). A shipment can only be found once the shipper has enabled tracking; otherwise ask them for the tracking link.")}
          </p>
        )}
        {result && result.length > 0 && (
          <table className="t" style={{ marginTop: 12 }}>
            <tbody>
              {result.map((s) => (
                <tr key={s.token}>
                  <td><Link href={`/track/${s.token}`}><b>{s.code}</b></Link><div className="small muted">{modeLabel(s.mode, lang)}</div></td>
                  <td className="small">{s.origin || "—"} → {s.destination || "—"}</td>
                  <td className="small">ETA {fmtDate(s.eta)}</td>
                  <td><Link className="btn ghost sm" href={`/track/${s.token}`}>{L("Xem", "View")}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </TrackShell>
  );
}
